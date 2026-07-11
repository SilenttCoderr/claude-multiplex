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
    if (error.code !== 'ENOENT') {
      // Corrupt or unreadable config: back it up and fall back to defaults
      try {
        await fs.copyFile(configPath, `${configPath}.bak`);
      } catch (backupError) {
        // Best-effort backup; ignore failures
      }
      console.error(`Warning: could not read config at ${configPath} (${error.message}). Backed up to ${configPath}.bak and using defaults.`);
    }
    return {
      defaultProvider: null,
      defaultModel: null,
      providers: {},
      modelCache: {}
    };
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
  
  // Write to a temp file in the same directory, then rename over the target
  // so a crash mid-write can never leave a truncated config.json.
  const tmpPath = `${configPath}.tmp-${process.pid}`;
  try {
    // Save with restricted permissions (0o600 = owner read/write only)
    await fs.writeFile(tmpPath, JSON.stringify(config, null, 2), {
      encoding: 'utf8',
      mode: 0o600
    });

    // Explicitly force permissions on non-Windows platforms to make sure it's 0600
    if (process.platform !== 'win32') {
      try {
        await fs.chmod(tmpPath, 0o600);
      } catch (err) {
        // Quietly continue if chmod fails due to environment constraints
      }
    }

    await fs.rename(tmpPath, configPath);
  } catch (error) {
    // Best-effort cleanup of the temp file before rethrowing
    try {
      await fs.unlink(tmpPath);
    } catch (cleanupError) {
      // Ignore cleanup failures
    }
    throw error;
  }
}
