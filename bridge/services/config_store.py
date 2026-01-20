"""Configuration storage and management."""
import json
import os
from pathlib import Path
from typing import Dict, Any
from datetime import datetime

DEFAULT_CONFIG = {
    "nfc_checkin_url": "https://fbguyeubvuyudbgwpmva.supabase.co/functions/v1/nfc-checkin",
    "device_id": "reader-entrance-01",
    "nfc_bridge_key": "",
    "debounce_seconds": 2,
    "request_timeout_ms": 5000,
    "enabled": True,
    # Legacy fields (kept for backward compatibility, not used)
    "endpoint_url": "",
    "base_url": "",
    "nfc_register_url": "",
    "receive_nfc_scan_url": "",
    "scan_logs_url": "",
    "tenant_id": ""
}

class ConfigStore:
    """Manages application configuration persistence."""
    
    def __init__(self, config_path: str = "storage/config.json"):
        self.config_path = Path(config_path)
        self.config_path.parent.mkdir(parents=True, exist_ok=True)
        self._config: Dict[str, Any] = {}
        self.load()
    
    def load(self) -> Dict[str, Any]:
        """Load configuration from disk."""
        if self.config_path.exists():
            try:
                with open(self.config_path, 'r', encoding='utf-8') as f:
                    self._config = json.load(f)
                # Merge with defaults to ensure all keys exist
                for key, value in DEFAULT_CONFIG.items():
                    if key not in self._config:
                        self._config[key] = value
            except (json.JSONDecodeError, IOError) as e:
                print(f"Error loading config: {e}. Using defaults.")
                self._config = DEFAULT_CONFIG.copy()
                self.save()
        else:
            self._config = DEFAULT_CONFIG.copy()
            self.save()
        
        return self._config
    
    def get(self) -> Dict[str, Any]:
        """Get current configuration."""
        return self._config.copy()
    
    def update(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Update configuration with validation."""
        # Validate updates
        valid_keys = set(DEFAULT_CONFIG.keys())
        invalid_keys = set(updates.keys()) - valid_keys
        
        if invalid_keys:
            raise ValueError(f"Invalid config keys: {invalid_keys}")
        
        # Type validation
        if "debounce_seconds" in updates:
            if not isinstance(updates["debounce_seconds"], (int, float)) or updates["debounce_seconds"] < 0:
                raise ValueError("debounce_seconds must be a non-negative number")
        
        if "request_timeout_ms" in updates:
            if not isinstance(updates["request_timeout_ms"], int) or updates["request_timeout_ms"] < 0:
                raise ValueError("request_timeout_ms must be a non-negative integer")
        
        if "enabled" in updates:
            if not isinstance(updates["enabled"], bool):
                raise ValueError("enabled must be a boolean")
        
        # Apply updates
        self._config.update(updates)
        self.save()
        return self._config.copy()
    
    def save(self) -> None:
        """Save configuration to disk."""
        try:
            with open(self.config_path, 'w', encoding='utf-8') as f:
                json.dump(self._config, f, indent=2, ensure_ascii=False)
        except IOError as e:
            print(f"Error saving config: {e}")
            raise
