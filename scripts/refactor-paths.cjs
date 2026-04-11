const fs = require('fs'); 
const path = require('path'); 
function fixFile(p){let s=fs.readFileSync(p,'utf8');s=s.replace(/\.\/components\//g,'./lib/components/');s=s.replace(/\.\/routes\//g,'./pages/');s=s.replace(/\.\.\/components\//g,'../lib/components/');s=s.replace(/\.\.\/lib\//g,'../');if(path.normalize(p).includes(path.normalize('src\\pages\\'))){s=s.replace(/\.\.\/services\//g,'../lib/services/');s=s.replace(/\.\.\/stores\//g,'../lib/stores/');s=s.replace(/\.\.\/templates\//g,'../lib/templates/');}if(path.normalize(p).includes(path.normalize('src\\lib\\components\\'))){s=s.replace(/\.\.\/services\//g,'../services/');s=s.replace(/\.\.\/stores\//g,'../stores/');s=s.replace(/\.\.\/templates\//g,'../templates/');}fs.writeFileSync(p,s);} 
walk('src'); 
console.log('ok'); 
