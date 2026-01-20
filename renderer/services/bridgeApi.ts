/**
 * Service for communicating with the Python Bridge API
 */

const BRIDGE_API_URL = 'http://127.0.0.1:8000/api';

export interface BridgeConfig {
  endpoint_url: string;
  base_url: string;
  nfc_checkin_url: string;
  nfc_register_url: string;
  receive_nfc_scan_url: string;
  scan_logs_url: string;
  nfc_bridge_key: string;
  tenant_id: string; // Deprecated: kept for display only
  device_id: string;
  debounce_seconds: number;
  request_timeout_ms: number;
  enabled?: boolean;
}

export interface BridgeStatus {
  running: boolean;
  last_scan_at: string | null;
  last_error: string | null;
  uptime_seconds: number;
}

export interface BridgeLogEntry {
  timestamp: string;
  uid: string;
  status: 'sent' | 'allow' | 'deny' | 'ignored' | 'error';
  response_message?: string | null;
  http_status?: number | null;
}

export interface BridgeLogsResponse {
  logs: BridgeLogEntry[];
  total: number;
}

export interface ScanResponse {
  status: 'sent' | 'allow' | 'deny' | 'ignored' | 'error';
  uid: string;
  http_status?: number;
  response?: any;
  error?: string;
}

export interface NfcStatus {
  reading: boolean;
  reader: string | null;
  last_uid: string | null;
  last_scan_time: number | null;
  available: boolean;
}

export interface NfcReadersResponse {
  readers: string[];
  available: boolean;
}

export interface NfcStartResponse {
  success: boolean;
  reader: string | null;
  available_readers: string[];
}

export class BridgeApiService {
  /**
   * Check if bridge API is available
   */
  static async checkAvailability(): Promise<boolean> {
    try {
      const response = await fetch(`${BRIDGE_API_URL.replace('/api', '')}/`, {
        method: 'GET',
        signal: AbortSignal.timeout(2000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Get bridge status
   */
  static async getStatus(): Promise<BridgeStatus> {
    const response = await fetch(`${BRIDGE_API_URL}/status`);
    if (!response.ok) {
      throw new Error(`Failed to get status: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Get bridge configuration
   */
  static async getConfig(): Promise<BridgeConfig> {
    const response = await fetch(`${BRIDGE_API_URL}/config`);
    if (!response.ok) {
      throw new Error(`Failed to get config: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Update bridge configuration
   */
  static async updateConfig(updates: Partial<BridgeConfig>): Promise<BridgeConfig> {
    const response = await fetch(`${BRIDGE_API_URL}/config`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updates),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(error.detail || `Failed to update config: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Send a scan to the bridge
   */
  static async sendScan(uid: string): Promise<ScanResponse> {
    const response = await fetch(`${BRIDGE_API_URL}/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ uid }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(error.detail || `Failed to send scan: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get logs from bridge
   */
  static async getLogs(limit: number = 100): Promise<BridgeLogsResponse> {
    const response = await fetch(`${BRIDGE_API_URL}/logs?limit=${limit}`);
    if (!response.ok) {
      throw new Error(`Failed to get logs: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Test connection to backend
   */
  static async healthcheck(): Promise<{
    success: boolean;
    endpoint_url: string;
    http_status?: number;
    error?: string;
    response_message?: string;
  }> {
    const response = await fetch(`${BRIDGE_API_URL}/healthcheck`, {
      method: 'POST',
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(error.detail || `Healthcheck failed: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Test connection to nfc-checkin endpoint with dummy UID
   */
  static async testConnection(): Promise<{
    success: boolean;
    endpoint_url: string;
    http_status?: number;
    error?: string;
    response_message?: string;
    response_data?: any;
  }> {
    const response = await fetch(`${BRIDGE_API_URL}/test-connection`, {
      method: 'POST',
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(error.detail || `Test connection failed: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * NFC Readers
   */
  static async listNfcReaders(): Promise<NfcReadersResponse> {
    const response = await fetch(`${BRIDGE_API_URL}/nfc/readers`);
    if (!response.ok) {
      throw new Error(`Failed to list NFC readers: ${response.statusText}`);
    }
    return response.json();
  }

  static async getNfcStatus(): Promise<NfcStatus> {
    const response = await fetch(`${BRIDGE_API_URL}/nfc/status`);
    if (!response.ok) {
      throw new Error(`Failed to get NFC status: ${response.statusText}`);
    }
    return response.json();
  }

  static async startNfcReading(readerName?: string): Promise<NfcStartResponse> {
    const url = readerName
      ? `${BRIDGE_API_URL}/nfc/start?reader_name=${encodeURIComponent(readerName)}`
      : `${BRIDGE_API_URL}/nfc/start`;
    const response = await fetch(url, { method: 'POST' });
    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(error.detail || `Failed to start NFC reader: ${response.statusText}`);
    }
    return response.json();
  }

  static async stopNfcReading(): Promise<{ success: boolean }> {
    const response = await fetch(`${BRIDGE_API_URL}/nfc/stop`, { method: 'POST' });
    if (!response.ok) {
      throw new Error(`Failed to stop NFC reader: ${response.statusText}`);
    }
    return response.json();
  }
}
