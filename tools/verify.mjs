// Runs the checks side by side and prints the output of those that fail.
import { spawn } from 'node:child_process';
import process from 'node:process';

const CHECKS = ['typecheck', 'lint', 'format:check', 'test'];

const run = (name) =>
  new Promise((resolve) => {
    const started = Date.now();
    let output = '';
    const child = spawn('pnpm', ['run', name], { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('close', (code) => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name} (${seconds} s)`);
      resolve({ name, code, output });
    });
  });

const results = await Promise.all(CHECKS.map(run));
for (const r of results) {
  if (r.code !== 0) console.log(`\n--- ${r.name}\n${r.output}`);
  else if (r.name === 'test') console.log(r.output.split('\n').slice(-7).join('\n').trimEnd());
}
process.exit(results.some((r) => r.code !== 0) ? 1 : 0);
