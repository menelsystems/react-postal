import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { text } from "node:stream/consumers";
import { Letter, Letterhead, render } from "@standardletter/react";
import { StandardLetter } from "@standardletter/sdk";
import { afterEach, expect, it } from "vite-plus/test";

const from = {
  name: "Juniper Water Co.",
  line1: "12 Example Road",
  city: "Springfield",
  state: "TX",
  zip: "00000",
};
const to = { ...from, name: "Rosa Example", line1: "400 Sample Street" };
const notice = (
  <Letter>
    <Letterhead />
    <p>Your payment is late.</p>
  </Letter>
);

const closers: (() => void)[] = [];

afterEach(() => {
  for (const close of closers.splice(0)) close();
});

const connect = async (answer: (response: ServerResponse) => void) => {
  const requests: { line: string; headers: IncomingMessage["headers"]; body: unknown }[] = [];
  const server = createServer((request, response) => {
    void text(request).then((body) => {
      requests.push({
        line: `${request.method} ${request.url}`,
        headers: request.headers,
        body: JSON.parse(body),
      });
      answer(response);
    });
  }).listen(0, "127.0.0.1");

  closers.push(() => server.close());
  await once(server, "listening");

  const address = server.address();

  if (address === null || typeof address === "string") throw new Error("The server has no port");

  const standard = new StandardLetter("sl_test_key", {
    baseUrl: `http://127.0.0.1:${address.port}`,
  });

  return { standard, requests };
};

const json = (status: number, body: object) => (response: ServerResponse) =>
  response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

it.each([
  [undefined, false],
  ["first_class", false],
  ["certified", true],
  ["certified_no_receipt", true],
] as const)("sends a letter by %s mail", async (mail, certified) => {
  const { standard, requests } = await connect(json(202, { id: "letter_1", status: "queued" }));
  const letter = await standard.letters.send({
    from,
    to,
    react: notice,
    idempotencyKey: "invoice-1042",
    ...(mail === undefined ? {} : { mail }),
  });
  const { pdf } = await render(notice, { from, to, certified });

  expect(letter).toEqual({ id: "letter_1", status: "queued" });
  expect(requests).toEqual([
    {
      line: "POST /api/v1/letters",
      headers: expect.objectContaining({
        authorization: "Bearer sl_test_key",
        "content-type": "application/json",
        "idempotency-key": "invoice-1042",
      }),
      body: {
        from,
        to,
        pdf: Buffer.from(pdf).toString("base64"),
        ...(mail === undefined ? {} : { mail }),
      },
    },
  ]);
});

it("throws the API's error with the key that makes a retry safe", async () => {
  const details = { sheets: 7, maxSheets: 6 };
  const { standard, requests } = await connect(
    json(400, {
      _tag: "TooManySheets",
      code: "too_many_sheets",
      message: "The letter needs 7 sheets.",
      details,
      requestId: "req_1",
      retryable: false,
    }),
  );
  const send = () => standard.letters.send({ from, to, react: notice });

  await expect(send()).rejects.toMatchObject({
    name: "StandardLetterError",
    code: "too_many_sheets",
    message: "The letter needs 7 sheets.",
    details,
    requestId: "req_1",
    retryable: false,
    status: 400,
  });

  const error = await send().catch((cause: unknown) => cause);
  const keys = requests.map(({ headers }) => headers["idempotency-key"]);

  expect(error).toMatchObject({ idempotencyKey: keys[1] });
  expect(keys[0]).not.toBe(keys[1]);
});

it("explains a refusal the API sends without a reason", async () => {
  const { standard } = await connect((response) => response.writeHead(400).end());

  await expect(standard.letters.send({ from, to, react: notice })).rejects.toMatchObject({
    code: "request_not_valid",
    retryable: false,
    status: 400,
  });
});

it.each([
  ["drops the connection", (response: ServerResponse) => response.destroy(), undefined],
  [
    "answers with a web page",
    (response: ServerResponse) => response.writeHead(502).end("<h1>Bad gateway</h1>"),
    502,
  ],
])("allows a retry when the server %s", async (_, answer, status) => {
  const { standard } = await connect(answer);

  await expect(
    standard.letters.send({ from, to, react: notice, idempotencyKey: "invoice-1042" }),
  ).rejects.toMatchObject({
    code: "no_answer",
    retryable: true,
    idempotencyKey: "invoice-1042",
    status,
  });
});
