const fs = require('fs');
const path = require('path');
function walk(dir, files) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files); else if (full.endsWith('.svelte')) files.push(full);
  });
}
const files = [];
walk('src', files);
files.forEach(function (file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach(function (line, index) {
    if (line.indexOf('<label') !== -1 && line.indexOf(' for=') === -1 && line.indexOf('<label for=') === -1) {
      console.log(file + ':' + (index + 1) + ':' + line.trim());
    }
  });
});
