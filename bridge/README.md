# NFC Bridge API

Local HTTP API service that acts as an NFC bridge controller, responsible for receiving scan requests, managing configuration, forwarding scans to external backend, and exposing logs and status.

## Features

- ✅ Configuration management (persisted to JSON)
- ✅ Scan forwarding to external endpoints
- ✅ Local debounce per UID
- ✅ Comprehensive logging (JSONL format)
- ✅ Health check endpoint
- ✅ RESTful API for desktop applications

## Installation

```bash
cd bridge
pip install -r requirements.txt
```

## Running

```bash
# Development mode (with auto-reload)
python main.py

# Or with uvicorn directly
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

The API will be available at `http://127.0.0.1:8000`

## API Documentation

Once running, visit:
- Swagger UI: http://127.0.0.1:8000/docs
- ReDoc: http://127.0.0.1:8000/redoc

## API Endpoints

### GET /api/status
Get bridge status (running, last scan, uptime).

### GET /api/config
Get current configuration.

### POST /api/config
Update configuration.

### POST /api/scan
Submit a simulated NFC scan.

Request body:
```json
{
  "uid": "CARD_UID"
}
```

### GET /api/logs?limit=100
Get latest scan logs.

### POST /api/healthcheck
Test connectivity to backend with dummy scan.

## Configuration

Configuration is stored in `storage/config.json`:

```json
{
  "endpoint_url": "https://.../receive-nfc-scan",
  "tenant_id": "uuid",
  "device_id": "reader-entrance-01",
  "debounce_seconds": 2,
  "request_timeout_ms": 5000,
  "enabled": true
}
```

## Logs

Logs are stored in `storage/logs.jsonl` (JSON Lines format).

Each log entry:
```json
{
  "timestamp": "2024-01-01T12:00:00Z",
  "uid": "CARD_UID",
  "status": "sent|allow|deny|ignored|error",
  "response_message": "...",
  "http_status": 200
}
```

## Architecture

```
Desktop App
    ↓ (HTTP)
Bridge API (FastAPI)
    ↓ (HTTP)
External Backend (Supabase/Lovable)
```

## Development

The service is designed to be:
- **Testable**: All services are modular
- **Observable**: Comprehensive logging
- **Reliable**: Error handling prevents crashes
- **Extensible**: Easy to add USB/NFC hardware later

## Next Steps

- Add USB/NFC hardware integration
- Add authentication (if needed)
- Add rate limiting
- Add metrics/telemetry
