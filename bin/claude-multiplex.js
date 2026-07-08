#!/usr/bin/env node

import { loadConfig } from '../src/config.js';
import { runSetup } from '../src/tui.js';
import { initLogger, logMessage } from '../src/logger.js';
import { startProxy, stopProxy } from '../src/proxy.js';
import pc from 'picocolors';

/**
 * Custom raw keypress listener to confirm default startup or open menu.
 * @param {string} promptText - The prompt text to display
 * @returns {Promise<string>} The key pressed
 */
function waitForKeypress(promptText) {
  process.stdout.write(promptText);
  
  // Enable raw mode to read single character keypresses
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding('utf8');

  return new Promise((resolve) => {
    process.stdin.once('data', (data) => {
      const key = data.toString();
      
      // Clean up raw mode
      process.stdin.setRawMode(false);
      process.stdin.pause();
      
      // Clean newline in terminal
      process.stdout.write('\n');

      // Respect Ctrl+C (Interrupt)
      if (key === '\u0003') {
        process.exit(0);
      }
      resolve(key);
    });
  });
}

/**
 * Configures process event listeners for graceful cleanup of proxy server resources.
 * @param {object} server - Express server instance
 */
function setupGracefulTeardown(server) {
  let isTearingDown = false;
  const teardown = async (signal) => {
    if (isTearingDown) return;
    isTearingDown = true;
    console.log(pc.gray(`\n\n  [Proxy] Received ${signal}. Shutting down proxy server...`));
    await stopProxy(server);
    console.log(pc.green('  [Proxy] Teardown complete. Exiting.'));
    process.exit(0);
  };

  process.on('SIGINT', () => teardown('SIGINT'));
  process.on('SIGTERM', () => teardown('SIGTERM'));
}

async function main() {
  // Print colorful banner
  console.log(pc.cyan('\n  ┌──────────────────────────────────────────────┐'));
  console.log(pc.cyan(`  │      ${pc.bold(pc.white('Claude Code Multiplexer (v1.0.0)'))}       │`));
  console.log(pc.cyan('  └──────────────────────────────────────────────┘\n'));

  const args = process.argv.slice(2);
  const forceSelect = args.includes('--select') || args.includes('-s');

  const config = await loadConfig();
  const hasDefault = config.defaultProvider && config.defaultModel;

  let selectedConfig = null;

  if (forceSelect || !hasDefault) {
    // Run setup menu
    selectedConfig = await runSetup();
  } else {
    // Present defaults and offer bypass
    console.log(pc.white(`  Active Default Configuration:`));
    console.log(pc.white(`    Provider: ${pc.green(config.defaultProvider)}`));
    console.log(pc.white(`    Model:    ${pc.green(config.defaultModel)}`));
    console.log('');

    const key = await waitForKeypress(
      pc.gray(`  Press ${pc.white('[Enter]')} to launch, or ${pc.white('[Any Other Key]')} to open menu: `)
    );

    if (key === '\r' || key === '\n') {
      selectedConfig = { provider: config.defaultProvider, model: config.defaultModel };
    } else {
      console.log(pc.yellow('\n  Opening provider configuration menu...\n'));
      selectedConfig = await runSetup();
    }
  }

  if (selectedConfig) {
    console.log(pc.cyan(`\n  Initializing session logger...`));
    await initLogger();
    await logMessage(`Starting session with provider: ${selectedConfig.provider}, model: ${selectedConfig.model}`);

    console.log(pc.cyan(`  Starting local HTTP proxy server...`));
    const { server, port } = await startProxy(4040);
    console.log(pc.green(`  [Proxy] Interception server active on port ${pc.bold(port)}`));

    // Bind teardown signals
    setupGracefulTeardown(server);

    console.log(pc.gray('\n  (Process spawning proxy setup will load in subsequent phases)'));
    console.log(pc.gray('  Press Ctrl+C to terminate proxy session...\n'));

    // Keep process alive for now
    await new Promise(() => {});
  }
}

main().catch((err) => {
  console.error(pc.red(`\n  Fatal Error: ${err.message}`));
  process.exit(1);
});
