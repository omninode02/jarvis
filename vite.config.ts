// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import path from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { liveVoiceDev } from "./live-vite-plugin.ts";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";

// @lovable.dev/mcp-js compares path.resolve(config.root, ...) against config.root using path.sep,
// which fails on Windows when Vite supplies POSIX-normalized slashes in config.root.
function withNativeRoot(plugin: Plugin): Plugin {
  const original = plugin.configResolved;
  if (typeof original !== "function") return plugin;
  return {
    ...plugin,
    configResolved(config) {
      return original.call(this, { ...config, root: path.resolve(config.root) });
    },
  };
}

const nitroPreset =
  process.env["NITRO_PRESET"] || (process.env["VERCEL"] ? "vercel" : "cloudflare-module");

export default defineConfig({
  nitro:
    nitroPreset === "vercel"
      ? { preset: "vercel" }
      : {
          preset: nitroPreset,
          ...(nitroPreset === "cloudflare-module"
            ? {
                cloudflare: {
                  deployConfig: true,
                  nodeCompat: true,
                },
              }
            : {}),
        },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    server: {
      allowedHosts: ["jarvizz-ai.vercel.app", "jarvizz-ai.vercel.ai", "sb-2070rgnqugy4.vercel.run"],
    },
    plugins: [withNativeRoot(mcpPlugin()), liveVoiceDev()],
  },
});
