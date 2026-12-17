// Shared types and utilities used by both apps.

export type ApiEnvelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } }

/**
 * Base class for errors that cross an application boundary.
 *
 * Subclasses set a stable machine `code` and their own `name`; the final report keeps the message
 * short and actionable, while `cause` retains the lower-level failure for logs. Consumers route on
 * `code`, never on message text.
 */
export class AppError extends Error { // plain-error: the typed-error base
  /** Stable machine code consumers route on, `UPPER_SNAKE_CASE`. */
  readonly code: string

  /**
   * @param code - stable machine code, `UPPER_SNAKE_CASE`.
   * @param message - actionable text for the final report.
   * @param options - optional cause and other `Error` options.
   */
  constructor(code: string, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = new.target.name
    this.code = code
  }
}
