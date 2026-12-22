import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { defineConfig } from "vite-plus";

const require = createRequire(import.meta.url);

const rawText = {
  name: "raw-text",
  resolveId: (id: string) =>
    id.endsWith("?raw") ? `\0${require.resolve(id.slice(0, -"?raw".length))}.js` : null,
  load: async (id: string) =>
    id.startsWith("\0") && id.endsWith(".css.js")
      ? `export default ${JSON.stringify(await readFile(id.slice(1, -".js".length), "utf8"))}`
      : null,
};

export default defineConfig({
  lint: { options: { typeAware: true, typeCheck: true } },
  pack: {
    entry: { index: "src/index.ts", cli: "src/cli/index.ts" },
    platform: "neutral",
    dts: true,
    deps: { alwaysBundle: [/\.css\?raw$/], neverBundle: [/^node:/] },
    plugins: [rawText],
  },
});
