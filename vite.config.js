import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'url';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const host = process.env.TAURI_DEV_HOST;

function agentStatusPlugin() {
  return {
    name: 'local-agent-status',
    configureServer(server) {
      server.middlewares.use('/__agent-status', async (_request, response) => {
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        try {
          response.end(await readFile(resolve('.agent-reports/summary.json'), 'utf8'));
        } catch {
          response.end(JSON.stringify({ status: 'idle', agents: [] }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), svelte(), agentStatusPlugin()],
  clearScreen: false,
  resolve: {
    alias: {
      $lib: fileURLToPath(new URL('src/lib', import.meta.url)),
    },
    preserveSymlinks: true,
  },
  server: {
    port: 1420,
    strictPort: false,
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
});
