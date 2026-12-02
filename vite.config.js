import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { devApi } from './api/_lib/devServer.js';

// In production the files in /api run as Vercel functions. In `npm run dev`
// the devApi plugin mounts the same handlers on the Vite server so the app
// works locally with just a .env.local file.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const [k, v] of Object.entries(env)) if (!(k in process.env)) process.env[k] = v;
  return {
    plugins: [react(), devApi()],
    server: { host: true },
  };
});
