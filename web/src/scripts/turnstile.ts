// Loads Cloudflare Turnstile only when a visitor starts using a form, and
// returns a fresh token on demand. No third-party script loads before that.

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  getResponse(id: string): string | undefined;
  execute(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
    onActuateOpsTurnstile?: () => void;
  }
}

let loading: Promise<TurnstileApi> | null = null;

function load(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    window.onActuateOpsTurnstile = () => resolve(window.turnstile!);
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onActuateOpsTurnstile&render=explicit";
    s.async = true;
    s.onerror = () => {
      loading = null;
      reject(new Error("Bot check didn't load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export interface Widget {
  /** Resolves with a token, waiting for the check to finish if needed. */
  token(): Promise<string>;
  reset(): void;
}

/** Renders an invisible-unless-needed Turnstile widget into `el`. */
export function turnstile(el: HTMLElement, sitekey: string, action: string): Widget {
  let id: string | null = null;
  let waiters: ((t: string) => void)[] = [];
  let failers: ((e: Error) => void)[] = [];
  let current = "";

  const ready = load().then((api) => {
    id = api.render(el, {
      sitekey,
      action,
      appearance: "interaction-only",
      callback: (t: string) => {
        current = t;
        waiters.forEach((w) => w(t));
        waiters = [];
        failers = [];
      },
      "error-callback": () => {
        failers.forEach((f) => f(new Error("The bot check failed. Please try again.")));
        waiters = [];
        failers = [];
      },
      "expired-callback": () => (current = ""),
    });
    return api;
  });

  return {
    async token() {
      await ready;
      if (current) return current;
      return new Promise<string>((resolve, reject) => {
        waiters.push(resolve);
        failers.push(reject);
        setTimeout(() => reject(new Error("The bot check is taking too long. Please try again.")), 20_000);
      });
    },
    reset() {
      current = "";
      void ready.then((api) => id && api.reset(id));
    },
  };
}
