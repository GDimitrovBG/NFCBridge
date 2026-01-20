"""Scan forwarding service."""
import httpx
from typing import Dict, Any, Optional
from datetime import datetime

class ScanForwarder:
    """Handles forwarding scans to external backend."""
    
    def __init__(self, config_store):
        self.config_store = config_store
    
    async def forward_scan(
        self,
        uid: str,
        device_id: Optional[str] = None,
        endpoint_url: Optional[str] = None
    ) -> Dict[str, Any]:
        """Forward a scan to the configured endpoint."""
        config = self.config_store.get()
        
        if not config.get("enabled", True):
            return {
                "success": False,
                "error": "Bridge is disabled",
                "http_status": None
            }
        
        # Use provided endpoint or fall back to config
        endpoint_url = endpoint_url or config.get("endpoint_url") or config.get("nfc_checkin_url")
        if not endpoint_url:
            return {
                "success": False,
                "error": "No endpoint_url or nfc_checkin_url configured",
                "http_status": None
            }
        
        # Use provided device_id or fall back to config
        device_id = device_id or config.get("device_id", "")
        if not device_id:
            return {
                "success": False,
                "error": "No device_id configured",
                "http_status": None
            }
        
        # Get NFC Bridge Key for authentication
        nfc_bridge_key = config.get("nfc_bridge_key", "")
        if not nfc_bridge_key:
            return {
                "success": False,
                "error": "No nfc_bridge_key configured",
                "http_status": None
            }
        
        # New payload format: only uid and device_id
        payload = {
            "uid": uid,
            "device_id": device_id
        }
        
        # Headers with Bridge auth
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {nfc_bridge_key}"
        }
        
        timeout_ms = config.get("request_timeout_ms", 5000)
        timeout = httpx.Timeout(timeout_ms / 1000.0)  # Convert to seconds
        
        try:
            # Don't log sensitive headers - mask Authorization header in any logs
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(
                    endpoint_url,
                    json=payload,
                    headers=headers
                )
                
                # Try to parse response
                response_data = None
                try:
                    response_data = response.json()
                except Exception:
                    response_data = {"raw": response.text[:500]}  # Limit size
                
                return {
                    "success": response.status_code == 200,
                    "http_status": response.status_code,
                    "response_data": response_data,
                    "response_message": self._extract_message(response_data, response.status_code)
                }
        
        except httpx.TimeoutException:
            return {
                "success": False,
                "error": f"Request timeout after {timeout_ms}ms",
                "http_status": None
            }
        
        except httpx.RequestError as e:
            return {
                "success": False,
                "error": f"Request failed: {str(e)}",
                "http_status": None
            }
        
        except Exception as e:
            return {
                "success": False,
                "error": f"Unexpected error: {str(e)}",
                "http_status": None
            }
    
    def _extract_message(self, response_data: Any, status_code: int) -> str:
        """Extract a human-readable message from response."""
        if status_code == 200:
            if isinstance(response_data, dict):
                return response_data.get("message", "Success")
            return "Success"
        elif status_code >= 400:
            if isinstance(response_data, dict):
                return response_data.get("error", response_data.get("message", f"HTTP {status_code}"))
            return f"HTTP {status_code}"
        return "Unknown response"
