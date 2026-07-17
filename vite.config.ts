import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Set DEPLOY_TARGET=vercel (or use Vercel's built-in VERCEL=1 env var) to
// build for Vercel. Defaults to the Lovable/Cloudflare Workers target so
// local Lovable builds are unaffected.
const isVercel =
  process.env.DEPLOY_TARGET === "vercel" || process.env.VERCEL === "1";

export default defineConfig({
  plugins: [
    tsConfigPaths(),
    tanstackStart({
      server: isVercel
        ? { entry: "server", preset: "vercel" }
        : { entry: "server" },
    }),
    viteReact(),
    tailwindcss(),
  ],
});
