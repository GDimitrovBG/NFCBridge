import { BridgeApiService, ScanResponse } from './bridgeApi';
import { LogEntry } from './storage';

export interface ScanResult {
  success: boolean;
  status: LogEntry['status'];
  httpStatus?: number;
  responseMessage?: string;
  rawResponse?: string;
  error?: string;
}

export class ScanSenderService {
  /**
   * Send scan via Bridge API
   */
  static async sendScan(uid: string): Promise<ScanResult> {
    try {
      const response: ScanResponse = await BridgeApiService.sendScan(uid);

      // Map bridge status to app status
      let status: LogEntry['status'] = 'sent';
      if (response.status === 'allow') {
        status = 'success';
      } else if (response.status === 'deny') {
        status = 'deny';
      } else if (response.status === 'ignored') {
        status = 'ignored';
      } else if (response.status === 'error') {
        status = 'error';
      }

      return {
        success: response.status === 'allow' || response.status === 'sent',
        status,
        httpStatus: response.http_status,
        responseMessage: response.error || JSON.stringify(response.response || {}),
        rawResponse: JSON.stringify(response),
      };
    } catch (error: any) {
      return {
        success: false,
        status: 'error',
        responseMessage: error.message || 'Failed to send scan',
        rawResponse: String(error),
      };
    }
  }

  /**
   * Test connection via healthcheck
   */
  static async testConnection(): Promise<ScanResult> {
    try {
      const result = await BridgeApiService.healthcheck();

      return {
        success: result.success,
        status: result.success ? 'success' : 'error',
        httpStatus: result.http_status,
        responseMessage: result.response_message || result.error || 'Healthcheck completed',
        rawResponse: JSON.stringify(result),
      };
    } catch (error: any) {
      return {
        success: false,
        status: 'error',
        responseMessage: error.message || 'Healthcheck failed',
        rawResponse: String(error),
      };
    }
  }
}
