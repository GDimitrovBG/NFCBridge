import { ipcMain, BrowserWindow } from 'electron';

// Optional imports - handle gracefully if not available
let HID: any = null;
let usb: any = null;

try {
  HID = require('node-hid');
} catch (error) {
  console.warn('node-hid not available:', error);
}

try {
  usb = require('usb');
} catch (error) {
  console.warn('usb not available:', error);
}

let mainWindow: BrowserWindow | null = null;
let hidDevice: any = null;
let usbDevice: any = null;

export function setMainWindowForHID(window: BrowserWindow | null) {
  mainWindow = window;
}

// List all HID devices
export function listHIDDevices(): Array<{
  vendorId: number;
  productId: number;
  manufacturer?: string;
  product?: string;
  serialNumber?: string;
  path: string;
}> {
  if (!HID) {
    console.warn('node-hid is not available. Install it with: npm install node-hid');
    return [];
  }
  
  try {
    const devices = HID.devices();
    console.log(`\n=== HID Devices (${devices.length} total) ===`);
    devices.forEach((device: any, index: number) => {
      console.log(`${index + 1}. ${device.product || 'Unknown'} (${device.manufacturer || 'Unknown'})`);
      console.log(`   Vendor ID: 0x${device.vendorId?.toString(16).padStart(4, '0') || 'N/A'}`);
      console.log(`   Product ID: 0x${device.productId?.toString(16).padStart(4, '0') || 'N/A'}`);
      console.log(`   Path: ${device.path || 'N/A'}`);
      console.log('');
    });
    
    // Check for NC001 specifically
    const nc001 = devices.find((d: any) => d.vendorId === 0xae68 && d.productId === 0x8001);
    if (nc001) {
      console.log('✓ NC001 found in HID devices!');
    } else {
      console.log('✗ NC001 (0xae68:0x8001) NOT found in HID devices');
      console.log('This might mean:');
      console.log('1. Device is not a HID device');
      console.log('2. macOS permissions are required (System Preferences > Security & Privacy > Input Monitoring)');
      console.log('3. Device needs to be opened differently');
    }
    
    return devices.map((device: any) => ({
      vendorId: device.vendorId,
      productId: device.productId,
      manufacturer: device.manufacturer,
      product: device.product,
      serialNumber: device.serialNumber,
      path: device.path || '',
    }));
  } catch (error: any) {
    console.error('Error listing HID devices:', error);
    if (error.message && error.message.includes('permission')) {
      console.error('PERMISSION ERROR: macOS requires Input Monitoring permission');
      console.error('Go to: System Preferences > Security & Privacy > Privacy > Input Monitoring');
      console.error('Enable access for Terminal/Electron');
    }
    return [];
  }
}

// Connect to HID device by vendor and product ID
export function connectToHIDDevice(vendorId: number, productId: number): boolean {
  if (!HID) {
    const errorMsg = 'node-hid is not available. Install it with: npm install node-hid';
    console.error(errorMsg);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('usb-error', errorMsg);
    }
    return false;
  }
  
  try {
    // Close existing connection
    if (hidDevice) {
      disconnectHIDDevice();
    }

    // Find device
    const devices = HID.devices();
    const device = devices.find(
      (d: any) => d.vendorId === vendorId && d.productId === productId && d.path
    );

    if (!device || !device.path) {
      console.error(`HID device not found: ${vendorId}:${productId}`);
      return false;
    }

    // Open device
    hidDevice = new HID.HID(device.path);
    console.log(`Connected to HID device: ${device.manufacturer} ${device.product} (${device.path})`);

    // Set up data handler
    hidDevice.on('data', (data: Buffer) => {
      // Parse HID data - format depends on device
      // Many NFC readers send data as ASCII or hex
      let uid = '';
      
      // Try different parsing methods
      // Method 1: Direct ASCII
      try {
        uid = data.toString('ascii').trim();
        // Remove null bytes and control characters
        uid = uid.replace(/\0/g, '').replace(/[\x00-\x1F\x7F]/g, '');
      } catch (e) {
        // Method 2: Hex string
        uid = data.toString('hex').toUpperCase();
      }

      // Clean up UID
      uid = uid.replace(/^UID[:=]\s*/i, '');
      uid = uid.replace(/^Card[:=]\s*/i, '');
      uid = uid.replace(/\s+/g, '');
      uid = uid.replace(/[^0-9A-Fa-f]/g, '');

      // Validate UID
      if (uid && uid.length >= 4 && uid.length <= 32) {
        uid = uid.toUpperCase();
        console.log('NFC Scan detected via HID:', uid, '(raw:', data.toString('hex') + ')');
        
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('nfc-scan', uid);
        }
      } else {
        console.log('Ignored invalid HID data:', data.toString('hex'));
      }
    });

    hidDevice.on('error', (error: Error) => {
      console.error('HID device error:', error);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('usb-error', error.message);
      }
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('usb-connected', `HID: ${vendorId}:${productId}`);
    }

    return true;
  } catch (error: any) {
    console.error('Error connecting to HID device:', error);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('usb-error', error.message || 'Failed to connect to HID device');
    }
    return false;
  }
}

// Disconnect HID device
export function disconnectHIDDevice(): void {
  if (hidDevice) {
    try {
      if (hidDevice.close) {
        hidDevice.close();
      }
      console.log('Disconnected from HID device');
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('usb-disconnected');
      }
    } catch (error) {
      console.error('Error disconnecting HID device:', error);
    }
    hidDevice = null;
  }
}

// Get HID connection status
export function getHIDStatus(): { connected: boolean; device?: string } {
  return {
    connected: hidDevice !== null,
    device: hidDevice ? 'HID device' : undefined,
  };
}

// Setup HID IPC handlers
export function setupHIDHandlers() {
  ipcMain.handle('hid:list', () => {
    return listHIDDevices();
  });

  ipcMain.handle('hid:connect', (_, vendorId: number, productId: number) => {
    return connectToHIDDevice(vendorId, productId);
  });

  ipcMain.handle('hid:disconnect', () => {
    disconnectHIDDevice();
    return true;
  });

  ipcMain.handle('hid:status', () => {
    return getHIDStatus();
  });
}
