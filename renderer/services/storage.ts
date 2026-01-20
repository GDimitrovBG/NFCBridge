export interface AppConfig {
  endpoint_url: string;
  base_url: string;
  nfc_checkin_url: string;
  nfc_register_url: string;
  receive_nfc_scan_url: string;
  scan_logs_url: string;
  nfc_bridge_key: string;
  tenant_id: string; // Deprecated: kept for display only, not sent in requests
  device_id: string;
  debounce_seconds: number;
  request_timeout_ms: number;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  uid: string;
  device_id?: string;
  status: 'sent' | 'success' | 'deny' | 'ignored' | 'error';
  responseMessage?: string;
  httpStatus?: number;
  rawResponse?: string;
}

declare global {
  interface Window {
    electronAPI: {
      getStoreValue: (key: string) => Promise<any>;
      setStoreValue: (key: string, value: any) => Promise<boolean>;
      getAllStore: () => Promise<any>;
      clearStore: () => Promise<boolean>;
    };
  }
}

export class StorageService {
  private static readonly CONFIG_KEYS = {
    ENDPOINT_URL: 'endpoint_url',
    TENANT_ID: 'tenant_id',
    DEVICE_ID: 'device_id',
    DEBOUNCE_SECONDS: 'debounce_seconds',
    REQUEST_TIMEOUT_MS: 'request_timeout_ms',
    LOGS: 'logs',
  };

  static async getConfig(): Promise<AppConfig> {
    if (!window.electronAPI) {
      console.error('electronAPI is not available');
      throw new Error('electronAPI is not available');
    }
    const all = await window.electronAPI.getAllStore();
    return {
      endpoint_url: all.endpoint_url || '',
      base_url: all.base_url || '',
      nfc_checkin_url: all.nfc_checkin_url || '',
      nfc_register_url: all.nfc_register_url || '',
      receive_nfc_scan_url: all.receive_nfc_scan_url || '',
      scan_logs_url: all.scan_logs_url || '',
      nfc_bridge_key: all.nfc_bridge_key || '',
      tenant_id: all.tenant_id || '', // Deprecated: kept for display only
      device_id: all.device_id || '',
      debounce_seconds: all.debounce_seconds ?? 2,
      request_timeout_ms: all.request_timeout_ms ?? 5000,
    };
  }

  static async saveConfig(config: Partial<AppConfig>): Promise<void> {
    if (!window.electronAPI) {
      throw new Error('electronAPI is not available');
    }
    for (const [key, value] of Object.entries(config)) {
      await window.electronAPI.setStoreValue(key, value);
    }
  }

  static async getLogs(): Promise<LogEntry[]> {
    if (!window.electronAPI) {
      return [];
    }
    const logs = await window.electronAPI.getStoreValue('logs');
    return Array.isArray(logs) ? logs : [];
  }

  static async saveLogs(logs: LogEntry[]): Promise<void> {
    if (!window.electronAPI) {
      return;
    }
    await window.electronAPI.setStoreValue('logs', logs);
  }

  static async addLog(entry: LogEntry): Promise<void> {
    if (!window.electronAPI) {
      console.warn('electronAPI not available, log not saved');
      return;
    }
    const logs = await this.getLogs();
    logs.unshift(entry); // Add to beginning
    // Keep only last 1000 logs
    if (logs.length > 1000) {
      logs.splice(1000);
    }
    await this.saveLogs(logs);
  }

  static async updateLog(id: string, updates: Partial<LogEntry>): Promise<void> {
    if (!window.electronAPI) {
      return;
    }
    const logs = await this.getLogs();
    const index = logs.findIndex((log) => log.id === id);
    if (index !== -1) {
      logs[index] = { ...logs[index], ...updates };
      await this.saveLogs(logs);
    }
  }

  static async clearLogs(): Promise<void> {
    if (!window.electronAPI) {
      return;
    }
    await window.electronAPI.setStoreValue('logs', []);
  }
}
