import type { components } from "./api.ts";

type Schemas = components["schemas"];

/** An error the API explains. */
export type ApiError = Schemas[keyof Schemas];

/** What went wrong. Switch on it to handle a specific case. */
export type ErrorCode =
  | ApiError["code"]
  /** The API refused the request without a reason, usually because a field is badly formed. */
  | "request_not_valid"
  /** The API did not answer, or its answer could not be read. */
  | "no_answer";

type ErrorDetails = Extract<ApiError, { details: unknown }>["details"];

type ErrorFields = {
  readonly code: ErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly idempotencyKey: string;
  readonly status?: number;
  readonly requestId?: string;
  readonly details?: ErrorDetails;
  readonly cause?: unknown;
};

/** Thrown when the API does not accept a letter. */
export class StandardLetterError extends Error {
  override readonly name = "StandardLetterError";

  readonly code: ErrorCode;

  /** Whether sending the same letter again may work. Pass the same `idempotencyKey` when you do. */
  readonly retryable: boolean;

  /** The key this letter was sent with. Reusing it cannot mail the letter twice. */
  readonly idempotencyKey: string;

  /** The HTTP status, or `undefined` when there was no answer. */
  readonly status: number | undefined;

  /** Include this when you write to us about the error. */
  readonly requestId: string | undefined;

  /** Facts about the error, such as how many sheets the letter needs. */
  readonly details: ErrorDetails | undefined;

  constructor(fields: ErrorFields) {
    super(fields.message, "cause" in fields ? { cause: fields.cause } : {});
    this.code = fields.code;
    this.retryable = fields.retryable;
    this.idempotencyKey = fields.idempotencyKey;
    this.status = fields.status;
    this.requestId = fields.requestId;
    this.details = fields.details;
  }
}
