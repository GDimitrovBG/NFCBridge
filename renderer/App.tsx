import React, { useState, useEffect } from 'react';
import ConfigurationScreen from './screens/ConfigurationScreen';
import ScanInput from './components/ScanInput';
import LogViewer from './components/LogViewer';
import { StorageService, AppConfig, LogEntry } from './services/storage';
import { BridgeApiService, NfcStatus } from './services/bridgeApi';
import { ScanSenderService } from './services/scanSender';

function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [activeTab, setActiveTab] = useState<'config' | 'scan' | 'logs'>('scan');
  const [bridgeAvailable, setBridgeAvailable] = useState<boolean | null>(null);
  const [nfcStatus, setNfcStatus] = useState<NfcStatus | null>(null);
  const [nfcError, setNfcError] = useState<string | null>(null);

  useEffect(() => {
    // Security warning about Bridge Key
    console.warn(
      '%c⚠️ SECURITY WARNING',
      'color: red; font-weight: bold; font-size: 14px;',
      '\nBridge Key is sensitive information. Do not share it or expose it in screenshots/logs.'
    );
    
    // Check if electronAPI is available
    if (!window.electronAPI) {
      console.error('electronAPI is not available!');
      return;
    }
    
    let logInterval: NodeJS.Timeout | null = null;
    let nfcInterval: NodeJS.Timeout | null = null;
    
    const checkBridgeAndLoad = async () => {
      // Check if bridge is available
      const available = await BridgeApiService.checkAvailability();
      setBridgeAvailable(available);

      if (available) {
        await loadConfig();
        await loadLogs();
        await ensureNfcReader();
        // Auto-refresh logs every 2 seconds
        logInterval = setInterval(loadLogs, 2000);
        // Refresh NFC status every 5 seconds
        nfcInterval = setInterval(ensureNfcReader, 5000);
      } else {
        console.warn('Bridge API is not available. Make sure Python bridge is running on http://127.0.0.1:8000');
      }
    };
    
    checkBridgeAndLoad();
    
    return () => {
      if (logInterval) {
        clearInterval(logInterval);
      }
      if (nfcInterval) {
        clearInterval(nfcInterval);
      }
    };
  }, []);

  const ensureNfcReader = async () => {
    try {
      const status = await BridgeApiService.getNfcStatus();
      setNfcStatus(status);
      setNfcError(null);

      if (!status.available) {
        setNfcError('pyscard не е наличен в bridge-а. Инсталирайте pyscard.');
        return;
      }

      if (!status.reading) {
        // Try to start reader
        const readers = await BridgeApiService.listNfcReaders();
        if (!readers.available || readers.readers.length === 0) {
          setNfcError('Няма намерени NFC readers (PC/SC). Проверете драйвера за ACR122U.');
          return;
        }
        const startResult = await BridgeApiService.startNfcReading(readers.readers[0]);
        setNfcStatus((prev) => ({
          ...(prev || status),
          reading: true,
          reader: startResult.reader || readers.readers[0],
        }));
      }
    } catch (error: any) {
      setNfcError(error.message || 'Грешка при стартиране на NFC reader');
    }
  };

  const loadConfig = async () => {
    try {
      const bridgeConfig = await BridgeApiService.getConfig();
      // Map bridge config to app config
      const appConfig: AppConfig = {
        endpoint_url: bridgeConfig.endpoint_url || '',
        base_url: bridgeConfig.base_url || '',
        nfc_checkin_url: bridgeConfig.nfc_checkin_url || '',
        nfc_register_url: bridgeConfig.nfc_register_url || '',
        receive_nfc_scan_url: bridgeConfig.receive_nfc_scan_url || '',
        scan_logs_url: bridgeConfig.scan_logs_url || '',
        nfc_bridge_key: bridgeConfig.nfc_bridge_key || '',
        tenant_id: bridgeConfig.tenant_id || '', // Deprecated: kept for display only
        device_id: bridgeConfig.device_id,
        debounce_seconds: bridgeConfig.debounce_seconds,
        request_timeout_ms: bridgeConfig.request_timeout_ms,
      };
      setConfig(appConfig);
    } catch (error) {
      console.error('Error loading config from bridge:', error);
      // Set default config on error
      setConfig({
        endpoint_url: '',
        base_url: '',
        nfc_checkin_url: '',
        nfc_register_url: '',
        receive_nfc_scan_url: '',
        scan_logs_url: '',
        nfc_bridge_key: '',
        tenant_id: '', // Deprecated: kept for display only
        device_id: '',
        debounce_seconds: 2,
        request_timeout_ms: 5000,
      });
    }
  };

  const loadLogs = async () => {
    try {
      const bridgeLogs = await BridgeApiService.getLogs(50); // Show last 50 scans
      // Map bridge logs to app logs - sanitize sensitive data
      const appLogs: LogEntry[] = bridgeLogs.logs.map((log) => {
        // Sanitize log data - remove any sensitive keys
        const sanitizedLog: any = { ...log };
        if (sanitizedLog.nfc_bridge_key) {
          delete sanitizedLog.nfc_bridge_key;
        }
        // Mask any Authorization headers in response_message
        let sanitizedMessage = sanitizedLog.response_message;
        if (sanitizedMessage && typeof sanitizedMessage === 'string') {
          sanitizedMessage = sanitizedMessage.replace(/Bearer\s+[A-Za-z0-9_-]+/gi, 'Bearer •••••••••••••••••');
        }
        
        return {
          id: log.timestamp + '-' + log.uid,
          timestamp: new Date(log.timestamp).getTime(),
          uid: log.uid,
          device_id: (log as any).device_id || undefined,
          status: log.status === 'allow' ? 'success' : log.status,
          responseMessage: sanitizedMessage || undefined,
          httpStatus: log.http_status || undefined,
          rawResponse: JSON.stringify(sanitizedLog),
        };
      });
      setLogs(appLogs);
    } catch (error) {
      console.error('Error loading logs from bridge:', error);
      setLogs([]);
    }
  };

  const handleConfigSave = async (newConfig: AppConfig) => {
    try {
      // Update bridge config
      await BridgeApiService.updateConfig({
        endpoint_url: newConfig.endpoint_url,
        base_url: newConfig.base_url,
        nfc_checkin_url: newConfig.nfc_checkin_url,
        nfc_register_url: newConfig.nfc_register_url,
        receive_nfc_scan_url: newConfig.receive_nfc_scan_url,
        scan_logs_url: newConfig.scan_logs_url,
        nfc_bridge_key: newConfig.nfc_bridge_key,
        tenant_id: newConfig.tenant_id, // Deprecated: kept for display only
        device_id: newConfig.device_id,
        debounce_seconds: newConfig.debounce_seconds,
        request_timeout_ms: newConfig.request_timeout_ms,
      });
      setConfig(newConfig);
      alert('Конфигурацията е запазена успешно!');
    } catch (error: any) {
      alert('Грешка при запазване: ' + error.message);
    }
  };

  const handleScan = async (uid: string) => {
    console.log('🟢 [App] handleScan called with UID:', uid);
    
    if (!config) {
      console.warn('⚠️ [App] Config not loaded, redirecting to config tab');
      alert('Моля, конфигурирайте приложението първо.');
      setActiveTab('config');
      return;
    }

    if (bridgeAvailable === false) {
      console.error('❌ [App] Bridge API not available');
      alert('Bridge API не е наличен. Моля, стартирайте Python bridge на http://127.0.0.1:8000');
      return;
    }

    // Send scan via bridge (bridge handles debounce)
    try {
      console.log('🟢 [App] Sending scan to Bridge API...');
      const result = await ScanSenderService.sendScan(uid);
      console.log('🟢 [App] Scan result:', result);

      // Reload logs to get updated from bridge
      await loadLogs();
      console.log('🟢 [App] Logs reloaded');

      // Play sound if configured
      if (result.status === 'success') {
        playSound('success');
      } else if (result.status === 'deny') {
        playSound('deny');
      }
    } catch (error: any) {
      console.error('❌ [App] Error sending scan:', error);
      alert('Грешка при изпращане на scan: ' + error.message);
    }
  };

  const playSound = (type: 'success' | 'deny') => {
    // Simple beep using Web Audio API
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.value = type === 'success' ? 800 : 400;
    oscillator.type = 'sine';

    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.2);
  };

  const handleClearLogs = async () => {
    // Note: Logs are stored in bridge, clearing is not supported yet
    alert('Логовете се съхраняват в Bridge API. Функцията за изтриване ще бъде добавена скоро.');
  };

  if (!window.electronAPI) {
    return (
      <div className="flex items-center justify-center h-screen bg-red-50">
        <div className="text-center p-8">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Грешка</h1>
          <p className="text-gray-700">electronAPI не е наличен. Моля, рестартирайте приложението.</p>
          <p className="text-sm text-gray-500 mt-2">Проверете конзолата за повече детайли.</p>
        </div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-gray-500">Зареждане...</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">NFC Scan Bridge</h1>
            <p className="text-sm text-gray-600 mt-1">Access Control System</p>
          </div>
          {bridgeAvailable !== null && (
            <div className="flex items-center gap-2">
              <div
                className={`w-3 h-3 rounded-full ${
                  bridgeAvailable ? 'bg-green-500' : 'bg-red-500'
                }`}
              />
              <span className="text-sm text-gray-600">
                {bridgeAvailable ? 'Bridge API: Активен' : 'Bridge API: Неактивен'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-200 flex">
        <button
          onClick={() => setActiveTab('config')}
          className={`px-6 py-3 font-medium text-sm transition-colors ${
            activeTab === 'config'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Конфигурация
        </button>
        <button
          onClick={() => setActiveTab('scan')}
          className={`px-6 py-3 font-medium text-sm transition-colors ${
            activeTab === 'scan'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Сканиране
        </button>
        <button
          onClick={() => setActiveTab('logs')}
          className={`px-6 py-3 font-medium text-sm transition-colors ${
            activeTab === 'logs'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Логове
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        {bridgeAvailable && nfcError && (
          <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded text-sm text-yellow-800">
            <p className="font-medium">⚠️ NFC reader не е активен</p>
            <p className="text-xs mt-1">{nfcError}</p>
          </div>
        )}
        {bridgeAvailable && nfcStatus?.reading && nfcStatus.reader && (
          <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded text-sm text-green-800">
            ✓ Активен NFC reader: {nfcStatus.reader}
          </div>
        )}
        {activeTab === 'config' && (
          <ConfigurationScreen config={config} onSave={handleConfigSave} />
        )}
        {activeTab === 'scan' && <ScanInput onScan={handleScan} />}
        {activeTab === 'logs' && (
          <LogViewer logs={logs} onClear={handleClearLogs} />
        )}
      </div>
    </div>
  );
}

export default App;
