import fs from 'fs/promises';
import path from 'path';
import os from 'os';

/**
 * Returns the resolved path to the user's secure config file.
 * @returns {string} Config file path
 */
export function getConfigPath() {
  return path.join(os.homedir(), '.claude-multiplex', 'config.json');
}

/**
 * Loads the config file. If it does not exist, returns a default schema.
 * @returns {Promise<object>} The configuration object
 */
export async function loadConfig() {
  const configPath = getConfigPath();
  try {
    const data = await fs.readFile(configPath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return {
        defaultProvider: null,
        defaultModel: null,
        providers: {},
        modelCache: {}
      };
    }
    throw error;
  }
}

/**
 * Saves the configuration object securely. Creates parent directories if missing.
 * On POSIX systems, restricts permissions to owner-only read/write (0o600).
 * @param {object} config - The configuration object to save
 */
export async function saveConfig(config) {
  const configPath = getConfigPath();
  const dir = path.dirname(configPath);
  
  // Ensure config directory exists
  await fs.mkdir(dir, { recursive: true });
  
  // Save with restricted permissions (0o600 = owner read/write only)
  await fs.writeFile(configPath, JSON.stringify(config, null, 2), {
    encoding: 'utf8',
    mode: 0o600
  });

  // Explicitly force permissions on non-Windows platforms to make sure it's 0600
  if (process.platform !== 'win32') {
    try {
      await fs.chmod(configPath, 0o600);
    } catch (err) {
      // Quietly continue if chmod fails due to environment constraints
    }
  }
}
