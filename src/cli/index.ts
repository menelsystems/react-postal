#!/usr/bin/env node
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { startDevServer } from "./dev.tsx";

const usage = `Usage: postal dev [directory] [--port 3000]

Previews every .tsx letter in the directory (default: letters) and reloads when a file changes.`;

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const parse = () => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { port: { type: "string", default: "3000" }, help: { type: "boolean" } },
    });
  } catch (error) {
    return fail(`${error instanceof Error ? error.message : String(error)}\n\n${usage}`);
  }
};

const { positionals, values } = parse();
const [command, directory = "letters", ...rest] = positionals;
const port = Number(values.port);

if (values.help) {
  console.log(usage);
} else if (command !== "dev" || rest.length > 0) {
  fail(usage);
} else if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  fail(`"${values.port}" is not a port number.`);
} else {
  try {
    await startDevServer({ directory: resolve(directory), root: process.cwd(), port });
    console.log(`Previewing ${directory} at http://localhost:${port}`);
  } catch (error) {
    fail(`postal dev could not start: ${error instanceof Error ? error.message : String(error)}`);
  }
}
