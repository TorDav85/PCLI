const fs = require('fs');
const lines = fs.readFileSync('src/pages/Clients.svelte', 'utf8').split(/\r?\n/);
for (let i = 295; i <= 360; i++) { console.log(String(i) + ':' + lines[i - 1]); }
