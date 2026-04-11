const fs = require('fs');
const p = 'package.json';
const data = JSON.parse(fs.readFileSync(p, 'utf8'));
data.scripts['tauri:dev'] = 'node scripts/run-tauri-dev.cjs';
data.scripts['tauri:dev:raw'] = 'tauri dev';
fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n');
