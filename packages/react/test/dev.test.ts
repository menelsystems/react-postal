import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, it } from "vite-plus/test";
import { hasInk, readPdf } from "./read-pdf.ts";

const repository = fileURLToPath(new URL("..", import.meta.url));
const port = 38_217;
const url = `http://localhost:${port}`;

const letter = (text: string) => `
  import { Letter } from "@standardletter/react";
  import { shared } from "./shared";
  const Notice = ({ name }) => <Letter><p>${text} {name} {shared}</p></Letter>;
  Notice.PreviewProps = { name: "Rosa" };
  export default Notice;
`;

let project: string;
let stop: () => Promise<void>;

beforeEach(async () => {
  project = await mkdtemp(join(repository, ".tmp-dev-"));
  await mkdir(join(project, "letters"));
  await writeFile(join(project, "letters", "notice.tsx"), letter("Dear"));
  await writeFile(join(project, "letters", "shared.tsx"), `export const shared = "first";`);

  const server = spawn(
    process.execPath,
    [join(repository, "dist", "cli.js"), "dev", "--port", String(port)],
    { cwd: project, stdio: ["ignore", "pipe", "inherit"] },
  );

  stop = async () => {
    server.kill();
    await once(server, "exit");
  };
  await once(server.stdout, "data");
});

afterEach(async () => {
  await stop();
  await rm(project, { recursive: true, force: true });
});

const preview = async (query: string) => fetch(`${url}/pdf?letter=notice.tsx&${query}`);

const previewPdf = async (query: string) =>
  new Uint8Array(await (await preview(query)).arrayBuffer());

const bodyOf = async (pdf: Uint8Array) =>
  (await readPdf(pdf))
    .filter(({ baseline }) => baseline > 3.25)
    .map(({ text }) => text)
    .join("");

it("previews letters with their sample props and picks up edits to shared files", async () => {
  expect(await (await fetch(`${url}/letters`)).json()).toEqual(["notice.tsx"]);
  expect(await bodyOf(await previewPdf(""))).toBe("Dear Rosa first");

  const changes = (await fetch(`${url}/changes`)).body?.getReader();

  await writeFile(join(project, "letters", "shared.tsx"), `export const shared = "second";`);

  expect(new TextDecoder().decode((await changes?.read())?.value)).toContain("data: changed");
  await changes?.cancel();
  expect(await bodyOf(await previewPdf(""))).toBe("Dear Rosa second");
});

it("draws guides in the margins without moving the letter", async () => {
  const plain = await previewPdf("guides=false");
  const guided = await previewPdf("guides=true");
  const body = (items: Awaited<ReturnType<typeof readPdf>>) =>
    items.find(({ text }) => text.startsWith("Dear"));

  expect(body(await readPdf(guided))).toEqual(body(await readPdf(plain)));
  expect(await hasInk(plain, 1, [0.8, 0.2, 3.7, 0.3])).toBe(false);
  expect(await hasInk(guided, 1, [0.8, 0.2, 3.7, 0.3])).toBe(true);
});

it("explains what is wrong with a letter instead of showing a PDF", async () => {
  await writeFile(
    join(project, "letters", "notice.tsx"),
    `import { Letter } from "@standardletter/react";
     export default () => <Letter><p className="txt-lg">Dear</p></Letter>;`,
  );

  const response = await preview("");

  expect(response.status).toBe(422);
  expect(await response.text()).toContain('"txt-lg" is not a Tailwind class');
});
