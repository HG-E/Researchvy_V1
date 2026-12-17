import { Resend } from "resend";

let instance: Resend | null = null;

/**
 * Resend client, created on first use rather than at module load.
 * `new Resend(undefined)` throws, so constructing at import time breaks any build
 * or route that doesn't have RESEND_API_KEY (CI, previews, unrelated routes).
 */
export function getResend(): Resend {
  if (!instance) instance = new Resend(process.env.RESEND_API_KEY);
  return instance;
}

/** Drop-in replacement for `new Resend(key)` at module scope: `const resend = lazyResend();` */
export function lazyResend(): Pick<Resend, "emails"> {
  return {
    get emails() {
      return getResend().emails;
    },
  };
}
