import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import type { Loader, Plugin } from "esbuild";
import type { ComponentType } from "react";

export type LetterModule = {
  readonly default: ComponentType & { readonly PreviewProps?: object };
};

const loaders: Readonly<Record<string, Loader>> = {
  ".js": "jsx",
  ".jsx": "jsx",
  ".ts": "ts",
  ".tsx": "tsx",
};

const keepModuleUrls: Plugin = {
  name: "keep-module-urls",
  setup: (bundle) => {
    bundle.onLoad({ filter: /\.[jt]sx?$/ }, async ({ path }) => ({
      contents: `const __postalUrl = ${JSON.stringify(pathToFileURL(path).href)};${await readFile(path, "utf8")}`,
      loader: loaders[extname(path)] ?? "default",
    }));
  },
};

const isLetterModule = (value: object): value is LetterModule =>
  "default" in value && typeof value.default === "function";

export const loadLetter = async (file: string, root: string): Promise<LetterModule> => {
  const { outputFiles } = await build({
    entryPoints: [file],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    packages: "external",
    jsx: "automatic",
    define: { "import.meta.url": "__postalUrl" },
    plugins: [keepModuleUrls],
    logLevel: "silent",
  });
  const directory = join(root, "node_modules", ".standardletter");
  const output = join(directory, `${randomUUID()}.mjs`);

  await mkdir(directory, { recursive: true });
  await writeFile(output, outputFiles[0]?.contents ?? "");

  try {
    const loaded: object = await import(pathToFileURL(output).href);

    if (!isLetterModule(loaded))
      throw new Error("The file has no component as its default export.");

    return loaded;
  } finally {
    await rm(output, { force: true });
  }
};
