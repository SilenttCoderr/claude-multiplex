import fs from 'fs/promises';
import path from 'path';
import os from 'os';

/**
 * Returns the resolved path to the proxy.log file.
 * @returns {string} Path to proxy.log
 */
export function getLogPath() {
  return path.join(os.homedir(), '.claude-multiplex', 'proxy.log');
}

/**
 * Initializes the logger by creating the parent directory if necessary
 * and overwriting the log file with an empty string to clear previous session logs.
 */
export async function initLogger() {
  const logPath = getLogPath();
  const dir = path.dirname(logPath);

  // Ensure logging directory exists
  await fs.mkdir(dir, { recursive: true });

  // Overwrite file to clear last session's logs (prevents storage bloat)
  await fs.writeFile(logPath, '', { encoding: 'utf8' });
}

/**
 * Appends a message with a timestamp to the log file.
 * @param {string} message - The log message text
 */
export async function logMessage(message) {
  const logPath = getLogPath();
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] ${message}\n`;
  try {
    await fs.appendFile(logPath, line, { encoding: 'utf8' });
  } catch (err) {
    // Fail silently in production, or write to standard error if critical
    console.error(`Failed to write log: ${err.message}`);
  }
}
