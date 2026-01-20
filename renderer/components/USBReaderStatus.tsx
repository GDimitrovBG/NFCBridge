import React, { useState, useEffect } from 'react';
import { USBDevice, DetectedUSBDevice } from '../types/electron';

interface Props {
  onScanDetected?: (uid: string) => void;
}

export default function USBReaderStatus({ onScanDetected }: Props) {
  const [devices, setDevices] = useState<USBDevice[]>([]);
  const [usbDevices, setUsbDevices] = useState<DetectedUSBDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>('');
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [currentPort, setCurrentPort] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [baudRate, setBaudRate] = useState<number>(9600);
  const [showAllDevices, setShowAllDevices] = useState<boolean>(false);
  const [showUSBDevices, setShowUSBDevices] = useState<boolean>(false);
  const [hidDevices, setHidDevices] = useState<Array<{
    vendorId: number;
    productId: number;
    manufacturer?: string;
    product?: string;
    serialNumber?: string;
    path: string;
  }>>([]);
  const [connectionType, setConnectionType] = useState<'serial' | 'hid' | 'usb-direct'>('usb-direct');
  const [usbDirectDevices, setUsbDirectDevices] = useState<Array<{
    vendorId: number;
    productId: number;
    manufacturer?: string;
    product?: string;
    serialNumber?: string;
    busNumber?: number;
    deviceAddress?: number;
  }>>([]);
  const [latestUSBDirectId, setLatestUSBDirectId] = useState<string>('');
  const [hasUSBPermissions, setHasUSBPermissions] = useState<boolean | null>(null);
  const [manualVendorId, setManualVendorId] = useState<string>('');
  const [manualProductId, setManualProductId] = useState<string>('');
  const [usbCommand, setUsbCommand] = useState<string>('');
  const [commandStatus, setCommandStatus] = useState<string>('');

  const getUSBDirectId = (device: {
    vendorId: number;
    productId: number;
    serialNumber?: string;
    busNumber?: number;
    deviceAddress?: number;
  }) => `${device.vendorId}:${device.productId}:${device.serialNumber || ''}:${device.busNumber || ''}:${device.deviceAddress || ''}`;

  useEffect(() => {
    loadDevices();
    loadUSBDevices();
    loadHIDDevices();
    loadUSBDirectDevices();
    checkUSBPermissions();
    checkStatus();
    setupEventListeners();

    // Auto-refresh device list every 3 seconds
    const refreshInterval = setInterval(() => {
      loadUSBDirectDevices();
      loadHIDDevices();
      loadDevices();
      checkStatus();
    }, 3000);

    return () => {
      clearInterval(refreshInterval);
      // Cleanup listeners
      if (window.electronAPI) {
        window.electronAPI.removeAllListeners('nfc-scan');
        window.electronAPI.removeAllListeners('usb-connected');
        window.electronAPI.removeAllListeners('usb-disconnected');
        window.electronAPI.removeAllListeners('usb-error');
      }
    };
  }, []);

  const setupEventListeners = () => {
    if (!window.electronAPI) return;

    window.electronAPI.onNFCScan((uid: string) => {
      console.log('🔵 [USBReaderStatus] NFC scan received from USB reader:', uid);
      if (onScanDetected) {
        console.log('🔵 [USBReaderStatus] Calling onScanDetected callback...');
        onScanDetected(uid);
      } else {
        console.warn('⚠️ [USBReaderStatus] onScanDetected callback is not set!');
      }
    });

    window.electronAPI.onUSBConnected((port: string) => {
      setIsConnected(true);
      setCurrentPort(port);
      setError('');
    });

    window.electronAPI.onUSBDisconnected(() => {
      setIsConnected(false);
      setCurrentPort('');
    });

    window.electronAPI.onUSBError((errorMsg: string) => {
      setError(errorMsg);
      setIsConnected(false);
      setIsConnecting(false);
    });
  };

  const loadUSBDevices = async () => {
    if (!window.electronAPI) return;
    try {
      const devices = await window.electronAPI.listAllUSBDevices();
      setUsbDevices(devices);
      console.log('USB Devices detected:', devices);
    } catch (err) {
      console.error('Error loading USB devices:', err);
    }
  };

  const loadHIDDevices = async () => {
    if (!window.electronAPI) return;
    try {
      const devices = await window.electronAPI.listHIDDevices();
      setHidDevices(devices);
      console.log('HID Devices detected:', devices);
    } catch (err) {
      console.error('Error loading HID devices:', err);
    }
  };

  const loadUSBDirectDevices = async () => {
    if (!window.electronAPI) return;
    try {
      const devices = await window.electronAPI.listUSBDirectDevices();
      const sorted = [...devices].sort((a, b) => {
        const aBus = a.busNumber ?? 0;
        const bBus = b.busNumber ?? 0;
        if (aBus !== bBus) return bBus - aBus;
        const aAddr = a.deviceAddress ?? 0;
        const bAddr = b.deviceAddress ?? 0;
        return bAddr - aAddr;
      });
      setUsbDirectDevices(sorted);
      const latest = sorted[0];
      if (latest) {
        const latestId = `${latest.vendorId}:${latest.productId}:${latest.serialNumber || ''}:${latest.busNumber || ''}:${latest.deviceAddress || ''}`;
        setLatestUSBDirectId(latestId);
      }
      console.log('🔍 USB Direct Devices detected:', sorted);
      
      // Detailed logging
      console.log(`📊 Total USB Direct devices: ${sorted.length}`);
      sorted.forEach((device, index) => {
        console.log(`  ${index + 1}. ${device.product || 'Unknown'} (${device.manufacturer || 'Unknown'})`);
        console.log(`     Vendor ID: 0x${device.vendorId.toString(16).padStart(4, '0')}`);
        console.log(`     Product ID: 0x${device.productId.toString(16).padStart(4, '0')}`);
        console.log(`     Serial: ${device.serialNumber || 'N/A'}`);
      });
      
      // Check for NC001
      const nc001 = sorted.find((d) => d.vendorId === 0xae68 && d.productId === 0x8001);
      if (nc001) {
        console.log('✅ NC001 FOUND!', nc001);
      } else {
        console.warn('❌ NC001 (0xae68:0x8001) NOT found in USB Direct devices');
        console.warn('   Looking for devices with vendorId=0xae68 and productId=0x8001');
        console.warn('   Found devices:', sorted.map(d => `0x${d.vendorId.toString(16)}:0x${d.productId.toString(16)}`));
      }
    } catch (err) {
      console.error('❌ Error loading USB Direct devices:', err);
    }
  };

  const checkUSBPermissions = async () => {
    if (!window.electronAPI) return;
    try {
      const hasPermissions = await window.electronAPI.checkUSBPermissions();
      setHasUSBPermissions(hasPermissions);
      console.log('USB permissions check:', hasPermissions);
    } catch (err) {
      console.error('Error checking USB permissions:', err);
      setHasUSBPermissions(false);
    }
  };

  const handleRequestPermissions = async () => {
    if (!window.electronAPI) return;
    try {
      const opened = await window.electronAPI.requestUSBPermissions();
      if (opened) {
        // Wait a bit and check again
        setTimeout(async () => {
          await checkUSBPermissions();
        }, 2000);
      }
    } catch (err) {
      console.error('Error requesting permissions:', err);
    }
  };


  const loadDevices = async () => {
    if (!window.electronAPI) return;
    try {
      setError('');
      
      // Always load all devices first to see what's available
      const allDevices = await window.electronAPI.listAllDevices();
      console.log('=== ALL DEVICES FROM SerialPort.list() ===');
      console.log(`Total devices found: ${allDevices.length}`);
      allDevices.forEach((device, index) => {
        console.log(`${index + 1}. ${device.path}`);
        console.log(`   Manufacturer: ${device.manufacturer || 'N/A'}`);
        console.log(`   Vendor ID: ${device.vendorId || 'N/A'}`);
        console.log(`   Product ID: ${device.productId || 'N/A'}`);
        console.log(`   Serial: ${device.serialNumber || 'N/A'}`);
        console.log('');
      });
      
      const deviceList = showAllDevices
        ? allDevices
        : await window.electronAPI.listUSBDevices();
      
      setDevices(deviceList);
      
      if (deviceList.length === 0) {
        if (allDevices.length === 0) {
          setError(
            'Няма намерени serial портове. Устройството може да не е монтирано като serial port или липсва драйвер.'
          );
        } else {
          setError(
            `Намерени са ${allDevices.length} порт(а), но никой не минава филтъра за USB. Маркирайте "Покажи всички устройства" за да видите всички портове.`
          );
        }
      } else {
        console.log(`\n=== FILTERED USB DEVICES (${deviceList.length} out of ${allDevices.length}) ===`);
        deviceList.forEach((device, index) => {
          console.log(`${index + 1}. ${device.path} - ${device.manufacturer || 'Unknown'}`);
        });
      }
    } catch (err) {
      console.error('Error loading devices:', err);
      setError('Грешка при зареждане на устройства: ' + (err as Error).message);
    }
  };

  const checkStatus = async () => {
    if (!window.electronAPI) return;
    try {
      if (connectionType === 'usb-direct') {
        const status = await window.electronAPI.getUSBDirectStatus();
        setIsConnected(status.connected);
        setCurrentPort(status.device || '');
      } else if (connectionType === 'hid') {
        const status = await window.electronAPI.getHIDStatus();
        setIsConnected(status.connected);
        setCurrentPort(status.device || '');
      } else {
        const status = await window.electronAPI.getUSBStatus();
        setIsConnected(status.connected);
        setCurrentPort(status.port || '');
      }
    } catch (err) {
      console.error('Error checking status:', err);
    }
  };

  const handleConnect = async () => {
    if (!window.electronAPI) return;

    setIsConnecting(true);
    setError('');

    try {
      let success = false;
      
      if (connectionType === 'usb-direct') {
        // Allow connecting to any USB Direct device, not just NC001
        if (usbDirectDevices.length === 0) {
          setError('Няма намерени USB устройства. Моля, обновете списъка.');
          setIsConnecting(false);
          return;
        }
        
        // Try to find NC001 first, otherwise use first available device
        const nc001Device = usbDirectDevices.find(
          (d) => d.vendorId === 0xae68 && d.productId === 0x8001
        );
        const latestDevice = usbDirectDevices.find(
          (d) => getUSBDirectId(d) === latestUSBDirectId
        );
        
        const deviceToConnect = nc001Device || latestDevice || usbDirectDevices[0];
        success = await window.electronAPI.connectUSBDirect(deviceToConnect.vendorId, deviceToConnect.productId);
        
        if (success) {
          console.log(`✓ Свързано с устройство: ${deviceToConnect.product || 'Unknown'} (0x${deviceToConnect.vendorId.toString(16)}:0x${deviceToConnect.productId.toString(16)})`);
        }
      } else if (connectionType === 'hid') {
        // Find NC001 device (0xae68:0x8001)
        const nc001Device = hidDevices.find(
          (d) => d.vendorId === 0xae68 && d.productId === 0x8001
        );
        
        if (nc001Device) {
          success = await window.electronAPI.connectHID(0xae68, 0x8001);
        } else {
          setError('NC001 устройството не е намерено като HID устройство');
          setIsConnecting(false);
          return;
        }
      } else {
        if (!selectedDevice) {
          setError('Моля, изберете устройство');
          setIsConnecting(false);
          return;
        }
        success = await window.electronAPI.connectUSB(selectedDevice, baudRate);
      }
      
      if (!success) {
        setError('Неуспешно свързване с устройството');
      }
    } catch (err) {
      setError('Грешка при свързване: ' + (err as Error).message);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleConnectManual = async (vendorId: number, productId: number) => {
    if (!window.electronAPI) return;
    
    setIsConnecting(true);
    setError('');
    
    try {
      const success = await window.electronAPI.connectUSBDirect(vendorId, productId);
      if (!success) {
        setError('Неуспешно свързване с устройството. Проверете правата за USB достъп.');
      }
    } catch (err) {
      setError('Грешка при свързване: ' + (err as Error).message);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleSendUSBCommand = async () => {
    if (!window.electronAPI) return;
    if (!usbCommand.trim()) {
      setCommandStatus('Моля, въведете HEX команда.');
      return;
    }

    setCommandStatus('Изпращане...');
    try {
      const result = await window.electronAPI.sendUSBDirectCommand(usbCommand);
      if (result.ok) {
        setCommandStatus('Командата е изпратена успешно.');
      } else {
        setCommandStatus(result.error || 'Грешка при изпращане.');
      }
    } catch (err) {
      setCommandStatus('Грешка при изпращане: ' + (err as Error).message);
    }
  };

  const handleDisconnect = async () => {
    if (!window.electronAPI) return;

    try {
      if (connectionType === 'usb-direct') {
        await window.electronAPI.disconnectUSBDirect();
      } else if (connectionType === 'hid') {
        await window.electronAPI.disconnectHID();
      } else {
        await window.electronAPI.disconnectUSB();
      }
      setIsConnected(false);
      setCurrentPort('');
      setError('');
    } catch (err) {
      setError('Грешка при изключване: ' + (err as Error).message);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">USB NFC Reader</h3>

      {/* USB Permissions Warning */}
      {hasUSBPermissions === false && (
        <div className="mb-4 p-4 bg-yellow-50 border-2 border-yellow-400 rounded-lg">
          <div className="flex items-start gap-3">
            <div className="text-2xl">⚠️</div>
            <div className="flex-1">
              <h4 className="font-semibold text-yellow-900 mb-2">
                Липсват права за USB достъп
              </h4>
              <p className="text-sm text-yellow-800 mb-3">
                На macOS, за достъп до USB устройства чрез libusb се изискват специални права.
              </p>
              
              <div className="bg-white p-3 rounded border border-yellow-300 mb-3">
                <p className="text-xs font-semibold text-yellow-900 mb-2">🔧 За Development (тестване):</p>
                <ol className="text-xs text-yellow-800 list-decimal list-inside space-y-1 mb-3">
                  <li>Затворете приложението</li>
                  <li>Отворете Terminal</li>
                  <li>Отидете в папката на проекта</li>
                  <li>Стартирайте: <code className="bg-yellow-100 px-1 rounded">sudo npm run dev</code></li>
                </ol>
                
                <p className="text-xs font-semibold text-yellow-900 mb-2">📦 За Production:</p>
                <p className="text-xs text-yellow-800">
                  Приложението трябва да бъде code-signed с USB entitlements. Това се прави автоматично при build.
                </p>
              </div>
              
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={handleRequestPermissions}
                  className="px-4 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 transition-colors font-medium text-sm"
                >
                  Покажи инструкции
                </button>
                <button
                  onClick={checkUSBPermissions}
                  className="px-4 py-2 bg-blue-100 text-blue-700 rounded-md hover:bg-blue-200 transition-colors font-medium text-sm"
                >
                  Провери отново
                </button>
              </div>
              
              <p className="text-xs text-yellow-700 mt-3">
                💡 Алтернатива: Опитайте Serial Port или HID режим, ако устройството ги поддържа.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Status */}
      <div className="mb-4">
        <div className="flex items-center gap-2 mb-2">
          <div
            className={`w-3 h-3 rounded-full ${
              isConnected ? 'bg-green-500' : 'bg-gray-400'
            }`}
          />
          <span className="text-sm font-medium text-gray-700">
            {isConnected ? `Свързано: ${currentPort}` : 'Не е свързано'}
          </span>
        </div>
        {error && (
          <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded text-sm text-red-700">
            {error}
            {error.includes('LIBUSB_ERROR_ACCESS') && (
              <div className="mt-3 p-3 bg-white rounded border border-red-300">
                <p className="text-xs font-semibold text-red-900 mb-2">Решение:</p>
                <p className="text-xs text-red-800 mb-2">
                  За development: Стартирайте приложението с <code className="bg-red-100 px-1 rounded">sudo npm run dev</code>
                </p>
                <p className="text-xs text-red-800">
                  За production: Приложението трябва да бъде code-signed с USB entitlements.
                </p>
                <button
                  onClick={handleRequestPermissions}
                  className="mt-2 px-3 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700 transition-colors"
                >
                  Покажи пълни инструкции
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Connection Type Selection */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Тип на връзката
        </label>
        <div className="flex gap-4 flex-wrap">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="connectionType"
              value="usb-direct"
              checked={connectionType === 'usb-direct'}
              onChange={() => setConnectionType('usb-direct')}
              disabled={isConnected || isConnecting}
              className="rounded"
            />
            <span className="text-sm">USB Direct (Препоръчително)</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="connectionType"
              value="hid"
              checked={connectionType === 'hid'}
              onChange={() => setConnectionType('hid')}
              disabled={isConnected || isConnecting}
              className="rounded"
            />
            <span className="text-sm">HID</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="connectionType"
              value="serial"
              checked={connectionType === 'serial'}
              onChange={() => setConnectionType('serial')}
              disabled={isConnected || isConnecting}
              className="rounded"
            />
            <span className="text-sm">Serial Port</span>
          </label>
        </div>
      </div>

      {/* Device Selection */}
      <div className="space-y-4">
        {connectionType === 'serial' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Изберете устройство
            </label>
          <select
            value={selectedDevice}
            onChange={(e) => setSelectedDevice(e.target.value)}
            disabled={isConnected || isConnecting}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          >
            <option value="">-- Изберете устройство --</option>
            {devices.map((device) => (
              <option key={device.path} value={device.path}>
                {device.path}
                {device.manufacturer ? ` (${device.manufacturer})` : ''}
                {device.vendorId && device.productId
                  ? ` [USB: ${device.vendorId}:${device.productId}]`
                  : ''}
              </option>
            ))}
          </select>
          </div>
        )}

        {connectionType === 'usb-direct' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              USB Direct Устройство
            </label>
            {isConnected && currentPort && (
              <div className="mb-2 p-2 bg-green-50 border border-green-200 rounded text-xs">
                <p className="text-green-800 font-medium">✓ Актуално свързано устройство:</p>
                <p className="text-green-700">{currentPort}</p>
              </div>
            )}
            <div className="p-3 bg-gray-50 rounded border border-gray-200">
              {usbDirectDevices.length === 0 ? (
                <div>
                  <p className="text-sm text-gray-600">Няма намерени USB устройства</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Проверете дали устройството е свързано и дали имате права за достъп.
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">
                    Намерени {usbDirectDevices.length} USB устройств{usbDirectDevices.length === 1 ? 'о' : 'а'}:
                  </p>
                  <div className="space-y-2">
                    {usbDirectDevices.map((device) => {
                      const deviceId = getUSBDirectId(device);
                      const isNC001 = device.vendorId === 0xae68 && device.productId === 0x8001;
                      const isCurrentlyConnected = isConnected && currentPort && currentPort.includes(device.vendorId.toString(16)) && currentPort.includes(device.productId.toString(16));
                      const isLatest = deviceId === latestUSBDirectId;
                      return (
                        <div 
                          key={deviceId}
                          className={`p-2 rounded border ${
                            isCurrentlyConnected 
                              ? 'bg-green-50 border-green-300' 
                              : isNC001 
                                ? 'bg-blue-50 border-blue-200' 
                                : 'bg-white border-gray-200'
                          }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <p className={`text-sm font-medium ${isCurrentlyConnected ? 'text-green-800' : isNC001 ? 'text-blue-700' : 'text-gray-700'}`}>
                                {isCurrentlyConnected && '✓ '}
                                {isNC001 && '⭐ '}
                                {isLatest && '🆕 '}
                                {device.product || 'Unknown'} ({device.manufacturer || 'Unknown'})
                              </p>
                              <p className="text-xs text-gray-600 mt-1">
                                VID: 0x{device.vendorId.toString(16).padStart(4, '0')}, 
                                PID: 0x{device.productId.toString(16).padStart(4, '0')}
                                {device.serialNumber && `, Serial: ${device.serialNumber}`}
                              </p>
                            </div>
                            {!isConnected && !isConnecting && (
                              <button
                                onClick={() => handleConnectManual(device.vendorId, device.productId)}
                                className="ml-2 px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700 transition-colors"
                              >
                                Свържи
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  
                  {error && error.includes('LIBUSB_ERROR_ACCESS') && (
                    <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded text-xs">
                      <p className="text-red-800 font-medium mb-2">⚠️ Проблем с правата за достъп!</p>
                      <p className="text-red-700 mb-2">
                        Приложението няма права за достъп до USB устройството.
                      </p>
                      <div className="text-red-600 space-y-1">
                        <p><strong>Решения:</strong></p>
                        <p>1. За development: стартирайте с <code className="bg-red-100 px-1 rounded">sudo npm run dev</code></p>
                        <p>2. Проверете System Preferences → Security & Privacy → Privacy</p>
                        <p>3. За production: приложението трябва да бъде code-signed</p>
                      </div>
                      <p className="text-red-600 mt-2 text-xs">
                        Вижте USB_PERMISSIONS.md за повече информация.
                      </p>
                    </div>
                  )}
                  
                  {isConnected && !error && (
                    <div className="mt-3 p-2 bg-blue-50 border border-blue-200 rounded text-xs">
                      <p className="text-blue-800 font-medium mb-1">📝 Диагностика:</p>
                      <p className="text-blue-700">
                        Устройството е свързано. Проверете логовете за детайли за получаваните данни.
                      </p>
                      <p className="text-blue-600 mt-1">
                        Ако не получавате данни, устройството може да изисква специфична команда за активиране.
                      </p>
                    </div>
                  )}
                  
                  <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded text-xs">
                    <p className="text-blue-800 font-medium mb-2">🔧 Ръчно свързване:</p>
                    <p className="text-blue-700 mb-2">
                      Ако устройството не е в списъка, можете да се свържете ръчно с VID/PID:
                    </p>
                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        placeholder="0xae68"
                        value={manualVendorId || ''}
                        onChange={(e) => setManualVendorId(e.target.value)}
                        className="flex-1 px-2 py-1 border border-gray-300 rounded text-xs"
                      />
                      <span className="text-gray-600">:</span>
                      <input
                        type="text"
                        placeholder="0x8001"
                        value={manualProductId || ''}
                        onChange={(e) => setManualProductId(e.target.value)}
                        className="flex-1 px-2 py-1 border border-gray-300 rounded text-xs"
                      />
                      <button
                        onClick={() => {
                          const vid = parseInt(manualVendorId || '0', 16);
                          const pid = parseInt(manualProductId || '0', 16);
                          if (vid && pid) {
                            handleConnectManual(vid, pid);
                          } else {
                            setError('Моля, въведете валидни Vendor ID и Product ID.');
                          }
                        }}
                        disabled={isConnecting || !manualVendorId || !manualProductId}
                        className="px-3 py-1 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-xs"
                      >
                        {isConnecting ? 'Свързване...' : 'Свържи'}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 p-3 bg-gray-50 border border-gray-200 rounded text-xs">
                    <p className="text-gray-800 font-medium mb-2">📤 Изпрати инициализираща команда</p>
                    <p className="text-gray-600 mb-2">
                      Ако устройството не изпраща данни, може да изисква команда за активиране.
                      Въведете HEX (например: <code className="bg-gray-100 px-1 rounded">FF 00 A0 01</code>).
                    </p>
                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        placeholder="HEX команда..."
                        value={usbCommand}
                        onChange={(e) => setUsbCommand(e.target.value)}
                        className="flex-1 px-2 py-1 border border-gray-300 rounded text-xs"
                      />
                      <button
                        onClick={handleSendUSBCommand}
                        disabled={!usbCommand.trim() || isConnecting}
                        className="px-3 py-1 bg-gray-700 text-white rounded-md hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-xs"
                      >
                        Изпрати
                      </button>
                    </div>
                    {commandStatus && (
                      <p className="mt-2 text-xs text-gray-700">{commandStatus}</p>
                    )}
                  </div>
                  
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={loadUSBDirectDevices}
                      className="px-3 py-1 bg-blue-100 text-blue-700 rounded text-xs hover:bg-blue-200 transition-colors"
                    >
                      Обнови USB устройства
                    </button>
                    <button
                      onClick={async () => {
                        if (window.electronAPI) {
                          const logPath = await window.electronAPI.getLogPath();
                          alert(`Логовете са в:\n${logPath}\n\nМожете да ги отворите в TextEdit или друг текстов редактор.`);
                        }
                      }}
                      className="px-3 py-1 bg-gray-100 text-gray-700 rounded text-xs hover:bg-gray-200 transition-colors"
                    >
                      Покажи пътя на логовете
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {connectionType === 'hid' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              HID Устройство
            </label>
            <div className="p-3 bg-gray-50 rounded border border-gray-200">
              {hidDevices.find((d) => d.vendorId === 0xae68 && d.productId === 0x8001) ? (
                <div>
                  <p className="font-medium text-green-700">✓ NC001 намерен като HID устройство</p>
                  <p className="text-xs text-gray-600 mt-1">
                    GHI - 0xae68:0x8001
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-red-700 font-medium mb-2">✗ NC001 не е намерен като HID устройство</p>
                  <p className="text-xs text-gray-600 mb-2">
                    Намерени {hidDevices.length} HID устройства. Проверете конзолата за детайли.
                  </p>
                  <div className="mt-3 p-2 bg-yellow-50 border border-yellow-200 rounded text-xs">
                    <p className="font-medium text-yellow-800 mb-1">⚠️ Възможни причини:</p>
                    <ul className="list-disc list-inside text-yellow-700 space-y-1">
                      <li>Устройството може да не е HID устройство</li>
                      <li>macOS изисква разрешение за Input Monitoring</li>
                      <li>Проверете: System Preferences → Security & Privacy → Privacy → Input Monitoring</li>
                      <li>Разрешете достъп за Terminal/Electron</li>
                    </ul>
                  </div>
                  <button
                    onClick={loadHIDDevices}
                    className="mt-2 px-3 py-1 bg-blue-100 text-blue-700 rounded text-xs hover:bg-blue-200 transition-colors"
                  >
                    Обнови HID устройства
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {connectionType === 'serial' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Baud Rate
            </label>
            <select
              value={baudRate}
              onChange={(e) => setBaudRate(parseInt(e.target.value))}
              disabled={isConnected || isConnecting}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            >
              <option value="9600">9600</option>
              <option value="115200">115200</option>
              <option value="57600">57600</option>
              <option value="38400">38400</option>
              <option value="19200">19200</option>
            </select>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="showAll"
              checked={showAllDevices}
              onChange={(e) => {
                setShowAllDevices(e.target.checked);
                loadDevices();
              }}
              disabled={isConnected || isConnecting}
              className="rounded"
            />
            <label htmlFor="showAll" className="text-sm text-gray-700">
              Покажи всички устройства (включително Bluetooth)
            </label>
          </div>
          <div className="flex gap-3">
            {!isConnected ? (
              <>
                <button
                  onClick={handleConnect}
                  disabled={
                    isConnecting ||
                    (connectionType === 'serial' && !selectedDevice) ||
                    (connectionType === 'usb-direct' && !usbDirectDevices.find((d) => d.vendorId === 0xae68 && d.productId === 0x8001)) ||
                    (connectionType === 'hid' && !hidDevices.find((d) => d.vendorId === 0xae68 && d.productId === 0x8001))
                  }
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {isConnecting ? 'Свързване...' : 'Свържи'}
                </button>
                <button
                  onClick={loadDevices}
                  disabled={isConnecting}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 disabled:opacity-50 transition-colors"
                >
                  Обнови списъка
                </button>
              </>
            ) : (
              <button
                onClick={handleDisconnect}
                className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
              >
                Изключи
              </button>
            )}
          </div>
        </div>
      </div>

      {isConnected && (
        <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded text-sm text-green-700">
          ✓ Готово за сканиране. Сканирайте карта с NFC reader-а.
        </div>
      )}

      {/* USB Devices Info */}
      {usbDevices.length > 0 && (
        <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded text-xs">
          <div className="flex items-center justify-between mb-2">
            <p className="font-medium text-yellow-800">
              🔍 Намерени USB устройства: {usbDevices.length}
            </p>
            <button
              onClick={() => setShowUSBDevices(!showUSBDevices)}
              className="text-yellow-700 hover:text-yellow-900 text-xs underline"
            >
              {showUSBDevices ? 'Скрий' : 'Покажи'}
            </button>
          </div>
          {showUSBDevices && (
            <div className="space-y-2 mt-2">
              {usbDevices.map((device, index) => (
                <div key={index} className="p-2 bg-white rounded border border-yellow-200">
                  <p className="font-mono font-medium">{device.name || 'Unknown Device'}</p>
                  <p className="text-gray-600">
                    {device.manufacturer || 'Unknown'} - {device.vendorId}:{device.productId}
                  </p>
                  {device.serialNumber && (
                    <p className="text-gray-500 text-xs">Serial: {device.serialNumber}</p>
                  )}
                  <p className={`text-xs mt-1 ${device.isSerialPort ? 'text-green-600' : 'text-red-600'}`}>
                    {device.isSerialPort
                      ? `✓ Има serial port: ${device.serialPortPath || 'N/A'}`
                      : '✗ Няма serial port - устройството не е монтирано като serial port'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Debug info */}
      <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded text-xs text-blue-800">
        <p className="font-medium mb-2">💡 Диагностика:</p>
        <p className="mb-1">
          • Устройството NC001 (GHI, 0xae68:0x8001) е открито като USB устройство
        </p>
        <p className="mb-1">
          • Устройството не се появява като serial port - може да не е монтирано като serial port
        </p>
        <p className="mb-1">
          • Проверете дали устройството изисква драйвер или специфична конфигурация
        </p>
        <p className="mt-2 text-blue-700 font-medium">
          Решение: Устройството трябва да бъде монтирано като serial port (/dev/cu.* или /dev/tty.*)
        </p>
      </div>

      {devices.length > 0 && (
        <div className="mt-4 p-3 bg-gray-50 border border-gray-200 rounded text-xs text-gray-600">
          <p className="font-medium mb-1">Намерени устройства:</p>
          {devices.map((device) => (
            <div key={device.path} className="mt-1 font-mono">
              {device.path} - {device.manufacturer || 'Unknown'}
              {device.vendorId && device.productId && (
                <span className="ml-2">
                  [0x{device.vendorId}:0x{device.productId}]
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
