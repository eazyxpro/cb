import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Lovable (default) builds the standard TanStack Start output in dist/.
// Other hosts are opt-in: DEPLOY_TARGET=vercel | node | cloudflare (or VERCEL=1).
const deployTarget = process.env.VERCEL === "1" ? "vercel" : process.env.DEPLOY_TARGET || "";
const nitroPreset =
  deployTarget === "vercel"
    ? "vercel"
    : deployTarget === "cloudflare"
      ? "cloudflare-module"
      : deployTarget === "node"
        ? "node-server"
        : null;

export default defineConfig({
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

