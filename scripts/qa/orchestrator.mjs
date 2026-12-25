import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createWriteStream, watch } from 'node:fs';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pages } from './registry.mjs';

const watching = process.argv.includes('--watch');
if (!watching && !process.argv.includes('--once')) {
  console.error('Utiliser --once ou --watch.');
  process.exit(2);
}
const reportDir = resolve('.agent-reports');
const workers = pages.map(({ id, label }) => ({ id, label, status: 'pending' }));
const globalAgent = { id: 'global', label: 'Vérifications globales', status: 'pending' };
const children = new Set();
let summary;
let writes = Promise.resolve();
let running = false;
let dirty = false;
let stopping = false;
let debounce;
const watchers = [];
const changed = new Set();
const execFileAsync = promisify(execFile);

async function initialChanges() {
  try {
    const options = { timeout: 5000, windowsHide: true };
    const [tracked, untracked] = await Promise.all([
      execFileAsync('git', ['diff', '--name-only', 'HEAD'], options),
      execFileAsync('git', ['ls-files', '--others', '--exclude-standard'], options),
    ]);
    for (const file of (tracked.stdout + '\n' + untracked.stdout).split(/\r?\n/)) {
      if (file && !file.startsWith('.agent-reports/')) changed.add(file.replaceAll('\\', '/'));
    }
  } catch {
    // Sans dépôt Git, la surveillance collecte les changements à partir du démarrage.
  }
}

function belongsTo(file, page) {
  if (file === 'src/pages/' + page.page + '.svelte') return true;
  const lower = file.toLowerCase();
  return page.tests.some(name => lower.includes('/' + name + '.')) ||
    (page.id === 'catalogue' && (lower.includes('/catalogue') || lower.includes('/catalogue-thumbs/'))) ||
    (page.id === 'visualisation' && /\/(cargo|container|pallet|packing|sea-transport|air-transport|transport-capacity)/.test(lower)) ||
    (page.id === 'listes' && /\/(liste|produit|pricing|landed-cost|comparaison-listes)/.test(lower)) ||
    (page.id === 'clients' && /\/clients?[./]/.test(lower)) ||
    (page.id === 'fournisseurs' && /\/fournisseurs?[./]/.test(lower)) ||
    (page.id === 'dashboard' && /\/dashboard[./-]/.test(lower)) ||
    (page.id === 'fret' && /\/(freight|fret)[./-]/.test(lower)) ||
    (page.id === 'indices' && /\/indices[./-]/.test(lower));
}

await mkdir(reportDir, { recursive: true });

// Sérialiser les écritures pour conserver un résumé cohérent pendant les mises à jour.
function publish() {
  const snapshot = JSON.stringify(summary, null, 2);
  writes = writes.then(async () => {
    const temporary = resolve(reportDir, 'summary.json.tmp');
    await writeFile(temporary, snapshot);
    await rename(temporary, resolve(reportDir, 'summary.json'));
  });
  return writes;
}

function runCommand(executable, args, log, shell = false) {
  return new Promise(resolveResult => {
    const child = spawn(executable, args, { stdio: ['ignore', 'pipe', 'pipe'], shell, windowsHide: true });
    children.add(child);
    let error = null;
    const timer = setTimeout(() => {
      error = 'Délai de 5 minutes dépassé.';
      child.kill();
    }, 300000);
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    child.on('error', err => { error = err.message; });
    child.on('close', code => {
      clearTimeout(timer);
      children.delete(child);
      resolveResult({ ok: code === 0 && !error, code, error });
    });
  });
}

async function runAgent(agent, commands) {
  agent.status = 'running';
  agent.startedAt = new Date().toISOString();
  await writeFile(resolve(reportDir, agent.id + '.input.json'), JSON.stringify({
    id: agent.id, startedAt: summary.startedAt, changedFiles: agent.changedFiles,
    globalFiles: globalAgent.changedFiles,
  }, null, 2));
  await publish();
  const log = createWriteStream(resolve(reportDir, agent.id + '.log'));
  const results = [];
  for (const command of commands) {
    if (stopping) break;
    log.write('\n--- ' + command.name + ' ---\n');
    const result = await runCommand(command.executable, command.args, log, command.shell);
    results.push({ name: command.name, ...result });
  }
  await new Promise(resolveLog => log.end(resolveLog));
  agent.finishedAt = new Date().toISOString();
  agent.results = results;
  agent.status = results.length === commands.length && results.every(result => result.ok) ? 'passed' : 'failed';
  await writeFile(resolve(reportDir, agent.id + '.json'), JSON.stringify(agent, null, 2));
  await publish();
  console.log(agent.label + ' : ' + agent.status);
}

function npmCommand(name) {
  const npmCli = process.env.npm_execpath;
  if (npmCli) return { name, executable: process.execPath, args: [npmCli, 'run', name] };
  // Les noms sont fixes et proviennent exclusivement de la liste ci-dessous.
  return { name, executable: process.platform === 'win32' ? 'npm.cmd' : 'npm', args: ['run', name], shell: process.platform === 'win32' };
}

async function runAll() {
  if (running || stopping) return;
  running = true;
  dirty = false;
  for (const agent of [...workers, globalAgent]) {
    for (const key of Object.keys(agent)) if (!['id', 'label', 'status'].includes(key)) delete agent[key];
    agent.status = 'pending';
  }
  const changedFiles = [...changed].sort();
  changed.clear();
  for (const agent of workers) {
    const page = pages.find(entry => entry.id === agent.id);
    agent.changedFiles = changedFiles.filter(file => belongsTo(file, page));
  }
  globalAgent.changedFiles = changedFiles.filter(file => !pages.some(page => belongsTo(file, page)));
  summary = { status: 'running', startedAt: new Date().toISOString(), finishedAt: null, changedFiles, agents: [...workers, globalAgent] };
  try {
    await publish();
    // Deux workers de page au maximum pour limiter la mémoire sur Windows.
    let index = 0;
    async function consume() {
      while (index < workers.length && !stopping) {
        const agent = workers[index++];
        await runAgent(agent, [{
          name: 'Compilation et tests de l’onglet', executable: process.execPath,
          args: ['scripts/qa/worker.mjs', agent.id, resolve(reportDir, agent.id + '.input.json')],
        }]);
      }
    }
    await Promise.all([consume(), consume()]);
    if (!stopping) await runAgent(globalAgent, ['test', 'lint', 'check', 'build'].map(npmCommand));
  } catch (error) {
    console.error(error);
    for (const agent of [...workers, globalAgent]) if (agent.status !== 'passed') agent.status = 'failed';
  } finally {
    summary.status = !stopping && summary.agents.every(agent => agent.status === 'passed') ? 'passed' : 'failed';
    summary.finishedAt = new Date().toISOString();
    await publish();
    running = false;
    console.log('Rapport : ' + reportDir + ' (' + summary.status + ')');
    if (!watching) process.exitCode = summary.status === 'passed' ? 0 : 1;
    if (watching && dirty && !stopping) schedule();
  }
}

function schedule() {
  if (stopping) return;
  dirty = true;
  clearTimeout(debounce);
  debounce = setTimeout(() => { if (!running) void runAll(); }, 600);
}

if (watching) {
  for (const directory of ['src', 'scripts', 'public']) {
    watchers.push(watch(directory, { recursive: true }, (_event, file) => {
      if (file && /\.(svelte|ts|js|mjs|cjs|json|css|py|webp|png|jpe?g|svg|xlsx|csv)$/.test(String(file))) {
        changed.add(directory + '/' + String(file).replaceAll('\\', '/'));
        schedule();
      }
    }));
  }
  const rootFiles = new Set(['package.json', 'package-lock.json', 'vite.config.js', 'vitest.config.ts', 'tsconfig.json', 'eslint.config.js']);
  watchers.push(watch('.', (_event, file) => {
    if (file && rootFiles.has(String(file))) {
      changed.add(String(file));
      schedule();
    }
  }));
}

function stop() {
  if (stopping) return;
  stopping = true;
  clearTimeout(debounce);
  for (const watcher of watchers) watcher.close();
  for (const child of children) child.kill();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
await initialChanges();
await runAll();
