/**
 * run-tauri-dev-fast.cjs
 *
 * Faster local dev launcher:
 * - Reuses an existing Vite server on :1420 when available.
 * - Skips aggressive process/port cleanup.
 * - Auto-detects cargo in PATH or common local bins (.cargo/bin fallback).
 */

const { execFileSync, spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const cwd = process.cwd();
const system32 = 'C:\\Windows\\System32';
const cmdExe = path.join(system32, 'cmd.exe');
const pathSep = process.platform === 'win32' ? ';' : ':';

const DEV_PORT = 1420;
const POLL_MS = 400;
const VITE_TIMEOUT = 20000;

function resolveCargoBin(projectCwd) {
  const candidates = [];
  if (process.env.CARGO_HOME) candidates.push(path.join(process.env.CARGO_HOME, 'bin'));
  candidates.push(path.join(projectCwd, '.cargo', 'bin'));
  if (process.env.USERPROFILE) candidates.push(path.join(process.env.USERPROFILE, '.cargo', 'bin'));
  candidates.push('C:\\Users\\aurelien\\.cargo\\bin'); // legacy fallback

  return candidates.find((binDir) => fs.existsSync(path.join(binDir, 'cargo.exe'))) || null;
}

function buildEnv(projectCwd) {
  const localCargoHome = path.join(projectCwd, '.cargo');
  const localRustupHome = path.join(projectCwd, '.rustup');
  const cargoHome = process.env.CARGO_HOME || localCargoHome;
  const rustupHome = process.env.RUSTUP_HOME || localRustupHome;
  const cargoBin = resolveCargoBin(projectCwd);
  const envPath = [cargoBin, path.join(cargoHome, 'bin'), process.env.PATH || ''].filter(Boolean).join(pathSep);

  fs.mkdirSync(cargoHome, { recursive: true });
  fs.mkdirSync(rustupHome, { recursive: true });

  return {
    ...process.env,
    CARGO_HOME: cargoHome,
    RUSTUP_HOME: rustupHome,
    PATH: envPath,
  };
}

const devEnv = buildEnv(cwd);

function where(tool) {
  try {
    const out = execFileSync(path.join(system32, 'where.exe'), [tool], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
      env: devEnv,
    });
    return out.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || null;
  } catch {
    return null;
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
      const candidate = path.join(root, edition, 'VC', 'Auxiliary', 'Build', 'vcvars64.bat');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function waitForHttp(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    function probe() {
      http
        .get(url, (res) => {
          res.resume();
          resolve(true);
        })
        .on('error', () => {
          if (Date.now() >= deadline) return reject(new Error(`Timed out waiting for ${url}`));
          setTimeout(probe, POLL_MS);
        });
    }
    probe();
  });
}

function isHttpUp(url) {
  return new Promise((resolve) => {
    http
      .get(url, (res) => {
        res.resume();
        resolve(true);
      })
      .on('error', () => resolve(false));
  });
}

function spawnInherited(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', windowsHide: false, ...options });
    child.on('exit', (code, sig) => resolve({ code, sig }));
    child.on('error', reject);
  });
}

(async () => {
  const cargo = where('cargo');
  if (!cargo) {
    console.error('[tauri-fast] cargo not found (PATH/.cargo/bin).');
    process.exit(1);
  }
  console.log('[tauri-fast] cargo found at', cargo);

  let vite = null;
  const viteUrl = `http://localhost:${DEV_PORT}`;
  if (await isHttpUp(viteUrl)) {
    console.log('[tauri-fast] reusing existing Vite on', viteUrl);
  } else {
    console.log('[tauri-fast] starting Vite on', viteUrl, '...');
    vite = spawn(cmdExe, ['/d', '/s', '/c', 'npm run dev'], {
      cwd,
      stdio: 'inherit',
      env: devEnv,
    });
    vite.on('error', (e) => {
      console.error('[tauri-fast] Vite error:', e.message);
      process.exit(1);
    });

    try {
      await waitForHttp(viteUrl, VITE_TIMEOUT);
    } catch (e) {
      console.error('[tauri-fast]', e.message);
      vite.kill();
      process.exit(1);
    }
    console.log('[tauri-fast] Vite is ready.');
  }

  const hasMsvc = Boolean(where('cl.exe') && where('link.exe'));
  const cargoRunCmd = 'cargo run --no-default-features --color always';

  let tauriCmd = cargoRunCmd;
  let windowsVerbatimArguments = false;
  if (!hasMsvc) {
    const vcvars64 = findVcvars64Bat();
    if (!vcvars64) {
      console.error('[tauri-fast] MSVC tools not found (cl.exe/link.exe) and vcvars64.bat was not found.');
      if (vite) vite.kill();
      process.exit(1);
    }
    tauriCmd = `call "${vcvars64}" && ${cargoRunCmd}`;
    windowsVerbatimArguments = true;
  }

  const { code, sig } = await spawnInherited(
    cmdExe,
    ['/d', '/c', tauriCmd],
    {
      cwd: path.join(cwd, 'src-tauri'),
      env: devEnv,
      windowsVerbatimArguments,
    },
  );

  if (vite) vite.kill();
  if (sig) process.kill(process.pid, sig);
  process.exit(code == null ? 0 : code);
})();
