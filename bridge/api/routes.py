"""API routes."""
from fastapi import APIRouter, HTTPException
from typing import Optional
from datetime import datetime
import time

from api.models import (
    ConfigResponse,
    ConfigUpdateRequest,
    ScanRequest,
    StatusResponse,
    LogsResponse,
    LogEntry
)
from services.config_store import ConfigStore
from services.log_store import LogStore
from services.debounce import DebounceManager
from services.scan_forwarder import ScanForwarder
from services.nfc_reader import NFCReader
from services.nfc_scan_handler import NFCScanHandler

router = APIRouter()

# Initialize services
config_store = ConfigStore()
log_store = LogStore()
debounce_manager = DebounceManager()
scan_forwarder = ScanForwarder(config_store)

# Initialize NFC scan handler
nfc_scan_handler = NFCScanHandler(scan_forwarder, config_store, log_store, debounce_manager)

# Initialize NFC reader with callback
def on_nfc_scan(uid: str):
    """Callback when NFC scan is detected (synchronous wrapper)."""
    # Create async task to handle scan
    import asyncio
    try:
        loop = asyncio.get_event_loop()
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
    
    if loop.is_running():
        loop.create_task(nfc_scan_handler.handle_scan(uid))
    else:
        loop.run_until_complete(nfc_scan_handler.handle_scan(uid))

nfc_reader = NFCReader(on_scan_callback=on_nfc_scan)

# Track startup time for uptime calculation
_start_time = time.time()

@router.get("/status", response_model=StatusResponse)
async def get_status():
    """Get bridge status."""
    uptime = time.time() - _start_time
    last_scan = log_store.get_last_scan_time()
    last_error = log_store.get_last_error()
    
    return StatusResponse(
        running=True,
        last_scan_at=last_scan,
        last_error=last_error,
        uptime_seconds=uptime
    )

@router.get("/config", response_model=ConfigResponse)
async def get_config():
    """Get current configuration."""
    config = config_store.get()
    return ConfigResponse(**config)

@router.post("/config", response_model=ConfigResponse)
async def update_config(updates: ConfigUpdateRequest):
    """Update configuration."""
    try:
        # Convert Pydantic model to dict, excluding None values
        update_dict = {k: v for k, v in updates.model_dump().items() if v is not None}
        
        if not update_dict:
            raise HTTPException(status_code=400, detail="No updates provided")
        
        updated_config = config_store.update(update_dict)
        return ConfigResponse(**updated_config)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error updating config: {str(e)}")

@router.post("/scan")
async def receive_scan(scan: ScanRequest):
    """Receive a scan request (simulated NFC scan)."""
    config = config_store.get()
    uid = scan.uid
    
    # Check if bridge is enabled
    if not config.get("enabled", True):
        log_entry = {
            "uid": uid,
            "status": "error",
            "response_message": "Bridge is disabled",
            "http_status": None
        }
        log_store.add(log_entry)
        raise HTTPException(status_code=503, detail="Bridge is disabled")
    
    # Check debounce
    debounce_seconds = config.get("debounce_seconds", 2.0)
    if debounce_manager.is_debounced(uid, debounce_seconds):
        log_entry = {
            "uid": uid,
            "status": "ignored",
            "response_message": "local debounce",
            "http_status": None
        }
        log_store.add(log_entry)
        return {
            "status": "ignored",
            "reason": "local debounce",
            "uid": uid
        }
    
    # Record scan in debounce cache
    debounce_manager.record_scan(uid)
    
    # Forward scan to backend
    forward_result = await scan_forwarder.forward_scan(uid)
    
    # Determine status based on response
    if forward_result["success"]:
        # Check response data for allow/deny
        response_data = forward_result.get("response_data", {})
        if isinstance(response_data, dict):
            if response_data.get("allowed") is True or response_data.get("status") == "allow":
                status = "allow"
            elif response_data.get("allowed") is False or response_data.get("status") == "deny":
                status = "deny"
            else:
                status = "sent"
        else:
            status = "sent"
    else:
        status = "error"
    
    # Get device_id from config for logging
    device_id = config.get("device_id", "")
    
    # Create log entry with device_id
    log_entry = {
        "uid": uid,
        "device_id": device_id,
        "status": status,
        "response_message": forward_result.get("response_message") or forward_result.get("error"),
        "http_status": forward_result.get("http_status")
    }
    log_store.add(log_entry)
    
    # Return response
    if status == "error":
        return {
            "status": "error",
            "uid": uid,
            "error": forward_result.get("error", "Unknown error"),
            "http_status": forward_result.get("http_status")
        }
    
    return {
        "status": status,
        "uid": uid,
        "http_status": forward_result.get("http_status"),
        "response": forward_result.get("response_data")
    }

@router.get("/logs", response_model=LogsResponse)
async def get_logs(limit: int = 100):
    """Get latest logs."""
    if limit < 1 or limit > 1000:
        raise HTTPException(status_code=400, detail="limit must be between 1 and 1000")
    
    logs = log_store.get(limit=limit)
    log_entries = [LogEntry(**log) for log in logs]
    
    return LogsResponse(
        logs=log_entries,
        total=len(log_entries)
    )

@router.post("/healthcheck")
async def healthcheck():
    """Test connectivity to backend with a dummy scan."""
    config = config_store.get()
    
    # Use nfc_checkin_url if available, otherwise endpoint_url
    endpoint_url = config.get("nfc_checkin_url") or config.get("endpoint_url")
    if not endpoint_url:
        raise HTTPException(status_code=400, detail="No endpoint_url or nfc_checkin_url configured")
    
    # Send test scan with dummy UID
    test_uid = "TEST_HEALTHCHECK_UID"
    result = await scan_forwarder.forward_scan(test_uid, endpoint_url=endpoint_url)
    
    return {
        "success": result["success"],
        "endpoint_url": endpoint_url,
        "http_status": result.get("http_status"),
        "error": result.get("error"),
        "response_message": result.get("response_message")
    }

@router.post("/test-connection")
async def test_connection():
    """Test connection to nfc-checkin endpoint with dummy UID."""
    config = config_store.get()
    
    # Use nfc_checkin_url if available, otherwise endpoint_url
    endpoint_url = config.get("nfc_checkin_url") or config.get("endpoint_url")
    if not endpoint_url:
        raise HTTPException(status_code=400, detail="No nfc_checkin_url configured")
    
    if not config.get("nfc_bridge_key"):
        raise HTTPException(status_code=400, detail="No nfc_bridge_key configured")
    
    if not config.get("device_id"):
        raise HTTPException(status_code=400, detail="No device_id configured")
    
    # Send test scan with dummy UID "TEST123"
    test_uid = "TEST123"
    result = await scan_forwarder.forward_scan(test_uid, endpoint_url=endpoint_url)
    
    # Extract user-friendly message based on HTTP status
    http_status = result.get("http_status")
    response_data = result.get("response_data", {})
    
    user_message = result.get("response_message") or result.get("error") or "Unknown error"
    
    # Map common HTTP status codes to user-friendly messages
    if http_status == 401:
        user_message = "Bridge key mismatch - проверете NFC Bridge Key"
    elif http_status == 403:
        if isinstance(response_data, dict) and "Device not registered" in str(response_data):
            user_message = "Device ID not registered in devices table - проверете device_id"
        else:
            user_message = "Forbidden - проверете device_id и bridge key"
    elif http_status == 200:
        if isinstance(response_data, dict):
            status = response_data.get("status", "").lower()
            if "unknown" in status or "not found" in status:
                user_message = "OK (backend reachable) - Unknown card (expected for test)"
            elif "allow" in status:
                user_message = "OK - Card allowed"
            elif "deny" in status:
                user_message = "OK - Card denied"
            else:
                user_message = f"OK - {response_data.get('message', 'Success')}"
        else:
            user_message = "OK (backend reachable)"
    
    return {
        "success": result["success"],
        "endpoint_url": endpoint_url,
        "http_status": http_status,
        "error": result.get("error"),
        "response_message": user_message,
        "response_data": response_data
    }

@router.get("/nfc/readers")
async def list_nfc_readers():
    """List available NFC readers."""
    readers_list = nfc_reader.list_readers()
    return {
        "readers": readers_list,
        "available": nfc_reader.is_available()
    }

@router.post("/nfc/start")
async def start_nfc_reading(reader_name: Optional[str] = None):
    """Start reading from NFC reader."""
    if not nfc_reader.is_available():
        raise HTTPException(status_code=503, detail="pyscard is not available. Install with: pip install pyscard")
    
    # Check available readers first
    available_readers = nfc_reader.list_readers()
    if not available_readers:
        raise HTTPException(
            status_code=404, 
            detail="No NFC readers found. Make sure your NFC reader is connected and drivers are installed."
        )
    
    success = nfc_reader.start_reading(reader_name)
    if not success:
        error_msg = f"Failed to start NFC reader"
        if reader_name:
            error_msg += f" '{reader_name}'"
        error_msg += f". Available readers: {', '.join(available_readers)}"
        raise HTTPException(status_code=400, detail=error_msg)
    
    return {
        "success": True,
        "reader": str(nfc_reader.current_reader) if nfc_reader.current_reader else None,
        "available_readers": available_readers
    }

@router.post("/nfc/stop")
async def stop_nfc_reading():
    """Stop reading from NFC reader."""
    nfc_reader.stop_reading()
    return {"success": True}

@router.get("/nfc/status")
async def get_nfc_status():
    """Get NFC reader status."""
    return nfc_reader.get_status()
