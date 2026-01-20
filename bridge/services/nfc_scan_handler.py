"""Handle NFC scans from reader and forward to bridge."""
import asyncio
from services.scan_forwarder import ScanForwarder
from services.config_store import ConfigStore
from services.log_store import LogStore
from services.debounce import DebounceManager

class NFCScanHandler:
    """Handles NFC scans from reader and processes them."""
    
    def __init__(self, scan_forwarder: ScanForwarder, config_store: ConfigStore, 
                 log_store: LogStore, debounce_manager: DebounceManager):
        self.scan_forwarder = scan_forwarder
        self.config_store = config_store
        self.log_store = log_store
        self.debounce_manager = debounce_manager
    
    async def handle_scan(self, uid: str):
        """Handle a scan from NFC reader."""
        config = self.config_store.get()
        
        # Check if bridge is enabled
        if not config.get("enabled", True):
            log_entry = {
                "uid": uid,
                "status": "error",
                "response_message": "Bridge is disabled",
                "http_status": None
            }
            self.log_store.add(log_entry)
            return
        
        # Check debounce
        debounce_seconds = config.get("debounce_seconds", 2.0)
        if self.debounce_manager.is_debounced(uid, debounce_seconds):
            log_entry = {
                "uid": uid,
                "status": "ignored",
                "response_message": "local debounce",
                "http_status": None
            }
            self.log_store.add(log_entry)
            return
        
        # Record scan in debounce cache
        self.debounce_manager.record_scan(uid)
        
        # Forward scan to backend
        forward_result = await self.scan_forwarder.forward_scan(uid)
        
        # Determine status based on response
        if forward_result["success"]:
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
        
        # Create log entry
        log_entry = {
            "uid": uid,
            "status": status,
            "response_message": forward_result.get("response_message") or forward_result.get("error"),
            "http_status": forward_result.get("http_status")
        }
        self.log_store.add(log_entry)
