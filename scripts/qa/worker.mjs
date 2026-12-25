import { compile } from 'svelte/compiler';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { pages } from './registry.mjs';

const page = pages.find(entry => entry.id === process.argv[2]);
if (!page) throw new Error('Onglet inconnu.');

async function checkPage() {
  const filename = 'src/pages/' + page.page + '.svelte';
  const source = await readFile(filename, 'utf8');
  const { ast } = compile(source, { filename, generate: 'client', modernAst: true });
  let titleFound = false;
  function inspect(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Component' && node.name === 'TopBar') {
      titleFound ||= node.attributes.some(attr => attr.type === 'Attribute' && attr.name === 'title' &&
        Array.isArray(attr.value) && attr.value.some(part => part.type === 'Text' && part.data === page.title));
    }
    if (node.type === 'RegularElement' && node.name === 'h1') {
      titleFound ||= node.fragment.nodes.some(part => part.type === 'Text' && part.data.trim() === page.title);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(inspect);
      else if (value && typeof value === 'object') inspect(value);
    }
  }
  inspect(ast.fragment);
  if (!titleFound) throw new Error('Titre statique absent : ' + page.title);
  console.log('Compilation client et titre OK : ' + page.page);
}

async function checkLogic() {
  if (!page.tests.length) return;
  const args = ['node_modules/vitest/vitest.mjs', 'run', ...page.tests.map(name => 'src/lib/services/' + name + '.test.ts')];
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error('Vitest a terminé avec le code ' + code)));
  });
}

try {
  if (process.argv[3]) {
    const input = JSON.parse(await readFile(process.argv[3], 'utf8'));
    console.log('Contexte du cycle : ' + JSON.stringify(input));
  }
  await checkPage();
  await checkLogic();
} catch (error) {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
}
