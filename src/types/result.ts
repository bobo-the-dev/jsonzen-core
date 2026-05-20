/**
 * Result type — used throughout `src/lib/` to represent operations
 * that can succeed or fail without throwing.
 *
 * @example
 *   const r: Result<number, string> = parseInt('42');
 *   if (r.ok) {
 *     console.log(r.value); // 42
 *   } else {
 *     console.error(r.error);
 *   }
 */
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

/**
 * Wrap a value as the ok side of a `Result`.
 *
 * @param value - The success value to wrap.
 * @returns A `Result` whose `ok` discriminator is `true` and whose `value` is the argument.
 */
export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });

/**
 * Wrap an error as the err side of a `Result`.
 *
 * @param error - The error value to wrap.
 * @returns A `Result` whose `ok` discriminator is `false` and whose `error` is the argument.
 */
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });
