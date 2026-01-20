"""Log storage and management."""
import json
from pathlib import Path
from typing import List, Dict, Any, Optional
from datetime import datetime

class LogStore:
    """Manages scan logs persistence."""
    
    def __init__(self, logs_path: str = "storage/logs.jsonl"):
        self.logs_path = Path(logs_path)
        self.logs_path.parent.mkdir(parents=True, exist_ok=True)
        self._logs: List[Dict[str, Any]] = []
        self._max_memory_logs = 1000  # Keep last N logs in memory
    
    def add(self, log_entry: Dict[str, Any]) -> None:
        """Add a log entry."""
        # Ensure timestamp
        if "timestamp" not in log_entry:
            log_entry["timestamp"] = datetime.utcnow().isoformat() + "Z"
        
        # Add to memory (keep only last N)
        self._logs.append(log_entry)
        if len(self._logs) > self._max_memory_logs:
            self._logs = self._logs[-self._max_memory_logs:]
        
        # Persist to disk
        try:
            with open(self.logs_path, 'a', encoding='utf-8') as f:
                f.write(json.dumps(log_entry, ensure_ascii=False) + '\n')
        except IOError as e:
            print(f"Error writing log: {e}")
    
    def get(self, limit: int = 100) -> List[Dict[str, Any]]:
        """Get latest logs, optionally loading from disk."""
        # If we need more than what's in memory, load from disk
        if limit > len(self._logs):
            self._load_recent_from_disk(limit)
        
        # Return latest N logs (most recent first)
        return list(reversed(self._logs[-limit:]))
    
    def _load_recent_from_disk(self, limit: int) -> None:
        """Load recent logs from disk file."""
        if not self.logs_path.exists():
            return
        
        try:
            logs = []
            with open(self.logs_path, 'r', encoding='utf-8') as f:
                # Read last N lines
                lines = f.readlines()
                for line in lines[-limit:]:
                    line = line.strip()
                    if line:
                        try:
                            log_entry = json.loads(line)
                            logs.append(log_entry)
                        except json.JSONDecodeError:
                            continue
            
            # Merge with memory logs, keeping only unique entries
            existing_timestamps = {log.get("timestamp") for log in self._logs}
            new_logs = [log for log in logs if log.get("timestamp") not in existing_timestamps]
            self._logs.extend(new_logs)
            
            # Keep only last N
            if len(self._logs) > self._max_memory_logs:
                self._logs = self._logs[-self._max_memory_logs:]
        except IOError as e:
            print(f"Error loading logs from disk: {e}")
    
    def get_last_scan_time(self) -> Optional[str]:
        """Get timestamp of last successful scan (not ignored)."""
        for log in reversed(self._logs):
            if log.get("status") in ("sent", "allow", "deny"):
                return log.get("timestamp")
        return None
    
    def get_last_error(self) -> Optional[str]:
        """Get last error message."""
        for log in reversed(self._logs):
            if log.get("status") == "error":
                return log.get("response_message") or log.get("error")
        return None
