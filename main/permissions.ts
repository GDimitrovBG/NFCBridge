import { dialog, shell } from 'electron';
import { logger } from './logger';

export async function requestUSBPermissions(): Promise<boolean> {
  logger.info('Requesting USB permissions...');
  
  const result = await dialog.showMessageBox({
    type: 'warning',
    buttons: ['Разбрах', 'Покажи инструкции'],
    defaultId: 0,
    title: 'Права за USB достъп',
    message: 'Приложението се нуждае от права за достъп до USB устройства',
    detail: 'На macOS, за достъп до USB устройства чрез libusb се изисква:\n\n' +
            '🔧 За Development (тестване):\n' +
            '   • Стартирайте приложението с sudo:\n' +
            '     sudo npm run dev\n\n' +
            '📦 За Production:\n' +
            '   • Приложението трябва да бъде code-signed с USB entitlements\n' +
            '   • Това се прави автоматично при build с electron-builder\n\n' +
            '⚠️ Забележка: Стандартният macOS permissions диалог не може да даде права за libusb достъп.',
    cancelId: 1,
  });

  if (result.response === 1) {
    // Show instructions
    logger.info('Showing USB permissions instructions...');
    await dialog.showMessageBox({
      type: 'info',
      buttons: ['Разбрах'],
      title: 'Инструкции за USB права',
      message: 'Как да дадете права за USB достъп',
      detail: 'ЗА DEVELOPMENT (тестване):\n' +
              '1. Затворете приложението\n' +
              '2. Отворете Terminal\n' +
              '3. Отидете в папката на проекта\n' +
              '4. Стартирайте: sudo npm run dev\n' +
              '5. Въведете паролата си\n\n' +
              'ЗА PRODUCTION:\n' +
              '1. Build приложението: npm run build\n' +
              '2. Приложението трябва да бъде code-signed\n' +
              '3. Entitlements-ите са в build/entitlements.mac.plist\n\n' +
              'Алтернатива: Използвайте Serial Port или HID режим, ако устройството ги поддържа.',
    });
    return true;
  }

  return false;
}

export async function checkUSBPermissions(): Promise<boolean> {
  // Try to access a USB device to check permissions
  // This is a simple check - if we can list devices, we likely have permissions
  try {
    const usb = require('usb');
    const devices = usb.getDeviceList();
    logger.info(`USB permissions check: Can list ${devices.length} devices`);
    return true;
  } catch (error: any) {
    if (error.message && error.message.includes('LIBUSB_ERROR_ACCESS')) {
      logger.warn('USB permissions check: ACCESS DENIED');
      return false;
    }
    // Other errors might not be permission-related
    logger.warn('USB permissions check: Unknown error', error.message);
    return true; // Assume we have permissions for other errors
  }
}

export function openSystemPreferencesUSB(): void {
  logger.info('Opening System Preferences for USB permissions...');
  shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles');
}

export function openSystemPreferencesInputMonitoring(): void {
  logger.info('Opening System Preferences for Input Monitoring...');
  shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent');
}
