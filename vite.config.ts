import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";
import { viteSingleFile } from "vite-plugin-singlefile";
import { defineConfig } from "vitest/config";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// One HTML file: Office's frame loads nothing from an address.
export default defineConfig(({ mode }) => ({
  root: mode === "test" ? at(".") : at("panel"),
  base: "./",
  plugins: [
    vue({
      template: {
        compilerOptions: { isCustomElement: (tag) => tag.startsWith("office-") },
      },
    }),
    ...(mode === "test" ? [] : [viteSingleFile({ removeViteModuleLoader: true })]),
  ],
  build: {
    outDir: at("apps/whiteboard"),
    // manifest.json is there too.
    emptyOutDir: false,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    reportCompressedSize: false,
  },
  test: { environment: "happy-dom", include: ["test/*.spec.ts"] },
}));
