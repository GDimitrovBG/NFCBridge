import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';

const LOG_DIR = path.join(app.getPath('userData'), 'logs');
const LOG_FILE = path.join(LOG_DIR, `nfc-bridge-${new Date().toISOString().split('T')[0]}.log`);

// Ensure log directory exists
try {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
} catch (error) {
  console.error('Failed to create log directory:', error);
}

function formatTimestamp(): string {
  return new Date().toISOString();
}

function writeToFile(message: string) {
  try {
    const logMessage = `[${formatTimestamp()}] ${message}\n`;
    fs.appendFileSync(LOG_FILE, logMessage, 'utf8');
  } catch (error) {
    console.error('Failed to write to log file:', error);
  }
}

export const logger = {
  info: (message: string, ...args: any[]) => {
    const fullMessage = args.length > 0 ? `${message} ${JSON.stringify(args)}` : message;
    console.log(fullMessage);
    writeToFile(`[INFO] ${fullMessage}`);
  },
  
  error: (message: string, ...args: any[]) => {
    const fullMessage = args.length > 0 ? `${message} ${JSON.stringify(args)}` : message;
    console.error(fullMessage);
    writeToFile(`[ERROR] ${fullMessage}`);
  },
  
  warn: (message: string, ...args: any[]) => {
    const fullMessage = args.length > 0 ? `${message} ${JSON.stringify(args)}` : message;
    console.warn(fullMessage);
    writeToFile(`[WARN] ${fullMessage}`);
  },
  
  debug: (message: string, ...args: any[]) => {
    const fullMessage = args.length > 0 ? `${message} ${JSON.stringify(args)}` : message;
    console.log(`[DEBUG] ${fullMessage}`);
    writeToFile(`[DEBUG] ${fullMessage}`);
  },
  
  getLogPath: () => LOG_FILE,
  getLogDir: () => LOG_DIR,
};
