import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface DetectedUSBDevice {
  name: string;
  vendorId: string;
  productId: string;
  manufacturer?: string;
  serialNumber?: string;
  locationId?: string;
  isSerialPort: boolean;
  serialPortPath?: string;
}

// Detect USB devices using system_profiler
export async function detectUSBDevices(): Promise<DetectedUSBDevice[]> {
  try {
    const { stdout } = await execAsync('system_profiler SPUSBDataType -xml');
    const devices: DetectedUSBDevice[] = [];
    
    // Parse XML output (simplified - in production use proper XML parser)
    // For now, we'll use ioreg which is more reliable
    return await detectUSBDevicesViaIOReg();
  } catch (error) {
    console.error('Error detecting USB devices:', error);
    return await detectUSBDevicesViaIOReg();
  }
}

// Detect USB devices using ioreg (more reliable on macOS)
export async function detectUSBDevicesViaIOReg(): Promise<DetectedUSBDevice[]> {
  try {
    const { stdout } = await execAsync('ioreg -p IOUSB -l -w 0');
    const devices: DetectedUSBDevice[] = [];
    const lines = stdout.split('\n');
    
    let currentDevice: Partial<DetectedUSBDevice> | null = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Detect device start
      if (line.includes('IOUSBHostDevice') && line.includes('@')) {
        if (currentDevice) {
          devices.push(currentDevice as DetectedUSBDevice);
        }
        currentDevice = {
          isSerialPort: false,
        };
      }
      
      if (currentDevice) {
        // Extract vendor ID
        if (line.includes('"idVendor" =')) {
          const match = line.match(/"idVendor" = (\d+)/);
          if (match) {
            currentDevice.vendorId = '0x' + parseInt(match[1]).toString(16).padStart(4, '0');
          }
        }
        
        // Extract product ID
        if (line.includes('"idProduct" =')) {
          const match = line.match(/"idProduct" = (\d+)/);
          if (match) {
            currentDevice.productId = '0x' + parseInt(match[1]).toString(16).padStart(4, '0');
          }
        }
        
        // Extract manufacturer
        if (line.includes('"USB Vendor Name" =') || line.includes('"kUSBVendorString" =')) {
          const match = line.match(/= "([^"]+)"/);
          if (match) {
            currentDevice.manufacturer = match[1];
          }
        }
        
        // Extract product name
        if (line.includes('"USB Product Name" =') || line.includes('"kUSBProductString" =')) {
          const match = line.match(/= "([^"]+)"/);
          if (match) {
            currentDevice.name = match[1];
          }
        }
        
        // Extract serial number
        if (line.includes('"USB Serial Number" =') || line.includes('"kUSBSerialNumberString" =')) {
          const match = line.match(/= "([^"]+)"/);
          if (match) {
            currentDevice.serialNumber = match[1];
          }
        }
        
        // Extract location ID
        if (line.includes('"locationID" =')) {
          const match = line.match(/"locationID" = (\d+)/);
          if (match) {
            currentDevice.locationId = match[1];
          }
        }
      }
    }
    
    // Add last device
    if (currentDevice && currentDevice.name) {
      devices.push(currentDevice as DetectedUSBDevice);
    }
    
    // Mark devices that have serial ports by checking SerialPort.list()
    try {
      const { SerialPort } = require('serialport');
      const serialPorts = await SerialPort.list();
      
      // Try to match USB devices with serial ports
      // This is a simplified matching - we check vendor/product IDs
      for (const device of devices) {
        if (device.vendorId && device.productId) {
          const vendorIdNum = parseInt(device.vendorId);
          const productIdNum = parseInt(device.productId);
          
          const matchingPort = serialPorts.find((port: any) => {
            if (port.vendorId && port.productId) {
              return port.vendorId === vendorIdNum && port.productId === productIdNum;
            }
            return false;
          });
          
          if (matchingPort) {
            device.isSerialPort = true;
            device.serialPortPath = matchingPort.path;
          }
        }
      }
    } catch (error) {
      console.error('Error checking serial ports:', error);
    }
    
    return devices;
  } catch (error) {
    console.error('Error detecting USB devices via ioreg:', error);
    return [];
  }
}

// Check if a USB device has a corresponding serial port
export async function findSerialPortForUSBDevice(
  vendorId: string,
  productId: string
): Promise<string | null> {
  try {
    // This would require matching USB device with serial port
    // For now, return null - we'll rely on SerialPort.list()
    return null;
  } catch (error) {
    console.error('Error finding serial port:', error);
    return null;
  }
}
