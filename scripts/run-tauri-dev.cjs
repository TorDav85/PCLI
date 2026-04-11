/**
 * run-tauri-dev.cjs
 *
 * Workaround for a race condition on Windows where a stale Tauri debug binary
 * or protected process occupies port 1420, causing Vite to fail at startup.
 *
 * Strategy:
 *   1. Kill pcli.exe by name (handles protected/zombie processes)
 *   2. Kill anything listening on ports 1420 / 1421
 *   3. Wait until port 1420 is confirmed FREE (netstat poll)
 *   4. Start Vite — the first process to bind, guaranteed
 *   5. Wait until Vite actually responds on port 1420
 *   6. Start the Tauri binary via cargo run
 *      (beforeDevCommand is "" in tauri.conf.json — Vite already running)
 */

const { execFileSync, spawn } = require('child_process');
const fs    = require('fs');
const http  = require('http');
const path  = require('path');

const cwd      = process.cwd();
const system32 = 'C:\\Windows\\System32';
const pathSep  = process.platform === 'win32' ? ';' : ':';
const localCargoHome  = path.join(cwd, '.cargo');
const localRustupHome = path.join(cwd, '.rustup');
const cargoHome = process.env.CARGO_HOME || localCargoHome;
const rustupHome = process.env.RUSTUP_HOME || localRustupHome;
fs.mkdirSync(cargoHome, { recursive: true });
fs.mkdirSync(rustupHome, { recursive: true });
const cargoBin = resolveCargoBin(cwd, cargoHome);
const envPath  = [cargoBin, path.join(cargoHome, 'bin'), process.env.PATH || ''].filter(Boolean).join(pathSep);
const env      = { ...process.env, CARGO_HOME: cargoHome, RUSTUP_HOME: rustupHome, PATH: envPath };

const DEV_PORT      = 1420;
const HMR_PORT      = 1421;
const POLL_MS       = 400;   // poll interval
const FREE_TIMEOUT  = 10000; // max wait for port to free
const VITE_TIMEOUT  = 30000; // max wait for Vite to respond

// ── helpers ────────────────────────────────────────────────────────────────

function resolveCargoBin(projectCwd, activeCargoHome) {
  const candidates = [];
  candidates.push(path.join(activeCargoHome, 'bin'));
  if (process.env.CARGO_HOME) candidates.push(path.join(process.env.CARGO_HOME, 'bin'));
  candidates.push(path.join(projectCwd, '.cargo', 'bin'));
  if (process.env.USERPROFILE) candidates.push(path.join(process.env.USERPROFILE, '.cargo', 'bin'));
  candidates.push('C:\\Users\\aurelien\\.cargo\\bin'); // legacy fallback

  return candidates.find((binDir) => fs.existsSync(path.join(binDir, 'cargo.exe'))) || null;
}

function assertCargoAvailable() {
  const whereExe = path.join(system32, 'where.exe');
  try {
    const out = execFileSync(whereExe, ['cargo'], { encoding: 'utf8', env, windowsHide: true });
    const firstMatch = out.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    if (firstMatch) console.log('[tauri-dev] cargo found at', firstMatch);
  } catch {
    console.error('[tauri-dev] cargo not found. Install Rust or add cargo to PATH.');
    console.error('[tauri-dev] expected local path:', path.join(cargoHome, 'bin', 'cargo.exe'));
    process.exit(1);
  }
}

function findVcvars64Bat() {
  const editions = ['BuildTools', 'Community', 'Professional', 'Enterprise'];
  const roots = [
    'C:\\Program Files\\Microsoft Visual Studio\\2022',
    'C:\\Program Files (x86)\\Microsoft Visual Studio\\2022',
  ];
  for (const root of roots) {
    for (const edition of editions) {
      const candidate = path.join(
        root,
        edition,
        'VC',
        'Auxiliary',
        'Build',
        'vcvars64.bat',
      );
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function isToolInPath(tool) {
  const whereExe = path.join(system32, 'where.exe');
  try {
    execFileSync(whereExe, [tool], { encoding: 'utf8', env, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

function assertMsvcToolchainAvailable() {
  if (isToolInPath('cl.exe') && isToolInPath('link.exe')) {
    console.log('[tauri-dev] MSVC tools found in PATH (cl.exe/link.exe).');
    return null;
  }

  const vcvars64 = findVcvars64Bat();
  if (vcvars64) {
    console.log('[tauri-dev] MSVC environment script found at', vcvars64);
    return vcvars64;
  }

  console.error('[tauri-dev] MSVC C++ Build Tools not found (cl.exe/link.exe missing).');
  console.error('[tauri-dev] Install Visual Studio 2022 C++ workload: "Desktop development with C++".');
  process.exit(1);
}

function getPidsForPort(port) {
  try {
    const out = execFileSync(path.join(system32, 'netstat.exe'), ['-ano', '-p', 'tcp'],
      { encoding: 'utf8', env, windowsHide: true });
    return out.split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.includes(':' + port + ' ') && l.includes('LISTENING'))
      .map(l => l.split(/\s+/).pop())
      .filter(p => p && p !== '0');
  } catch { return []; }
}

function killPid(pid) {
  try {
    execFileSync(path.join(system32, 'taskkill.exe'), ['/PID', String(pid), '/F', '/T'],
      { stdio: 'ignore', env, windowsHide: true });
    console.log('[tauri-dev] killed PID', pid);
  } catch (e) {
    console.warn('[tauri-dev] could not kill PID', pid, '—', e.message);
  }
}

function killByName(name) {
  try {
    execFileSync(path.join(system32, 'taskkill.exe'), ['/IM', name, '/F', '/T'],
      { stdio: 'ignore', env, windowsHide: true });
    console.log('[tauri-dev] killed all', name, 'processes');
  } catch { /* not running — ok */ }
}

function freePort(port) {
  getPidsForPort(port).forEach(killPid);
}

/** Poll netstat until the port shows no LISTENING entry (or timeout). */
function waitForPortFree(port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    function tryOnce() {
      if (getPidsForPort(port).length === 0) return resolve();
      if (Date.now() >= deadline) return reject(new Error(`Port ${port} still in use after ${timeoutMs}ms`));
      setTimeout(tryOnce, POLL_MS);
    }
    tryOnce();
  });
}

/** Poll HTTP until we get any response (port bound and serving). */
function waitForHttp(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    function tryOnce() {
      http.get(url, (res) => {
        res.resume();
        resolve();
      }).on('error', () => {
        if (Date.now() >= deadline) return reject(new Error('Timed out waiting for ' + url));
        setTimeout(tryOnce, POLL_MS);
      });
    }
    tryOnce();
  });
}

function spawnInherited(cmd, args, opts) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', windowsHide: false, ...opts });
    child.on('exit',  (code, sig) => resolve({ code, sig }));
    child.on('error', reject);
  });
}

// ── main ───────────────────────────────────────────────────────────────────

(async () => {
  const cmdExe = path.join(system32, 'cmd.exe');
  assertCargoAvailable();
  const vcvars64 = assertMsvcToolchainAvailable();

  // 1. Kill the app by name first (catches protected/zombie instances)
  console.log('[tauri-dev] killing any running pcli.exe ...');
  killByName('pcli.exe');

  // 2. Kill anything on the dev ports
  console.log('[tauri-dev] freeing ports', DEV_PORT, HMR_PORT, '...');
  freePort(DEV_PORT);
  freePort(HMR_PORT);

  // 3. Wait until port 1420 is confirmed free
  console.log('[tauri-dev] waiting for port', DEV_PORT, 'to be free ...');
  try {
    await waitForPortFree(DEV_PORT, FREE_TIMEOUT);
  } catch (e) {
    console.error('[tauri-dev]', e.message);
    process.exit(1);
  }
  console.log('[tauri-dev] port', DEV_PORT, 'is free.');

  // 4. Start Vite (now guaranteed to be first to bind)
  console.log('[tauri-dev] starting Vite on port', DEV_PORT, '...');
  const vite = spawn(cmdExe, ['/d', '/s', '/c', 'npm run dev'], { cwd, env, stdio: 'inherit' });
  vite.on('error', (e) => { console.error('[tauri-dev] Vite error:', e.message); process.exit(1); });

  // 5. Wait until Vite responds
  console.log('[tauri-dev] waiting for http://localhost:' + DEV_PORT + ' ...');
  try {
    await waitForHttp('http://localhost:' + DEV_PORT, VITE_TIMEOUT);
  } catch (e) {
    console.error('[tauri-dev]', e.message);
    vite.kill();
    process.exit(1);
  }
  console.log('[tauri-dev] Vite is ready. Starting Tauri binary...');

  // 6. Start the Tauri binary via cargo run
  //    beforeDevCommand="" in tauri.conf.json — no second Vite start
  const cargoRunCmd = 'cargo run --no-default-features --color always';
  const tauriCmd = vcvars64 ? `call "${vcvars64}" && ${cargoRunCmd}` : cargoRunCmd;
  const { code, sig } = await spawnInherited(
    cmdExe,
    ['/d', '/c', tauriCmd],
    { cwd: path.join(cwd, 'src-tauri'), env, windowsVerbatimArguments: !!vcvars64 }
  );

  // 7. Clean up Vite when the app exits
  vite.kill();

  if (sig) process.kill(process.pid, sig);
  process.exit(code == null ? 0 : code);
})();
