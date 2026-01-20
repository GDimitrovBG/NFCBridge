export interface USBDevice {
  path: string;
  manufacturer?: string;
  vendorId?: string;
  productId?: string;
  serialNumber?: string;
}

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

export interface ElectronAPI {
  getStoreValue: (key: string) => Promise<any>;
  setStoreValue: (key: string, value: any) => Promise<boolean>;
  getAllStore: () => Promise<any>;
  clearStore: () => Promise<boolean>;
  
  // USB operations
  listUSBDevices: () => Promise<USBDevice[]>;
  listAllDevices: () => Promise<USBDevice[]>;
  listAllUSBDevices: () => Promise<DetectedUSBDevice[]>;
  connectUSB: (portPath: string, baudRate?: number) => Promise<boolean>;
  disconnectUSB: () => Promise<boolean>;
  getUSBStatus: () => Promise<{ connected: boolean; port?: string }>;
  
  // HID operations
  listHIDDevices: () => Promise<Array<{
    vendorId: number;
    productId: number;
    manufacturer?: string;
    product?: string;
    serialNumber?: string;
    path: string;
  }>>;
  connectHID: (vendorId: number, productId: number) => Promise<boolean>;
  disconnectHID: () => Promise<boolean>;
  getHIDStatus: () => Promise<{ connected: boolean; device?: string }>;
  
  // USB Direct operations
  listUSBDirectDevices: () => Promise<Array<{
    vendorId: number;
    productId: number;
    manufacturer?: string;
    product?: string;
    serialNumber?: string;
    busNumber?: number;
    deviceAddress?: number;
  }>>;
  connectUSBDirect: (vendorId: number, productId: number) => Promise<boolean>;
  disconnectUSBDirect: () => Promise<boolean>;
  getUSBDirectStatus: () => Promise<{ connected: boolean; device?: string }>;
  sendUSBDirectCommand: (hexCommand: string) => Promise<{ ok: boolean; error?: string }>;
  getLogPath: () => Promise<string>;
  
  // USB events
  onNFCScan: (callback: (uid: string) => void) => void;
  onUSBConnected: (callback: (port: string) => void) => void;
  onUSBDisconnected: (callback: () => void) => void;
  onUSBError: (callback: (error: string) => void) => void;
  removeAllListeners: (channel: string) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
