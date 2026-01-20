import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  // Storage operations
  getStoreValue: (key: string) => ipcRenderer.invoke('store:get', key),
  setStoreValue: (key: string, value: any) => ipcRenderer.invoke('store:set', key, value),
  getAllStore: () => ipcRenderer.invoke('store:getAll'),
  clearStore: () => ipcRenderer.invoke('store:clear'),
  
  // USB operations
  listUSBDevices: () => ipcRenderer.invoke('usb:list'),
  listAllDevices: () => ipcRenderer.invoke('usb:listAll'),
  listAllUSBDevices: () => ipcRenderer.invoke('usb:listUSBDevices'),
  connectUSB: (portPath: string, baudRate?: number) => ipcRenderer.invoke('usb:connect', portPath, baudRate),
  disconnectUSB: () => ipcRenderer.invoke('usb:disconnect'),
  getUSBStatus: () => ipcRenderer.invoke('usb:status'),
  
  // HID operations
  listHIDDevices: () => ipcRenderer.invoke('hid:list'),
  connectHID: (vendorId: number, productId: number) => ipcRenderer.invoke('hid:connect', vendorId, productId),
  disconnectHID: () => ipcRenderer.invoke('hid:disconnect'),
  getHIDStatus: () => ipcRenderer.invoke('hid:status'),
  
  // USB Direct operations
  listUSBDirectDevices: () => ipcRenderer.invoke('usb-direct:list'),
  connectUSBDirect: (vendorId: number, productId: number) => ipcRenderer.invoke('usb-direct:connect', vendorId, productId),
  disconnectUSBDirect: () => ipcRenderer.invoke('usb-direct:disconnect'),
  getUSBDirectStatus: () => ipcRenderer.invoke('usb-direct:status'),
  sendUSBDirectCommand: (hexCommand: string) => ipcRenderer.invoke('usb-direct:send', hexCommand),
  getLogPath: () => ipcRenderer.invoke('usb-direct:getLogPath'),
  
  // USB events
  onNFCScan: (callback: (uid: string) => void) => {
    ipcRenderer.on('nfc-scan', (_, uid) => callback(uid));
  },
  onUSBConnected: (callback: (port: string) => void) => {
    ipcRenderer.on('usb-connected', (_, port) => callback(port));
  },
  onUSBDisconnected: (callback: () => void) => {
    ipcRenderer.on('usb-disconnected', () => callback());
  },
  onUSBError: (callback: (error: string) => void) => {
    ipcRenderer.on('usb-error', (_, error) => callback(error));
  },
  
  // Remove listeners
  removeAllListeners: (channel: string) => {
    ipcRenderer.removeAllListeners(channel);
  },
  
  // Permissions
  checkUSBPermissions: () => ipcRenderer.invoke('permissions:checkUSB'),
  requestUSBPermissions: () => ipcRenderer.invoke('permissions:requestUSB'),
  openSystemPreferencesUSB: () => ipcRenderer.invoke('permissions:openSystemPreferencesUSB'),
});
