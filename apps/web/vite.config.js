import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const configDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(configDir, '../..');

function loadLocalEnvFiles() {
  for (const filePath of [
    path.join(repoRoot, '.env'),
    path.join(repoRoot, '.env.local'),
    path.join(configDir, '.env'),
    path.join(configDir, '.env.local'),
  ]) {
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  }
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function localVercelApiPlugin() {
  const routes = {
    '/api/aiCareerChat': path.join(repoRoot, 'api', 'aiCareerChat.js'),
    '/api/parseEventFlyerOrCaption': path.join(repoRoot, 'api', 'parseEventFlyerOrCaption.js'),
    '/api/scrapePublicEvents': path.join(repoRoot, 'api', 'scrapePublicEvents.js'),
  };

  return {
    name: 'local-vercel-api',
    apply: 'serve',
    configureServer(server) {
      loadLocalEnvFiles();

      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        const handlerPath = routes[pathname];
        if (!handlerPath) {
          next();
          return;
        }

        try {
          loadLocalEnvFiles();
          const rawBody = req.method === 'POST' ? await readRequestBody(req) : '';
          let parsedBody = null;
          if (rawBody) {
            try {
              parsedBody = JSON.parse(rawBody);
            } catch {
              parsedBody = rawBody;
            }
          }

          const vercelReq = {
            method: req.method,
            headers: req.headers,
            body: parsedBody,
            socket: req.socket,
          };

          const vercelRes = {
            setHeader(name, value) {
              res.setHeader(name, value);
              return this;
            },
            status(code) {
              res.statusCode = code;
              return this;
            },
            json(payload) {
              if (!res.headersSent) {
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
              }
              res.end(JSON.stringify(payload));
              return this;
            },
            end(payload) {
              res.end(payload);
              return this;
            },
          };

          const mod = await import(pathToFileURL(handlerPath).href);
          await mod.default(vercelReq, vercelRes);
        } catch (error) {
          console.error(
            `[local-vercel-api] Middleware error (${pathname}): ${error instanceof Error ? error.message : 'Unknown error'}`,
          );
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
          }
          res.end(JSON.stringify({ error: 'Local API middleware failed.' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localVercelApiPlugin()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    css: true,
    include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}'],
    env: {
      VITE_USE_PLACEHOLDERS: 'true',
    },
  },
});
