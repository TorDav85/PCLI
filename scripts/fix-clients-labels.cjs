const fs = require('fs');
const p = 'src/pages/Clients.svelte';
let s = fs.readFileSync(p, 'utf8');
function replaceNth(str, search, replacement, nth) {
  let from = 0;
  let index = -1;
  for (let i = 0; i < nth; i++) {
    index = str.indexOf(search, from);
    if (index === -1) return str;
    from = index + search.length;
  }
  return str.slice(0, index) + replacement + str.slice(index + search.length);
}
const marker = '  } as const;\r\n\r\n  // ';
const injected = '  } as const;\r\n  const clientDetailFieldIds = {\r\n    ref: \'client-detail-ref\',\r\n    nom: \'client-detail-nom\',\r\n    email: \'client-detail-email\',\r\n    tel: \'client-detail-tel\',\r\n    pays: \'client-detail-pays\',\r\n    notes: \'client-detail-notes\',\r\n  } as const;\r\n\r\n  // ';
s = s.replace(marker, injected);
const labelPrefix = '<label class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">';
s = replaceNth(s, labelPrefix, '<label for={clientDetailFieldIds.ref} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">', 1);
s = replaceNth(s, labelPrefix, '<label for={clientDetailFieldIds.nom} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">', 2);
s = replaceNth(s, labelPrefix, '<label for={clientDetailFieldIds.email} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">', 3);
s = replaceNth(s, labelPrefix, '<label for={clientDetailFieldIds.tel} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">', 4);
s = replaceNth(s, labelPrefix, '<label for={clientDetailFieldIds.pays} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">', 5);
s = replaceNth(s, labelPrefix, '<label for={clientDetailFieldIds.notes} class=\"text-[10px] uppercase tracking-wide text-[var(--color-muted)]\">', 6);
s = s.replace('type=\"text\"\r\n                    value={selected.ref}', 'id={clientDetailFieldIds.ref}\r\n                    type=\"text\"\r\n                    value={selected.ref}');
s = s.replace('type=\"text\"\r\n                    value={selected.nom}', 'id={clientDetailFieldIds.nom}\r\n                    type=\"text\"\r\n                    value={selected.nom}');
s = s.replace('type=\"email\"\r\n                    value={selected.email}', 'id={clientDetailFieldIds.email}\r\n                    type=\"email\"\r\n                    value={selected.email}');
s = s.replace('type=\"tel\"\r\n                    value={selected.tel}', 'id={clientDetailFieldIds.tel}\r\n                    type=\"tel\"\r\n                    value={selected.tel}');
s = s.replace('type=\"text\"\r\n                    value={selected.pays}', 'id={clientDetailFieldIds.pays}\r\n                    type=\"text\"\r\n                    value={selected.pays}');
s = s.replace('<textarea\r\n                  value={selected.notes}', '<textarea\r\n                  id={clientDetailFieldIds.notes}\r\n                  value={selected.notes}');
fs.writeFileSync(p, s);
