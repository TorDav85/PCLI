import { spawn } from 'node:child_process';

// Le script dev habituel reste disponible pour Tauri.
const children = [
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--configLoader', 'native'], { stdio: 'inherit' }),
  spawn(process.execPath, ['scripts/qa/orchestrator.mjs', '--watch'], { stdio: 'inherit' }),
];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) if (child.exitCode === null) child.kill();
}
for (const child of children) {
  child.on('error', error => { console.error(error.message); stop(1); });
  child.on('exit', code => stop(code ?? 1));
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
