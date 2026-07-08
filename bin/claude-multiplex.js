#!/usr/bin/env node

import { loadConfig } from '../src/config.js';
import { runSetup } from '../src/tui.js';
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

async function main() {
  // Print colorful banner
  console.log(pc.cyan('\n  ┌──────────────────────────────────────────────┐'));
  console.log(pc.cyan(`  │      ${pc.bold(pc.white('Claude Code Multiplexer (v1.0.0)'))}       │`));
  console.log(pc.cyan('  └──────────────────────────────────────────────┘\n'));

  const args = process.argv.slice(2);
  const forceSelect = args.includes('--select') || args.includes('-s');

  const config = await loadConfig();
  const hasDefault = config.defaultProvider && config.defaultModel;

  if (forceSelect || !hasDefault) {
    // Run setup menu
    await runSetup();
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
      console.log(pc.cyan(`\n  Launching Claude Code using ${config.defaultProvider}:${config.defaultModel}...`));
      console.log(pc.gray('  (Session execution proxy setup will load in subsequent phases)\n'));
    } else {
      console.log(pc.yellow('\n  Opening provider configuration menu...\n'));
      await runSetup();
    }
  }
}

main().catch((err) => {
  console.error(pc.red(`\n  Fatal Error: ${err.message}`));
  process.exit(1);
});
