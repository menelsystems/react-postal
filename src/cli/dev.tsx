import { watch } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import type { ServerResponse } from "node:http";
import { join, sep } from "node:path";
import { LetterError } from "../errors.ts";
import { renderWith } from "../render.tsx";
import { guides } from "./guides.tsx";
import { loadLetter } from "./load.ts";
import { shell } from "./shell.ts";

type DevOptions = {
  readonly directory: string;
  readonly root: string;
  readonly port: number;
};

const previewAddresses = {
  from: {
    name: "Your Company",
    line1: "12 Example Road",
    city: "Springfield",
    state: "TX",
    zip: "00000",
  },
  to: {
    name: "Rosa Example",
    line1: "400 Sample Street",
    city: "Springfield",
    state: "TX",
    zip: "00000",
  },
};

const isIgnored = (path: string) =>
  path.split(sep).some((part) => part === "node_modules" || part.startsWith("."));

const hasDefaultExport = async (file: string) =>
  /\bexport\s+default\b|\bas\s+default\b/.test(await readFile(file, "utf8"));

const listLetters = async (directory: string) => {
  const paths = (await readdir(directory, { recursive: true })).filter(
    (path) => /\.[jt]sx$/.test(path) && !isIgnored(path),
  );
  const letters = await Promise.all(
    paths.map(async (path) => ((await hasDefaultExport(join(directory, path))) ? [path] : [])),
  );

  return letters
    .flat()
    .map((path) => path.replaceAll(sep, "/"))
    .toSorted();
};

export const startDevServer = async ({ directory, root, port }: DevOptions) => {
  await listLetters(directory);

  const listeners = new Set<ServerResponse>();

  const renderPreview = async (query: URLSearchParams) => {
    const name = query.get("letter") ?? "";

    if (!(await listLetters(directory)).includes(name)) {
      throw new Error(
        name === ""
          ? `No .tsx file in ${directory} has a default export.`
          : `${name} does not exist.`,
      );
    }

    const { default: Template } = await loadLetter(join(directory, name), root);
    const layout = {
      addressSpace: query.get("envelope") !== "closed",
      certified: query.get("certified") === "true",
    };

    return renderWith(
      <Template {...Template.PreviewProps} />,
      { ...previewAddresses, ...layout },
      query.get("guides") === "true" ? guides(layout) : undefined,
    );
  };

  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");

    const respond = async () => {
      if (pathname === "/") {
        response.setHeader("content-type", "text/html; charset=utf-8").end(shell);
      } else if (pathname === "/letters") {
        response
          .setHeader("content-type", "application/json")
          .end(JSON.stringify(await listLetters(directory)));
      } else if (pathname === "/pdf") {
        const { pdf, pages } = await renderPreview(searchParams);

        response.setHeader("content-type", "application/pdf").setHeader("x-pages", pages).end(pdf);
      } else if (pathname === "/changes") {
        response.writeHead(200, {
          "content-type": "text/event-stream",
          "cache-control": "no-cache",
        });
        response.flushHeaders();
        listeners.add(response);
        response.on("close", () => listeners.delete(response));
      } else {
        response.writeHead(404).end();
      }
    };

    respond().catch((error: unknown) => {
      const message =
        error instanceof LetterError
          ? error.message
          : error instanceof Error
            ? (error.stack ?? error.message)
            : String(error);

      response.writeHead(422, { "content-type": "text/plain; charset=utf-8" }).end(message);
    });
  });

  let pending: NodeJS.Timeout | undefined;
  const watcher = watch(root, { recursive: true }, (_event, path) => {
    if (path !== null && isIgnored(path)) return;

    clearTimeout(pending);
    pending = setTimeout(() => {
      for (const listener of listeners) listener.write("data: changed\n\n");
    }, 50);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "localhost", resolve);
  });

  return {
    close: () => {
      clearTimeout(pending);
      watcher.close();
      server.closeAllConnections();
      server.close();
    },
  };
};
