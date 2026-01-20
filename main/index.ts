import { app, BrowserWindow } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import './store-handler';
import { logger } from './logger';
import { setupUSBHandlers, setMainWindow } from './usb-reader';
import { setupHIDHandlers, setMainWindowForHID } from './hid-reader';
import { setupUSBDirectHandlers, setMainWindowForUSB } from './usb-direct-reader';
import { setupPermissionsHandlers } from './permissions-handler';
import { requestUSBPermissions, checkUSBPermissions, openSystemPreferencesUSB } from './permissions';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  // Determine preload path
  // In development, __dirname is dist/main (after compilation)
  // In production, it's also dist/main
  let preloadPath = path.join(__dirname, 'preload.js');
  
  // Check if preload file exists
  if (!fs.existsSync(preloadPath)) {
    logger.error(`Preload file not found at: ${preloadPath}`);
    logger.error('Current __dirname:', __dirname);
    logger.error('Make sure to run: npm run build:main');
    // Don't crash, but log the error
  } else {
    logger.info(`✓ Preload file found at: ${preloadPath}`);
  }
  
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: preloadPath,
      nodeIntegration: false,
      contextIsolation: true,
    },
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#ffffff',
    show: false, // Don't show until ready
  });

  // Error handling
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    logger.error('Failed to load:', errorCode, errorDescription, validatedURL);
    if (mainWindow) {
      mainWindow.loadURL(`data:text/html,<html><body style="font-family: monospace; padding: 20px;"><h1>Грешка при зареждане</h1><p>Error: ${errorCode} - ${errorDescription}</p><p>URL: ${validatedURL}</p><p>Моля, проверете конзолата за повече детайли.</p></body></html>`);
    }
  });

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    logger.info('Window ready to show, displaying...');
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus(); // Force focus
    }
  });
  
  // Also show after a delay if ready-to-show didn't fire
  setTimeout(() => {
    if (mainWindow && !mainWindow.isVisible()) {
      logger.warn('Window not visible after delay, forcing show...');
      mainWindow.show();
      mainWindow.focus();
    }
  }, 3000);
  
  // Log when page finishes loading
  mainWindow.webContents.once('did-finish-load', () => {
    logger.info('Page finished loading successfully');
  });

  // Load the app
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    // Wait a bit for Vite to be ready
    logger.info('Waiting for Vite to be ready...');
    setTimeout(() => {
      if (mainWindow) {
        logger.info('Loading http://localhost:5173...');
        mainWindow.loadURL('http://localhost:5173').catch((err) => {
          logger.error('Error loading URL:', err);
        });
        mainWindow.webContents.openDevTools();
      }
    }, 2000); // Increased timeout to 2 seconds
  } else {
    logger.info('Loading production build...');
    mainWindow.loadFile(path.join(__dirname, '../dist/renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    setMainWindow(null);
    setMainWindowForHID(null);
    setMainWindowForUSB(null);
    mainWindow = null;
  });

  // Set main window reference for USB reader, HID and USB Direct
  setMainWindow(mainWindow);
  setMainWindowForHID(mainWindow);
  setMainWindowForUSB(mainWindow);
}

app.whenReady().then(async () => {
  logger.info('=== Application Starting ===');
  logger.info(`Log file: ${logger.getLogPath()}`);
  logger.info(`Log directory: ${logger.getLogDir()}`);
  
  // Check USB permissions on startup
  const hasPermissions = await checkUSBPermissions();
  if (!hasPermissions) {
    logger.warn('USB permissions not granted');
    // Show dialog explaining the situation
    // Note: On macOS, libusb requires sudo or code signing, not standard permissions dialog
    setTimeout(async () => {
      await requestUSBPermissions();
    }, 1000); // Wait a bit for window to be ready
  } else {
    logger.info('USB permissions check passed');
  }
  
  // Setup handlers
  setupPermissionsHandlers();
  setupUSBHandlers();
  setupHIDHandlers();
  setupUSBDirectHandlers();
  
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
