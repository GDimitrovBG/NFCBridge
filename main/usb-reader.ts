import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';
import { ipcMain, BrowserWindow } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { detectUSBDevicesViaIOReg, DetectedUSBDevice } from './usb-detector';

export interface USBDevice {
  path: string;
  manufacturer?: string;
  vendorId?: string;
  productId?: string;
  serialNumber?: string;
}

let currentPort: SerialPort | null = null;
let parser: ReadlineParser | null = null;
let mainWindow: BrowserWindow | null = null;

export function setMainWindow(window: BrowserWindow | null) {
  mainWindow = window;
}

// List available serial ports (USB only, filter out Bluetooth)
export async function listSerialPorts(): Promise<USBDevice[]> {
  try {
    const ports = await SerialPort.list();
    
    // Log all ports for debugging
    console.log(`\n=== All Serial Ports (${ports.length} total) ===`);
    ports.forEach((port, index) => {
      console.log(`${index + 1}. Path: ${port.path}`);
      console.log(`   Manufacturer: ${port.manufacturer || 'N/A'}`);
      console.log(`   Vendor ID: ${port.vendorId || 'N/A'}`);
      console.log(`   Product ID: ${port.productId || 'N/A'}`);
      console.log(`   Serial Number: ${port.serialNumber || 'N/A'}`);
      console.log(`   Location ID: ${(port as any).locationId || 'N/A'}`);
      console.log('');
    });
    
    // Filter to show only USB devices
    // USB devices typically have vendorId/productId, Bluetooth devices usually don't
    // Also filter out common Bluetooth device patterns
    const usbPorts = ports
      .filter((port) => {
        // Must have vendorId and productId (typical for USB devices)
        if (port.vendorId && port.productId) {
          return true;
        }
        
        // If no vendorId/productId, check if it's a known USB pattern
        // Bluetooth devices on macOS often have specific patterns
        const path = port.path.toLowerCase();
        const manufacturer = (port.manufacturer || '').toLowerCase();
        
        // Exclude common Bluetooth patterns
        if (
          manufacturer.includes('bluetooth') ||
          manufacturer.includes('bluez') ||
          path.includes('bluetooth') ||
          path.includes('bluez')
        ) {
          return false;
        }
        
        // Include if it's a USB serial adapter (common patterns)
        if (
          manufacturer.includes('ftdi') ||
          manufacturer.includes('prolific') ||
          manufacturer.includes('ch340') ||
          manufacturer.includes('cp210') ||
          manufacturer.includes('silicon labs') ||
          manufacturer.includes('ghi') || // GHI manufacturer (NC001 device)
          manufacturer.includes('usb') ||
          path.includes('usb')
        ) {
          return true;
        }
        
        // If manufacturer exists and doesn't look like Bluetooth, include it
        // (some USB devices might not have vendorId/productId in the list)
        // Also include if path suggests it's a USB device (cu.usbserial, tty.usbserial, etc.)
        if (port.manufacturer && !manufacturer.includes('bluetooth')) {
          return true;
        }
        
        // Include common USB serial port patterns
        if (
          path.includes('usbserial') ||
          path.includes('usbmodem') ||
          path.includes('usb') ||
          (path.startsWith('/dev/cu.') && !path.includes('bluetooth'))
        ) {
          return true;
        }
        
        return false;
      })
      .map((port) => ({
        path: port.path,
        manufacturer: port.manufacturer,
        vendorId: port.vendorId,
        productId: port.productId,
        serialNumber: port.serialNumber,
      }));
    
    console.log(`\n=== Filtered USB Ports (${usbPorts.length} out of ${ports.length}) ===`);
    usbPorts.forEach((port, index) => {
      console.log(`${index + 1}. ${port.path} - ${port.manufacturer || 'Unknown'} [${port.vendorId || 'N/A'}:${port.productId || 'N/A'}]`);
    });
    console.log('');
    
    return usbPorts;
  } catch (error) {
    console.error('Error listing serial ports:', error);
    return [];
  }
}

// Connect to a serial port
export async function connectToPort(portPath: string, baudRate: number = 9600): Promise<boolean> {
  try {
    // Close existing connection
    if (currentPort && currentPort.isOpen) {
      await disconnectPort();
    }

    // Open new connection
    currentPort = new SerialPort({
      path: portPath,
      baudRate: baudRate,
      autoOpen: false,
    });

    // Create parser for reading lines
    parser = currentPort.pipe(new ReadlineParser({ delimiter: '\r\n' }));

    // Handle data
    parser.on('data', (data: string) => {
      let uid = data.trim();
      
      // Remove common prefixes/suffixes
      uid = uid.replace(/^UID[:=]\s*/i, ''); // Remove "UID:" or "UID="
      uid = uid.replace(/^Card[:=]\s*/i, ''); // Remove "Card:" or "Card="
      uid = uid.replace(/\s+/g, ''); // Remove all whitespace
      uid = uid.replace(/[^0-9A-Fa-f]/g, ''); // Keep only hex characters
      
      // Validate UID (should be at least 4 hex chars, typically 8-14)
      if (uid && uid.length >= 4 && uid.length <= 32) {
        // Convert to uppercase for consistency
        uid = uid.toUpperCase();
        console.log('NFC Scan detected:', uid, '(raw:', data.trim() + ')');
        // Send to renderer process
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('nfc-scan', uid);
        }
      } else {
        console.log('Ignored invalid scan data:', data.trim());
      }
    });

    // Handle errors
    currentPort.on('error', (error) => {
      console.error('Serial port error:', error);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('usb-error', error.message);
      }
    });

    // Open port
    return new Promise((resolve, reject) => {
      currentPort!.open((error) => {
        if (error) {
          console.error('Error opening port:', error);
          reject(error);
        } else {
          console.log(`Connected to ${portPath} at ${baudRate} baud`);
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('usb-connected', portPath);
          }
          resolve(true);
        }
      });
    });
  } catch (error) {
    console.error('Error connecting to port:', error);
    return false;
  }
}

// Disconnect from serial port
export async function disconnectPort(): Promise<void> {
  return new Promise((resolve) => {
    if (parser) {
      parser.destroy();
      parser = null;
    }
    if (currentPort) {
      if (currentPort.isOpen) {
        currentPort.close((error) => {
          if (error) {
            console.error('Error closing port:', error);
          } else {
            console.log('Disconnected from serial port');
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('usb-disconnected');
            }
          }
          currentPort = null;
          resolve();
        });
      } else {
        currentPort = null;
        resolve();
      }
    } else {
      resolve();
    }
  });
}

// Get current connection status
export function getConnectionStatus(): { connected: boolean; port?: string } {
  return {
    connected: currentPort !== null && currentPort.isOpen,
    port: currentPort?.path,
  };
}

// List all serial ports (including Bluetooth, for debugging)
export async function listAllSerialPorts(): Promise<USBDevice[]> {
  try {
    const ports = await SerialPort.list();
    return ports.map((port) => ({
      path: port.path,
      manufacturer: port.manufacturer,
      vendorId: port.vendorId,
      productId: port.productId,
      serialNumber: port.serialNumber,
    }));
  } catch (error) {
    console.error('Error listing all serial ports:', error);
    return [];
  }
}

// List all USB devices (not just serial ports)
export async function listAllUSBDevices(): Promise<DetectedUSBDevice[]> {
  try {
    const devices = await detectUSBDevicesViaIOReg();
    console.log(`\n=== All USB Devices (${devices.length} total) ===`);
    devices.forEach((device, index) => {
      console.log(`${index + 1}. ${device.name || 'Unknown'}`);
      console.log(`   Manufacturer: ${device.manufacturer || 'N/A'}`);
      console.log(`   Vendor ID: ${device.vendorId || 'N/A'}`);
      console.log(`   Product ID: ${device.productId || 'N/A'}`);
      console.log(`   Serial: ${device.serialNumber || 'N/A'}`);
      console.log(`   Has Serial Port: ${device.isSerialPort ? 'Yes' : 'No'}`);
      if (device.serialPortPath) {
        console.log(`   Serial Port: ${device.serialPortPath}`);
      }
      console.log('');
    });
    return devices;
  } catch (error) {
    console.error('Error listing USB devices:', error);
    return [];
  }
}

// Setup IPC handlers
export function setupUSBHandlers() {
  ipcMain.handle('usb:list', async () => {
    return await listSerialPorts();
  });

  ipcMain.handle('usb:listAll', async () => {
    return await listAllSerialPorts();
  });

  ipcMain.handle('usb:listUSBDevices', async () => {
    return await listAllUSBDevices();
  });

  ipcMain.handle('usb:connect', async (_, portPath: string, baudRate?: number) => {
    return await connectToPort(portPath, baudRate || 9600);
  });

  ipcMain.handle('usb:disconnect', async () => {
    await disconnectPort();
    return true;
  });

  ipcMain.handle('usb:status', () => {
    return getConnectionStatus();
  });
}
