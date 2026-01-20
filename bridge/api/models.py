"""API request/response models."""
from pydantic import BaseModel, HttpUrl, Field
from typing import Optional

class ConfigResponse(BaseModel):
    """Configuration response model."""
    endpoint_url: str
    base_url: str
    nfc_checkin_url: str
    nfc_register_url: str
    receive_nfc_scan_url: str
    scan_logs_url: str
    nfc_bridge_key: str
    tenant_id: str  # Deprecated: kept for backward compatibility
    device_id: str
    debounce_seconds: float
    request_timeout_ms: int
    enabled: bool

class ConfigUpdateRequest(BaseModel):
    """Configuration update request model."""
    endpoint_url: Optional[str] = None
    base_url: Optional[str] = None
    nfc_checkin_url: Optional[str] = None
    nfc_register_url: Optional[str] = None
    receive_nfc_scan_url: Optional[str] = None
    scan_logs_url: Optional[str] = None
    nfc_bridge_key: Optional[str] = None
    tenant_id: Optional[str] = None  # Deprecated: kept for backward compatibility
    device_id: Optional[str] = None
    debounce_seconds: Optional[float] = Field(None, ge=0)
    request_timeout_ms: Optional[int] = Field(None, ge=0)
    enabled: Optional[bool] = None

class ScanRequest(BaseModel):
    """Scan request model."""
    uid: str = Field(..., min_length=1, description="NFC card UID")

class StatusResponse(BaseModel):
    """Status response model."""
    running: bool
    last_scan_at: Optional[str] = None
    last_error: Optional[str] = None
    uptime_seconds: float

class LogEntry(BaseModel):
    """Log entry model."""
    timestamp: str
    uid: str
    device_id: Optional[str] = None
    status: str  # sent, allow, deny, ignored, error
    response_message: Optional[str] = None
    http_status: Optional[int] = None

class LogsResponse(BaseModel):
    """Logs response model."""
    logs: list[LogEntry]
    total: int
