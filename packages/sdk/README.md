# @standardletter/sdk

Send paper letters from Node.js with the Standard Letter Company API.

> This is an early version, so a minor release can change the API. To send letters, [sign in with GitHub](https://standardlettercompany.com/dashboard/) and make an API key.

```sh
npm install @standardletter/sdk @standardletter/react react
```

```tsx
import { Letter, Letterhead } from "@standardletter/react";
import { StandardLetter } from "@standardletter/sdk";

const standard = new StandardLetter(process.env.STANDARD_LETTER_API_KEY);

const letter = await standard.letters.send({
  from: {
    name: "Juniper Water Co.",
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
  react: (
    <Letter>
      <Letterhead />
      <p>We have not received your payment for water service in November.</p>
    </Letter>
  ),
});

console.log(letter.id, letter.status);
```

Letters are written with [`@standardletter/react`](https://www.npmjs.com/package/@standardletter/react). `@standardletter/sdk` renders the letter on your machine and sends the PDF.

A test key goes through every step except printing, mailing and billing. An organization can send 100 test letters in any 24 hours.

## `standard.letters.send(options)`

| Option           | What it does                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `from`           | The return address.                                                                                          |
| `to`             | The recipient's address.                                                                                     |
| `react`          | A `<Letter>` from `@standardletter/react`.                                                                   |
| `mail`           | `first_class` (the default), `certified`, or `certified_no_receipt`.                                         |
| `color`          | Prints in color.                                                                                             |
| `doubleSided`    | Prints on both sides of each sheet.                                                                          |
| `idempotencyKey` | Sending again with the same key returns the first letter instead of mailing a second one. Random by default. |

It returns the letter as the API reports it, with its `id` and `status`.

Certified Mail gets its USPS tracking number after it goes to the printer, so `trackingNumber` is `null` here. Read the letter again from `GET /api/v1/letters/{id}`, which has the number by the time the `letter.mailed` webhook arrives. When the recipient of a `certified` letter has signed, the `letter.receipt_ready` webhook arrives and `GET /api/v1/letters/{id}/receipt` returns the receipt as a PDF. We delete it about 90 days after the letter is mailed, so keep your own copy.

## Errors

A letter that would print wrong throws a `LetterError` from `@standardletter/react`, and nothing is sent. When the API does not accept the letter, it throws a `StandardLetterError`:

```ts
import { StandardLetterError } from "@standardletter/sdk";

try {
  await standard.letters.send(options);
} catch (error) {
  if (
    error instanceof StandardLetterError &&
    error.retryable &&
    error.code !== "test_letter_limit_reached"
  ) {
    await standard.letters.send({ ...options, idempotencyKey: error.idempotencyKey });
  }
}
```

If the connection drops, you can't tell whether the letter was sent. Sending it again with `error.idempotencyKey` is safe, because one key never mails two letters. Nothing is retried for you.

`test_letter_limit_reached` is retryable, but only later. Its `details.availableAt` says when you can send the next test letter, so wait until then.

| Field            | What it holds                                                    |
| ---------------- | ---------------------------------------------------------------- |
| `code`           | What went wrong, such as `too_many_sheets`.                      |
| `message`        | What happened and what to do next.                               |
| `retryable`      | Whether sending the same letter again may work.                  |
| `idempotencyKey` | The key the letter was sent with.                                |
| `status`         | The HTTP status, if there was an answer.                         |
| `requestId`      | Include this when you write to us.                               |
| `details`        | Facts about the error, such as how many sheets the letter needs. |

## Development

`src/api.ts` is generated from the API's [OpenAPI document](https://standardlettercompany.com/api/v1/openapi.json). Run `pnpm generate` after the API changes.

MIT licensed. Made by Standard Letter Company.
