import { spawn } from 'node:child_process';

export interface Outcome {
  name: string;
  ok: boolean;
  seconds: number;
  output: string;
}

/** Runs a command to the end and keeps what it printed. */
export function run(name: string, command: string, env: Record<string, string> = {}): Promise<Outcome> {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, env: { ...process.env, ...env } });
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', (error) => {
      output += String(error);
    });
    child.on('close', (code) => {
      resolve({ name, ok: code === 0, seconds: (Date.now() - started) / 1000, output: output.trim() });
    });
  });
}

export function report(outcome: Outcome): void {
  console.log(`${outcome.ok ? 'pass' : 'FAIL'}  ${outcome.name}  (${outcome.seconds.toFixed(1)}s)`);
  if (!outcome.ok) console.log(`${outcome.output}\n`);
}
