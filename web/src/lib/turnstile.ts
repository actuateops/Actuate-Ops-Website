// Cloudflare Turnstile (bot protection for the forms).
//
// Without PUBLIC_TURNSTILE_SITEKEY at build time the site uses Cloudflare's
// public test key, which always passes. That's right for local work; set the
// real key (and the TURNSTILE_SECRET Worker secret) before going live.
export const TEST_SITEKEY = "1x00000000000000000000AA";
export const TURNSTILE_SITEKEY: string = import.meta.env.PUBLIC_TURNSTILE_SITEKEY || TEST_SITEKEY;
