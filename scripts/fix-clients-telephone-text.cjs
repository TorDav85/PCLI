const fs = require('fs');
const p = 'src/pages/Clients.svelte';
const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
lines[329] = '                  <label for={clientDetailFieldIds.tel} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">Telephone</label>';
fs.writeFileSync(p, lines.join('\r\n'));
