import type { Client } from "openapi-fetch";
import type { ReactNode } from "react";
import type { operations, paths } from "./api.ts";
import { StandardLetterError } from "./errors.ts";

type SendOperation = operations["Letters.send"];
type LetterRequest = SendOperation["requestBody"]["content"]["application/json"];

/** A letter as the API reports it. */
export type Letter = SendOperation["responses"][202]["content"]["application/json"];

/** A US address. */
export type Address = LetterRequest["to"];

/** A letter to send. */
export type SendLetterOptions = {
  /** The return address. */
  readonly from: Address;
  /** The recipient's address. */
  readonly to: Address;
  /** A `<Letter>` from `@standardletter/react`. */
  readonly react: ReactNode;
  /** Defaults to `first_class`. */
  readonly mail?: NonNullable<LetterRequest["mail"]>;
  /** Prints in color. Defaults to `false`. */
  readonly color?: boolean;
  /** Prints on both sides of each sheet. Defaults to `false`. */
  readonly doubleSided?: boolean;
  /**
   * Sending again with the same key returns the first letter instead of mailing a second one.
   * Defaults to a new random key for every call.
   */
  readonly idempotencyKey?: string;
};

const loadRenderer = async () => {
  try {
    return await import("@standardletter/react");
  } catch (cause) {
    throw new Error(
      "The letter was not sent. Install @standardletter/react and react to send letters.",
      {
        cause,
      },
    );
  }
};

const toBase64 = (bytes: Uint8Array) => {
  let binary = "";

  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }

  return btoa(binary);
};

/** Sends letters. */
export class Letters {
  readonly #client: Client<paths>;

  constructor(client: Client<paths>) {
    this.#client = client;
  }

  /**
   * Renders a letter and sends it to be printed and mailed. It can still be cancelled while its
   * status is `queued`.
   *
   * @returns The letter. Rejects with a `StandardLetterError` when the API does not accept it, or
   * with a `LetterError` from `@standardletter/react` when it would not print as written.
   */
  async send({
    react,
    idempotencyKey = crypto.randomUUID(),
    ...letter
  }: SendLetterOptions): Promise<Letter> {
    const { render } = await loadRenderer();
    const { pdf } = await render(react, {
      from: letter.from,
      to: letter.to,
      certified: letter.mail !== undefined && letter.mail !== "first_class",
    });

    const { data, error, response } = await this.#client
      .POST("/api/v1/letters", {
        params: { header: { "idempotency-key": idempotencyKey } },
        body: { ...letter, pdf: toBase64(pdf) },
      })
      .catch((cause: unknown) => {
        throw new StandardLetterError({
          code: "no_answer",
          message:
            "The API did not answer, so the letter may or may not have been sent. Send it again with this error's `idempotencyKey`, which cannot mail it twice.",
          retryable: true,
          idempotencyKey,
          cause,
        });
      });

    if (data !== undefined) return data;

    const { status } = response;

    if (typeof error === "object" && "code" in error) {
      throw new StandardLetterError({ ...error, status, idempotencyKey });
    }

    if (status >= 400 && status < 500) {
      throw new StandardLetterError({
        code: "request_not_valid",
        message: `The letter was not sent because the request was refused with status ${status} and no explanation. Check that \`baseUrl\` is right and that the letter is not too large.`,
        retryable: false,
        status,
        idempotencyKey,
      });
    }

    throw new StandardLetterError({
      code: "no_answer",
      message: `The API answered with status ${status} and no explanation, so the letter may or may not have been sent. Send it again with this error's \`idempotencyKey\`, which cannot mail it twice.`,
      retryable: true,
      status,
      idempotencyKey,
    });
  }
}
