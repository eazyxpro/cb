import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Lovable (default) builds the standard TanStack Start output in dist/.
// Other hosts are opt-in and auto-detected:
//   Render  -> RENDER=true       -> node-server (.output/server/index.mjs)
//   Vercel  -> VERCEL=1          -> vercel
//   Manual  -> DEPLOY_TARGET=node | vercel | cloudflare
const deployTarget =
  process.env.DEPLOY_TARGET ||
  (process.env.VERCEL === "1" ? "vercel" : "") ||
  (process.env.RENDER ? "node" : "");
const nitroPreset =
  deployTarget === "vercel"
    ? "vercel"
    : deployTarget === "cloudflare"
      ? "cloudflare-module"
      : deployTarget === "node"
        ? "node-server"
        : null;


export default defineConfig({
  // Dev server must accept the Base44 preview's external hostname/origin.
  server: {
    host: true,
    allowedHosts: true,
    port: 3000,
  },
  plugins: [
    tsConfigPaths(),
    tanstackStart({
      server: { entry: "server" },
    }),
    ...(nitroPreset ? [nitro({ preset: nitroPreset })] : []),
    viteReact(),
    tailwindcss(),
  ],
});

