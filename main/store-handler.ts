import Store from 'electron-store';
import { ipcMain } from 'electron';

const store = new Store({
  name: 'nfc-scan-bridge-config',
  defaults: {
    endpoint_url: '',
    tenant_id: '',
    device_id: '',
    debounce_seconds: 2,
    request_timeout_ms: 5000,
  },
});

// IPC handlers for store operations
ipcMain.handle('store:get', (_, key: string) => {
  return store.get(key);
});

ipcMain.handle('store:set', (_, key: string, value: any) => {
  store.set(key, value);
  return true;
});

ipcMain.handle('store:getAll', () => {
  return store.store;
});

ipcMain.handle('store:clear', () => {
  store.clear();
  return true;
});
