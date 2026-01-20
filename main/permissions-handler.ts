import { ipcMain } from 'electron';
import { checkUSBPermissions, requestUSBPermissions, openSystemPreferencesUSB } from './permissions';

export function setupPermissionsHandlers() {
  ipcMain.handle('permissions:checkUSB', async () => {
    return await checkUSBPermissions();
  });

  ipcMain.handle('permissions:requestUSB', async () => {
    return await requestUSBPermissions();
  });

  ipcMain.handle('permissions:openSystemPreferencesUSB', () => {
    openSystemPreferencesUSB();
    return true;
  });
}
