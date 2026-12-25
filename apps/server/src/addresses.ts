import type { Server } from 'node:http';
import { networkInterfaces } from 'node:os';
import { PRODUCT_NAME } from '@game/data';
import { renderUnicodeCompact } from 'uqr';
import { listen } from './server.ts';

/** Names that belong to virtual machines and tunnels, which phones in the house cannot reach. */
const NOT_REAL = /vethernet|virtual|vmware|vbox|docker|wsl|loopback|tailscale|zerotier|vpn|tun|tap/i;

/** This computer's addresses on the local network, the likeliest first. */
export function networkAddresses(): string[] {
  const found: { address: string; doubt: number }[] = [];
  for (const [name, entries] of Object.entries(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family !== 'IPv4' || entry.internal || entry.address.startsWith('169.254.')) continue;
      const home = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address);
      found.push({ address: entry.address, doubt: (NOT_REAL.test(name) ? 2 : 0) + (home ? 0 : 1) });
    }
  }
  return found.sort((a, b) => a.doubt - b.doubt).map((entry) => entry.address);
}

/** Opens the doors and says where they are, or says in one line why it cannot. */
export async function welcome(server: Server, port: number): Promise<void> {
  try {
    printAddresses(await listen(server, port));
  } catch (error) {
    console.error(`\n${PRODUCT_NAME} did not start. ${(error as Error).message}\n`);
    process.exit(1);
  }
}

/** What to open, and a code to point a phone at. */
function printAddresses(port: number): void {
  const lan = networkAddresses().map((address) => `http://${address}:${port}`);
  console.log(`\n${PRODUCT_NAME} is running.\n`);
  console.log(`  On this computer    http://localhost:${port}`);
  if (lan.length === 0) {
    console.log('  Other devices       none: this computer is not on a network\n');
    return;
  }
  console.log(`  On the same Wi-Fi   ${lan[0]}`);
  for (const other of lan.slice(1)) console.log(`                      ${other}`);
  console.log('\nPoint a phone camera at this to join from the same Wi-Fi:\n');
  // White on black whatever the window's own colours are: cameras cannot read the reverse.
  const paint = process.stdout.isTTY ? (line: string) => `\x1b[97;40m${line}\x1b[0m` : (line: string) => line;
  console.log(
    renderUnicodeCompact(lan[0]!, { border: 2 })
      .split('\n')
      .map((line) => `  ${paint(line)}`)
      .join('\n'),
  );
  console.log('\nPress Ctrl+C to stop.\n');
}
