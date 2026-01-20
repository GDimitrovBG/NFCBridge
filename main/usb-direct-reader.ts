import { ipcMain, BrowserWindow } from 'electron';
import { logger } from './logger';

// Optional import
let usb: any = null;

try {
  usb = require('usb');
} catch (error) {
  console.warn('usb library not available:', error);
}

let mainWindow: BrowserWindow | null = null;
let usbDevice: any = null;
let usbInterface: any = null;
let usbEndpoint: any = null;
let usbOutEndpoint: any = null;

export function setMainWindowForUSB(window: BrowserWindow | null) {
  mainWindow = window;
}

// List USB devices using usb library
export function listUSBDevicesDirect(): Array<{
  vendorId: number;
  productId: number;
  manufacturer?: string;
  product?: string;
  serialNumber?: string;
  busNumber?: number;
  deviceAddress?: number;
}> {
  if (!usb) {
    console.warn('usb library is not available. Install it with: npm install usb');
    return [];
  }

  try {
    const devices = usb.getDeviceList();
    logger.info(`=== Direct USB Devices (${devices.length} total) ===`);
    
    const result = devices.map((device: any) => {
      const vendorId = device.deviceDescriptor.idVendor;
      const productId = device.deviceDescriptor.idProduct;
      
      let manufacturer = '';
      let product = '';
      let serialNumber = '';
      
      try {
        // Try to get strings (requires device to be open)
        device.open();
        manufacturer = device.getStringDescriptor(device.deviceDescriptor.iManufacturer) || '';
        product = device.getStringDescriptor(device.deviceDescriptor.iProduct) || '';
        serialNumber = device.getStringDescriptor(device.deviceDescriptor.iSerialNumber) || '';
        device.close();
      } catch (e) {
        // Ignore errors when reading strings
        try {
          device.close();
        } catch {}
      }
      
      logger.debug(`Device: ${product || 'Unknown'} (${manufacturer || 'Unknown'})`);
      logger.debug(`  Vendor ID: 0x${vendorId.toString(16).padStart(4, '0')}`);
      logger.debug(`  Product ID: 0x${productId.toString(16).padStart(4, '0')}`);
      logger.debug(`  Serial: ${serialNumber || 'N/A'}`);
      
      return {
        vendorId,
        productId,
        manufacturer,
        product,
        serialNumber,
        busNumber: device.busNumber,
        deviceAddress: device.deviceAddress,
      };
    });
    
    // Check for NC001
    const nc001 = result.find((d: any) => d.vendorId === 0xae68 && d.productId === 0x8001);
    if (nc001) {
      logger.info('✓ NC001 found via direct USB access!', nc001);
    } else {
      logger.warn('✗ NC001 (0xae68:0x8001) NOT found via direct USB access');
    }
    
    return result;
  } catch (error: any) {
    console.error('Error listing USB devices:', error);
    return [];
  }
}

// Connect to USB device directly
export function connectToUSBDeviceDirect(vendorId: number, productId: number): boolean {
  logger.info(`=== CONNECTING TO USB DEVICE ===`);
  logger.info(`Vendor ID: 0x${vendorId.toString(16)}, Product ID: 0x${productId.toString(16)}`);
  
  if (!usb) {
    const errorMsg = 'usb library is not available. Install it with: npm install usb';
    logger.error(errorMsg);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('usb-error', errorMsg);
    }
    return false;
  }

  try {
    // Close existing connection
    if (usbDevice) {
      logger.info('Closing existing USB connection...');
      disconnectUSBDeviceDirect();
    }

    // Find device
    logger.info(`Searching for USB device: 0x${vendorId.toString(16)}:0x${productId.toString(16)}`);
    usbDevice = usb.findByIds(vendorId, productId);
    
    if (!usbDevice) {
      logger.error(`✗ USB device NOT FOUND: 0x${vendorId.toString(16)}:0x${productId.toString(16)}`);
      logger.error('This may indicate:');
      logger.error('1. Device is not connected');
      logger.error('2. Device was disconnected');
      logger.error('3. macOS permissions issue (check System Preferences > Security & Privacy)');
      return false;
    }

    logger.info(`✓ Found USB device: 0x${vendorId.toString(16)}:0x${productId.toString(16)}`);
    logger.info(`Device bus: ${usbDevice.busNumber}, address: ${usbDevice.deviceAddress}`);
    
    // Open device
    logger.info('Opening USB device...');
    try {
      usbDevice.open();
      logger.info('✓ USB device opened successfully');
    } catch (openError: any) {
      logger.error(`✗ Failed to open USB device: ${openError.message}`);
      logger.error('This may indicate a permissions issue. Check System Preferences > Security & Privacy');
      return false;
    }
    
    // Try all interfaces to find one with data endpoint
    logger.info(`Device has ${usbDevice.interfaces.length} interface(s)`);
    let foundEndpoint = false;
    
    for (let i = 0; i < usbDevice.interfaces.length; i++) {
      const iface = usbDevice.interfaces[i];
      
      try {
        logger.info(`=== Trying interface ${i} ===`);
        logger.info(`Interface ${i} has ${iface.endpoints.length} endpoint(s)`);
        
        // Log all endpoints first
        iface.endpoints.forEach((ep: any, idx: number) => {
          logger.info(`  Endpoint ${idx}: address=${ep.address}, direction=${ep.direction}, type=${ep.transferType}, maxPacketSize=${ep.maxPacketSize}`);
        });
        
        // Claim interface
        try {
          if (iface.isKernelDriverActive()) {
            logger.info(`Detaching kernel driver from interface ${i}...`);
            iface.detachKernelDriver();
            logger.info('Kernel driver detached');
          }
        } catch (detachError: any) {
          logger.warn(`Could not detach kernel driver (may be normal): ${detachError.message}`);
        }
        
        logger.info(`Claiming interface ${i}...`);
        try {
          iface.claim();
          usbInterface = iface;
          logger.info(`✓ Interface ${i} claimed successfully`);
        } catch (claimError: any) {
          logger.error(`✗ Failed to claim interface ${i}: ${claimError.message}`);
          if (claimError.message && claimError.message.includes('LIBUSB_ERROR_ACCESS')) {
            logger.error('⚠️ PERMISSIONS ERROR: macOS requires USB access permissions!');
            logger.error('Solution:');
            logger.error('1. The app needs to be code-signed with USB entitlements');
            logger.error('2. Or run with sudo (not recommended for production)');
            logger.error('3. Check System Preferences > Security & Privacy > Privacy > Full Disk Access');
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('usb-error', 
                'LIBUSB_ERROR_ACCESS: Нямате права за достъп до USB устройството. ' +
                'Приложението трябва да бъде code-signed с USB entitlements или да се използва друг метод за достъп.'
              );
            }
          } else {
            logger.error('This may indicate the interface is already in use or permissions issue');
          }
          continue;
        }
        
        // Find bulk or interrupt endpoint (IN direction)
        const endpoint = iface.endpoints.find((ep: any) => {
          const isIn = ep.direction === 'in';
          const isBulk = ep.transferType === usb.LIBUSB_TRANSFER_TYPE_BULK;
          const isInterrupt = ep.transferType === usb.LIBUSB_TRANSFER_TYPE_INTERRUPT;
          logger.debug(`Checking endpoint ${ep.address}: isIn=${isIn}, isBulk=${isBulk}, isInterrupt=${isInterrupt}`);
          return isIn && (isBulk || isInterrupt);
        });
        
        // Find OUT endpoint (same interface)
        const outEndpoint = iface.endpoints.find((ep: any) => {
          const isOut = ep.direction === 'out';
          const isBulk = ep.transferType === usb.LIBUSB_TRANSFER_TYPE_BULK;
          const isInterrupt = ep.transferType === usb.LIBUSB_TRANSFER_TYPE_INTERRUPT;
          return isOut && (isBulk || isInterrupt);
        });
        
        if (endpoint) {
          usbEndpoint = endpoint;
          usbOutEndpoint = outEndpoint || null;
          logger.info(`✓✓✓ FOUND SUITABLE ENDPOINT ✓✓✓`);
          logger.info(`Interface: ${i}`);
          logger.info(`Endpoint address: ${endpoint.address}`);
          logger.info(`Endpoint type: ${endpoint.transferType}`);
          logger.info(`Endpoint maxPacketSize: ${endpoint.maxPacketSize}`);
          if (usbOutEndpoint) {
            logger.info(`OUT endpoint address: ${usbOutEndpoint.address}`);
            logger.info(`OUT endpoint type: ${usbOutEndpoint.transferType}`);
          } else {
            logger.warn('No OUT endpoint found on this interface (send command may fail)');
          }
          foundEndpoint = true;
          break;
        } else {
          logger.warn(`No suitable IN endpoint found in interface ${i}, releasing...`);
          // Release this interface if no endpoint found
          try {
            iface.release();
          } catch (releaseError: any) {
            logger.warn(`Error releasing interface ${i}: ${releaseError.message}`);
          }
        }
      } catch (error: any) {
        logger.error(`Error with interface ${i}:`, error.message, error);
        try {
          iface.release();
        } catch {}
      }
    }
    
    if (!foundEndpoint) {
      logger.error('No suitable endpoint found in any interface');
      usbDevice.close();
      return false;
    }
    
    logger.info('=== Starting continuous reading from USB endpoint ===');
    logger.info(`Endpoint details: address=${usbEndpoint.address}, maxPacketSize=${usbEndpoint.maxPacketSize}, transferType=${usbEndpoint.transferType}`);
    
    // Log that we're ready to read
    logger.info('Device is connected and ready. Waiting for NFC card scan...');
    logger.info('If no data is received, the device may need an initialization command or may use a different protocol.');
    
    // Start reading
    startReadingFromUSB();
    
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('usb-connected', `USB Direct: ${vendorId}:${productId}`);
    }
    
    logger.info('USB device connected and ready for reading');
    return true;
  } catch (error: any) {
    logger.error('Error connecting to USB device:', error.message, error);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('usb-error', error.message || 'Failed to connect to USB device');
    }
    return false;
  }
}

let readAttemptCount = 0;
let isPolling = false;

function handleUSBData(data: Buffer) {
  if (!data || data.length === 0) {
    logger.debug('Received empty or null data');
    return;
  }

  logger.info(`[READ] ✓ Raw USB data received: ${data.toString('hex')} (${data.length} bytes)`);
  logger.info(`[READ] Data as string: "${data.toString('ascii').replace(/[\x00-\x1F\x7F]/g, '.')}"`);

  // Parse data - try multiple methods
  let uid = '';

  // Method 1: Direct ASCII (most common for NFC readers)
  try {
    const asciiStr = data.toString('ascii');
    if (asciiStr && asciiStr.trim().length > 0) {
      uid = asciiStr.trim();
      uid = uid.replace(/\0/g, '').replace(/[\x00-\x1F\x7F]/g, '');
      logger.debug('Parsed as ASCII:', uid);
    }
  } catch (e) {
    // Ignore
  }

  // Method 2: If ASCII didn't work, try hex
  if (!uid || uid.length < 4) {
    const hexStr = data.toString('hex').toUpperCase();
    // Remove leading zeros and common patterns
    uid = hexStr.replace(/^0+/, '');
    logger.debug('Parsed as HEX:', uid);
  }

  // Method 3: Try to find UID pattern in the data
  // Many NFC readers send UID as 4-7 bytes at specific positions
  if (!uid || uid.length < 4) {
    // Try to extract UID from bytes (common formats)
    // Format 1: UID at start (4-7 bytes)
    const uidBytes = Array.from(data.slice(0, 7))
      .filter((b) => b !== 0)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
    if (uidBytes && uidBytes.length >= 8) {
      uid = uidBytes;
      logger.debug('Extracted UID from bytes:', uid);
    }
  }

  // Clean up
  if (uid) {
    uid = uid.replace(/^UID[:=]\s*/i, '');
    uid = uid.replace(/^Card[:=]\s*/i, '');
    uid = uid.replace(/\s+/g, '');
    uid = uid.replace(/[^0-9A-Fa-f]/g, '');

    if (uid && uid.length >= 4 && uid.length <= 32) {
      uid = uid.toUpperCase();
      logger.info(`✓ NFC Scan detected via USB Direct: ${uid}`);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('nfc-scan', uid);
      }
    } else {
      logger.debug('Invalid UID format:', uid);
    }
  } else {
    logger.debug('No UID extracted from data');
  }
}

function startReadingFromUSB() {
  if (!usbEndpoint || !usbDevice) {
    logger.warn('Cannot start reading: endpoint or device is null');
    return;
  }
  
  readAttemptCount++;
  
  // Use appropriate buffer size based on endpoint
  const bufferSize = usbEndpoint.maxPacketSize || 64;
  const buffer = Buffer.alloc(bufferSize);
  
  // Log first attempt and then every 100th attempt to avoid spam
  if (readAttemptCount === 1 || readAttemptCount % 100 === 0) {
    logger.info(`[READ] Starting USB transfer #${readAttemptCount}, buffer size: ${bufferSize}, endpoint: ${usbEndpoint.address}, transferType: ${usbEndpoint.transferType}`);
  }
  
  // Prefer polling for interrupt endpoints (more reliable on some devices)
  if (
    usbEndpoint.transferType === usb.LIBUSB_TRANSFER_TYPE_INTERRUPT &&
    typeof (usbEndpoint as any).startPoll === 'function'
  ) {
    if (!isPolling) {
      logger.info('[READ] Starting interrupt polling...');
      isPolling = true;
      usbEndpoint.on('data', handleUSBData);
      usbEndpoint.on('error', (error: any) => {
        logger.warn('[READ] Polling error:', error?.message || error);
        try {
          if (typeof (usbEndpoint as any).stopPoll === 'function') {
            (usbEndpoint as any).stopPoll();
          }
        } catch {}
        isPolling = false;
        setTimeout(() => startReadingFromUSB(), 500);
      });

      try {
        (usbEndpoint as any).startPoll(1, bufferSize);
      } catch (error: any) {
        logger.error('[READ] Failed to start polling:', error?.message || error);
        isPolling = false;
      }
    }
    return;
  }

  try {
    // Use timeout of 1000ms for interrupt transfers, longer for bulk
    const timeout = usbEndpoint.transferType === usb.LIBUSB_TRANSFER_TYPE_INTERRUPT ? 1000 : 5000;
    
    // Note: usb library transfer API - transfer with timeout
    usbEndpoint.transfer(buffer, timeout, (error: any, data: Buffer) => {
    if (error) {
      // Log all errors for debugging
      logger.warn(`[READ] USB transfer error: ${error.message || error}`, error);
      
      // Continue reading on timeout errors (expected)
      if (error.message && (error.message.includes('timeout') || error.message.includes('TIMEOUT'))) {
        logger.debug('[READ] Timeout (expected), retrying...');
        // Small delay before retry
        setTimeout(() => {
          startReadingFromUSB();
        }, 100);
      } else {
        // For other errors, log and retry after delay
        logger.error('[READ] Non-timeout error, will retry after delay');
        setTimeout(() => {
          startReadingFromUSB();
        }, 1000);
      }
      return;
    }

    handleUSBData(data);
    
    // Continue reading
    startReadingFromUSB();
  });
  } catch (error: any) {
    logger.error('[READ] Error starting USB transfer:', error.message, error);
    // Retry after a short delay
    setTimeout(() => {
      logger.info('[READ] Retrying after error...');
      startReadingFromUSB();
    }, 1000);
  }
}

export function disconnectUSBDeviceDirect(): void {
  logger.info('Disconnecting USB device...');
  
  if (usbEndpoint && isPolling && typeof (usbEndpoint as any).stopPoll === 'function') {
    try {
      (usbEndpoint as any).stopPoll();
    } catch {}
    try {
      usbEndpoint.removeAllListeners('data');
      usbEndpoint.removeAllListeners('error');
    } catch {}
    isPolling = false;
  }

  if (usbInterface) {
    try {
      usbInterface.release();
      logger.info('USB interface released');
    } catch (error: any) {
      logger.error('Error releasing interface:', error.message);
    }
    usbInterface = null;
  }
  
  if (usbDevice) {
    try {
      usbDevice.close();
      logger.info('Disconnected from USB device');
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('usb-disconnected');
      }
    } catch (error: any) {
      logger.error('Error closing USB device:', error.message);
    }
    usbDevice = null;
  }
  usbEndpoint = null;
  usbOutEndpoint = null;
}

function parseHexString(hex: string): Buffer | null {
  const cleaned = hex
    .replace(/0x/gi, '')
    .replace(/[^0-9a-fA-F]/g, '')
    .trim();

  if (!cleaned || cleaned.length % 2 !== 0) {
    return null;
  }

  const bytes = [];
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes.push(parseInt(cleaned.substring(i, i + 2), 16));
  }
  return Buffer.from(bytes);
}

export function sendUSBDirectCommand(hexCommand: string): { ok: boolean; error?: string } {
  if (!usbDevice || !usbOutEndpoint) {
    return { ok: false, error: 'USB устройство не е свързано или няма OUT endpoint.' };
  }

  const buffer = parseHexString(hexCommand);
  if (!buffer) {
    return { ok: false, error: 'Невалиден HEX формат. Пример: FF 00 A0 01' };
  }

  try {
    usbOutEndpoint.transfer(buffer, (error: any) => {
      if (error) {
        logger.error('USB OUT transfer error:', error.message || error);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('usb-error', error.message || 'USB OUT transfer error');
        }
      } else {
        logger.info(`USB OUT transfer sent: ${buffer.toString('hex')}`);
      }
    });
    return { ok: true };
  } catch (error: any) {
    logger.error('Failed to send USB command:', error.message || error);
    return { ok: false, error: error.message || 'Failed to send USB command' };
  }
}

export function getUSBDirectStatus(): { connected: boolean; device?: string } {
  if (!usbDevice) {
    return { connected: false };
  }
  
  const vendorId = usbDevice.deviceDescriptor.idVendor;
  const productId = usbDevice.deviceDescriptor.idProduct;
  
  // Try to get device name
  let deviceName = 'Unknown';
  try {
    if (!usbDevice.interfaces || usbDevice.interfaces.length === 0) {
      // Device might be closed, try to open it
      usbDevice.open();
    }
    const manufacturer = usbDevice.getStringDescriptor(usbDevice.deviceDescriptor.iManufacturer) || '';
    const product = usbDevice.getStringDescriptor(usbDevice.deviceDescriptor.iProduct) || '';
    if (product) {
      deviceName = product;
    } else if (manufacturer) {
      deviceName = manufacturer;
    }
  } catch (e) {
    // Ignore errors when reading strings - device might be in use
  }
  
  return {
    connected: true,
    device: `${deviceName} (0x${vendorId.toString(16).padStart(4, '0')}:0x${productId.toString(16).padStart(4, '0')})`,
  };
}

// Setup IPC handlers
export function setupUSBDirectHandlers() {
  ipcMain.handle('usb-direct:list', () => {
    logger.info('Listing USB Direct devices...');
    return listUSBDevicesDirect();
  });

  ipcMain.handle('usb-direct:connect', (_, vendorId: number, productId: number) => {
    logger.info(`Connecting to USB device: 0x${vendorId.toString(16)}:0x${productId.toString(16)}`);
    return connectToUSBDeviceDirect(vendorId, productId);
  });

  ipcMain.handle('usb-direct:disconnect', () => {
    logger.info('Disconnecting USB device...');
    disconnectUSBDeviceDirect();
    return true;
  });

  ipcMain.handle('usb-direct:status', () => {
    return getUSBDirectStatus();
  });

  ipcMain.handle('usb-direct:send', (_, hexCommand: string) => {
    return sendUSBDirectCommand(hexCommand);
  });

  ipcMain.handle('usb-direct:getLogPath', () => {
    return logger.getLogPath();
  });
}
