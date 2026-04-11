const fs = require('fs');  
const p = process.argv[2];  
if (!p) { console.error('usage: node scripts\\print-lines.cjs <file>'); process.exit(1); }  
const text = fs.readFileSync(p, 'utf8');  
text.split(/\r?\n/).forEach((line, i) => {  
  process.stdout.write(String(i + 1) + ':' + line + '\n');  
}); 
