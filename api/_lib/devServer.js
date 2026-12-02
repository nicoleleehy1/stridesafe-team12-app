// Vite dev-server plugin: serves /api/<name> from api/<name>.js using the same
// Web-standard POST(request) handlers that Vercel runs in production.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function devApi() {
  return {
    name: 'adaptive-map-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://localhost');
        const m = url.pathname.match(/^\/api\/([a-z0-9-]+)$/);
        if (!m) return next();
        try {
          const file = path.resolve(process.cwd(), 'api', `${m[1]}.js`);
          const mod = await server.ssrLoadModule(pathToFileURL(file).pathname);
          const handler = mod[req.method];
          if (!handler) {
            res.statusCode = 405;
            return res.end('Method not allowed');
          }
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const request = new Request(url, {
            method: req.method,
            headers: req.headers,
            body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
          });
          const response = await handler(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          if (err?.code === 'ERR_LOAD_URL' || /Cannot find module|Failed to load/.test(err?.message)) return next();
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    },
  };
}
