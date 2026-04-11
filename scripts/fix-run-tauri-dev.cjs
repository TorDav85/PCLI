const fs = require('fs');
const p = 'scripts/run-tauri-dev.cjs';
let s = fs.readFileSync(p, 'utf8');
s = s.replace(\"const tauriCmd = path.join(cwd, 'node_modules', '.bin', 'tauri.cmd');\r\nconst child = spawn(tauriCmd, ['dev'], { cwd, env, stdio: 'inherit', windowsHide: false });\", \"const cmdExe = path.join(system32, 'cmd.exe');\r\nconst child = spawn(cmdExe, ['/d', '/s', '/c', 'npm run tauri:dev:raw'], { cwd, env, stdio: 'inherit', windowsHide: false });\"));
fs.writeFileSync(p, s);
