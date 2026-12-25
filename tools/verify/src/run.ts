import { spawn } from 'node:child_process';

export interface Outcome {
  name: string;
  ok: boolean;
  seconds: number;
  output: string;
}

export interface Task {
  name: string;
  command: string;
  env?: Record<string, string>;
  /** Shows what it prints while it runs. */
  live?: boolean;
}

/** Runs a command to the end and keeps what it printed. */
export function run({ name, command, env = {}, live = false }: Task): Promise<Outcome> {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, env: { ...process.env, ...env } });
    let output = '';
    const keep = (chunk: Buffer) => {
      output += chunk;
      if (live) process.stdout.write(chunk);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('error', (error) => {
      output += String(error);
    });
    child.on('close', (code) => {
      resolve({ name, ok: code === 0, seconds: (Date.now() - started) / 1000, output: output.trim() });
    });
  });
}

/** Runs them all, a few at a time, so that a small computer keeps up. */
export async function runAll(tasks: readonly Task[], atOnce: number): Promise<Outcome[]> {
  const outcomes: Outcome[] = [];
  const waiting = [...tasks.entries()];
  const worker = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) outcomes[next[0]] = await run(next[1]);
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
  return outcomes;
}

export function report(outcome: Outcome): void {
  console.log(`${outcome.ok ? 'pass' : 'FAIL'}  ${outcome.name}  (${outcome.seconds.toFixed(1)}s)`);
  if (!outcome.ok) console.log(`${outcome.output}\n`);
}
