import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Render and other Node hosts need a Nitro Node server output.
// Vercel remains opt-in via DEPLOY_TARGET=vercel or VERCEL=1.
// Cloudflare can still be targeted explicitly with DEPLOY_TARGET=cloudflare.
const deployTarget = process.env.VERCEL === "1" ? "vercel" : (process.env.DEPLOY_TARGET || "node");
const nitroPreset =
  deployTarget === "vercel"
    ? "vercel"
    : deployTarget === "cloudflare"
      ? "cloudflare-module"
      : "node-server";

export default defineConfig({
  plugins: [
    tsConfigPaths(),
    tanstackStart({
      server: { entry: "server" },
    }),
    nitro({ preset: nitroPreset }),
    viteReact(),
    tailwindcss(),
  ],
});
