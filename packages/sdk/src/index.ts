import createClient from "openapi-fetch";
import type { paths } from "./api.ts";
import { Letters } from "./letters.ts";

export { StandardLetterError } from "./errors.ts";
export type { ErrorCode } from "./errors.ts";
export type { Address, Letter, Letters, SendLetterOptions } from "./letters.ts";

/** Options for `StandardLetter`. */
export type StandardLetterOptions = {
  /** Where the API is. Defaults to `https://standardlettercompany.com`. */
  readonly baseUrl?: string;
};

/** Sends letters with the Standard Letter Company API. */
export class StandardLetter {
  /** Sends letters. */
  readonly letters: Letters;

  /**
   * @param apiKey - A key from the dashboard. A test key goes through every step except printing,
   * mailing and billing.
   */
  constructor(
    apiKey: string | undefined,
    { baseUrl = "https://standardlettercompany.com" }: StandardLetterOptions = {},
  ) {
    if (apiKey === undefined || apiKey === "") {
      throw new Error("There is no API key. Pass one to `new StandardLetter()`.");
    }

    this.letters = new Letters(
      createClient<paths>({ baseUrl, headers: { authorization: `Bearer ${apiKey}` } }),
    );
  }
}
