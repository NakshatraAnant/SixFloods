// Runs after `npm install`. It fetches the small headless browser that makes the PDFs and runs the browser tests.
// The game itself does not need it, so a missing connection must never stop the installation.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

try {
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
  // Does nothing when the browser is already there. The setting leaves browsers used by other projects alone.
  const { status } = spawnSync(process.execPath, [cli, 'install', 'chromium', '--only-shell'], {
    stdio: 'inherit',
    env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_GC: '1' },
  });
  if (status !== 0) throw new Error('not installed');
} catch {
  console.log('To print the kit or run the tests, connect to the internet and run: npx playwright install chromium --only-shell');
}
