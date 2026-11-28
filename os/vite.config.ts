import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";

// One codebase, one install per client. OS_CLIENT picks the install:
// clients/<name>/wrangler.jsonc holds its Worker name, database, file store,
// product and settings. Without it, the dental demo runs.
//
//   OS_CLIENT=demo-ca npm run dev
//   OS_CLIENT=rao-dental npm run build
const client = process.env.OS_CLIENT || "demo-dental";

export default defineConfig({
  plugins: [
    react(),
    cloudflare({
      configPath: `./clients/${client}/wrangler.jsonc`,
      // Every install's local database and files live side by side here.
      persistState: { path: ".wrangler/state" },
      // Local development never opens a connection to Cloudflare unless asked
      // (OS_REMOTE=1), so the AI binding only works when AI is switched on.
      remoteBindings: process.env.OS_REMOTE === "1",
    }),
  ],
  server: { port: 5180, strictPort: false },
  build: { sourcemap: true, outDir: `dist/${client}` },
});
