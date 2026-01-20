import React, { useState, useEffect } from 'react';
import { AppConfig } from '../services/storage';
import { ScanSenderService } from '../services/scanSender';

interface Props {
  config: AppConfig;
  onSave: (config: AppConfig) => void;
}

// Helper function to mask sensitive keys
const maskKey = (key: string): string => {
  if (!key || key.length <= 8) {
    return '•'.repeat(key.length || 8);
  }
  return `${key.substring(0, 4)}${'•'.repeat(Math.max(8, key.length - 8))}${key.substring(key.length - 4)}`;
};

export default function ConfigurationScreen({ config, onSave }: Props) {
  const [formData, setFormData] = useState<AppConfig>(config);
  const [errors, setErrors] = useState<Partial<Record<keyof AppConfig, string>>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [showBridgeKey, setShowBridgeKey] = useState(false);
  const [bridgeKeyValue, setBridgeKeyValue] = useState('');

  useEffect(() => {
    setFormData(config);
    // Store original key value for editing, but don't display it by default
    setBridgeKeyValue(config.nfc_bridge_key || '');
    setShowBridgeKey(false);
  }, [config]);

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof AppConfig, string>> = {};

    // Validate NFC Check-in URL (required)
    if (!formData.nfc_checkin_url.trim()) {
      newErrors.nfc_checkin_url = 'NFC Check-in URL е задължителен';
    } else {
      try {
        new URL(formData.nfc_checkin_url);
      } catch {
        newErrors.nfc_checkin_url = 'Невалиден URL';
      }
    }

    // NFC Bridge Key is required
    if (!formData.nfc_bridge_key.trim()) {
      newErrors.nfc_bridge_key = 'NFC Bridge Key е задължителен';
    }

    // tenant_id is deprecated - no longer required
    // if (!formData.tenant_id.trim()) {
    //   newErrors.tenant_id = 'Tenant ID е задължителен';
    // }

    if (!formData.device_id.trim()) {
      newErrors.device_id = 'Device ID е задължителен';
    }

    if (formData.debounce_seconds < 0) {
      newErrors.debounce_seconds = 'Debounce трябва да е >= 0';
    }

    if (formData.request_timeout_ms < 1000) {
      newErrors.request_timeout_ms = 'Timeout трябва да е >= 1000ms';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) {
      return;
    }

    setIsSaving(true);
    try {
      await onSave(formData);
      setTestResult(null);
      alert('Конфигурацията е запазена успешно!');
    } catch (error) {
      alert('Грешка при запазване: ' + (error as Error).message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    if (!validate()) {
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      // First update config in bridge
      const { BridgeApiService } = await import('../services/bridgeApi');
      await BridgeApiService.updateConfig({
        nfc_checkin_url: formData.nfc_checkin_url,
        nfc_bridge_key: formData.nfc_bridge_key,
        device_id: formData.device_id,
        request_timeout_ms: formData.request_timeout_ms,
      });

      // Then test connection using new test-connection endpoint
      const result = await BridgeApiService.testConnection();

      // Format test result with user-friendly messages
      if (result.success) {
        setTestResult(`✅ ${result.response_message || 'Успешно свързване!'}\nHTTP ${result.http_status}`);
        if (result.response_data) {
          setTestResult(prev => prev + `\n\nResponse:\n${JSON.stringify(result.response_data, null, 2)}`);
        }
      } else {
        setTestResult(`❌ ${result.response_message || result.error || 'Грешка при тестване'}\nHTTP ${result.http_status || 'N/A'}`);
      }
    } catch (error) {
      setTestResult('❌ Грешка: ' + (error as Error).message);
    } finally {
      setIsTesting(false);
    }
  };

  const updateField = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-6">Конфигурация</h2>

        <div className="space-y-4">
          {/* NFC Check-in URL */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              NFC Check-in URL *
            </label>
            <input
              type="url"
              value={formData.nfc_checkin_url}
              onChange={(e) => updateField('nfc_checkin_url', e.target.value)}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                errors.nfc_checkin_url ? 'border-red-500' : 'border-gray-300'
              }`}
              placeholder="https://fbguyeubvuyudbgwpmva.supabase.co/functions/v1/nfc-checkin"
            />
            {errors.nfc_checkin_url && (
              <p className="mt-1 text-sm text-red-600">{errors.nfc_checkin_url}</p>
            )}
            <p className="mt-1 text-xs text-gray-500">
              Edge function URL за NFC check-in заявки
            </p>
          </div>

          {/* Device ID */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Device ID *
            </label>
            <input
              type="text"
              value={formData.device_id}
              onChange={(e) => updateField('device_id', e.target.value)}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                errors.device_id ? 'border-red-500' : 'border-gray-300'
              }`}
              placeholder="reader-entrance-01"
            />
            {errors.device_id && (
              <p className="mt-1 text-sm text-red-600">{errors.device_id}</p>
            )}
            <p className="mt-1 text-xs text-gray-500">
              Уникален идентификатор на устройството (използва се за резолване на tenant server-side)
            </p>
          </div>

          {/* NFC Bridge Key */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-gray-700">
                NFC Bridge Key *
              </label>
              <button
                type="button"
                onClick={() => {
                  if (showBridgeKey) {
                    setShowBridgeKey(false);
                    setBridgeKeyValue(formData.nfc_bridge_key);
                  } else {
                    setShowBridgeKey(true);
                  }
                }}
                className="text-xs text-blue-600 hover:text-blue-800 underline"
              >
                {showBridgeKey ? 'Скрий' : 'Покажи'}
              </button>
            </div>
            <div className="relative">
              <input
                type={showBridgeKey ? 'text' : 'password'}
                value={showBridgeKey ? bridgeKeyValue : (formData.nfc_bridge_key ? maskKey(formData.nfc_bridge_key) : '')}
                onChange={(e) => {
                  const newValue = e.target.value;
                  setBridgeKeyValue(newValue);
                  updateField('nfc_bridge_key', newValue);
                }}
                onFocus={() => {
                  if (!showBridgeKey) {
                    setShowBridgeKey(true);
                    setBridgeKeyValue(formData.nfc_bridge_key || '');
                  }
                }}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  errors.nfc_bridge_key ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="Въведете NFC Bridge Key за автентикация"
              />
            </div>
            {errors.nfc_bridge_key && (
              <p className="mt-1 text-sm text-red-600">{errors.nfc_bridge_key}</p>
            )}
            <div className="mt-2 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
              <p className="text-xs text-yellow-800 font-medium mb-1">
                ⚠️ ВАЖНО: Bridge Key е чувствителна информация
              </p>
              <ul className="text-xs text-yellow-700 list-disc list-inside space-y-1">
                <li>Не споделяйте ключа с никого</li>
                <li>Не го публикувайте в скрийншоти или логове</li>
                <li>Ако ключът е компрометиран, сменете го веднага</li>
                <li>Ключът се използва за автентикация към edge functions</li>
              </ul>
            </div>
            <div className="mt-2">
              <button
                type="button"
                onClick={() => {
                  if (confirm('Сигурни ли сте, че искате да смените Bridge Key?\n\nТова ще изисква актуализация на ключа в backend системата.')) {
                    // Clear the field - user needs to enter new key
                    setBridgeKeyValue('');
                    updateField('nfc_bridge_key', '');
                    setShowBridgeKey(true);
                  }
                }}
                className="text-xs text-gray-600 hover:text-gray-800 underline"
              >
                🔄 Rotate Bridge Key (UI помощ)
              </button>
            </div>
          </div>

          {/* Debounce Seconds */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Debounce (секунди)
            </label>
            <input
              type="number"
              min="0"
              step="0.1"
              value={formData.debounce_seconds}
              onChange={(e) => updateField('debounce_seconds', parseFloat(e.target.value) || 0)}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                errors.debounce_seconds ? 'border-red-500' : 'border-gray-300'
              }`}
            />
            {errors.debounce_seconds && (
              <p className="mt-1 text-sm text-red-600">{errors.debounce_seconds}</p>
            )}
          </div>

          {/* Request Timeout */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Request Timeout (милисекунди)
            </label>
            <input
              type="number"
              min="1000"
              step="100"
              value={formData.request_timeout_ms}
              onChange={(e) => updateField('request_timeout_ms', parseInt(e.target.value) || 5000)}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                errors.request_timeout_ms ? 'border-red-500' : 'border-gray-300'
              }`}
            />
            {errors.request_timeout_ms && (
              <p className="mt-1 text-sm text-red-600">{errors.request_timeout_ms}</p>
            )}
          </div>
        </div>

        {/* Test Result */}
        {testResult && (
          <div className={`mt-4 p-3 rounded-md ${
            testResult.startsWith('✅') ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
          }`}>
            <pre className="text-sm whitespace-pre-wrap font-mono">{testResult}</pre>
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 flex gap-3">
          <button
            onClick={handleTest}
            disabled={isTesting || isSaving}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isTesting ? 'Тестване...' : 'Тест на връзката'}
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || isTesting}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isSaving ? 'Запазване...' : 'Запази'}
          </button>
        </div>
      </div>
    </div>
  );
}
