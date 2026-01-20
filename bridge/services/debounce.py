"""Debounce logic for scan requests."""
from typing import Dict, Optional
from time import time

class DebounceManager:
    """Manages per-UID debounce logic."""
    
    def __init__(self, default_seconds: float = 2.0):
        self.default_seconds = default_seconds
        self._cache: Dict[str, float] = {}  # UID -> last_scan_timestamp
        self._cleanup_interval = 60  # Clean up old entries every 60 seconds
        self._last_cleanup = time()
    
    def is_debounced(self, uid: str, debounce_seconds: Optional[float] = None) -> bool:
        """Check if a UID is currently debounced."""
        debounce_seconds = debounce_seconds or self.default_seconds
        
        # Cleanup old entries periodically
        current_time = time()
        if current_time - self._last_cleanup > self._cleanup_interval:
            self._cleanup()
            self._last_cleanup = current_time
        
        if uid not in self._cache:
            return False
        
        last_scan = self._cache[uid]
        time_since_last = current_time - last_scan
        
        return time_since_last < debounce_seconds
    
    def record_scan(self, uid: str) -> None:
        """Record that a scan was processed."""
        self._cache[uid] = time()
    
    def _cleanup(self) -> None:
        """Remove old entries from cache."""
        current_time = time()
        max_age = self.default_seconds * 10  # Keep entries for 10x debounce period
        self._cache = {
            uid: timestamp
            for uid, timestamp in self._cache.items()
            if current_time - timestamp < max_age
        }
