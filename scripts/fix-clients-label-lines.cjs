const fs = require('fs');
const p = 'src/pages/Clients.svelte';
const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
lines[302] = '<label for={clientDetailFieldIds.nom} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">Nom</label>';
lines[317] = '<label for={clientDetailFieldIds.email} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">Email</label>';
lines[329] = '<label for={clientDetailFieldIds.tel} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">T‚l‚phone</label>';
lines[341] = '<label for={clientDetailFieldIds.pays} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">Pays</label>';
lines[355] = '<label for={clientDetailFieldIds.notes} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">Notes</label>';
fs.writeFileSync(p, lines.join('\r\n'));
