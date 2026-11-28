// The client's own sign-in page: their name, logo and colour. Staff get a
// six-digit code by email (no passwords). Demo installs offer one click per
// role instead.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { post } from "../lib/api.ts";
import { Button, Loading } from "../components/ui.tsx";
import { Icon } from "../components/Icons.tsx";
import { BOOT_KEY, useBoot, useProduct } from "./boot.tsx";
import { BrandMark } from "./Layout.tsx";

export function SignIn() {
  const boot = useBoot();
  const p = useProduct();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showEmail, setShowEmail] = useState(!boot.demo);

  const done = () => qc.invalidateQueries({ queryKey: BOOT_KEY });
  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="signin">
      <div className="signin__card">
        <div className="signin__brand">
          <BrandMark size={52} />
          <div>
            <h1 tabIndex={-1}>{boot.brand.name}</h1>
            <p className="muted">{boot.brand.tagline || p.tagline}</p>
          </div>
        </div>

        {boot.demo && (
          <section className="signin__demo" aria-labelledby="demo-h">
            <h2 id="demo-h">Explore the demo</h2>
            <p className="muted">
              Sample data for a made-up {boot.product === "dental" ? "clinic" : boot.product === "ca" ? "CA firm" : "event company"}, about today. Pick a role to see what that person sees. Nothing you do here reaches a real person.
            </p>
            {boot.demoReady === false ? (
              <Loading label="Setting up today's sample data" />
            ) : (
              <ul className="roles">
                {p.roles.map((r) => {
                  const who = boot.demoUsers?.find((u) => u.role === r.id);
                  return (
                    <li key={r.id}>
                      <button type="button" className="role" disabled={!!busy || !who} aria-busy={busy === r.id || undefined} onClick={() => void run(r.id, async () => (await post("/auth/demo", { role: r.id }), await done()))}>
                        <span className="role__top">
                          <span className="role__label">{r.label}</span>
                          {who && <span className="role__who">{who.name}</span>}
                        </span>
                        <span className="role__about">{r.about}</span>
                        <Icon name="arrowRight" className="icon role__go" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {!showEmail && (
              <Button variant="link" onClick={() => setShowEmail(true)}>
                Sign in with an email code instead
              </Button>
            )}
          </section>
        )}

        {showEmail && (
          <form
            className="signin__form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!sent)
                void run("code", async () => {
                  const r = await post<{ message: string; devCode?: string }>("/auth/code", { email });
                  setSent(r.message);
                  if (r.devCode) setCode(r.devCode);
                });
              else void run("verify", async () => (await post("/auth/verify", { email, code }), await done()));
            }}
          >
            <h2>{sent ? "Enter the code" : "Sign in"}</h2>
            {!sent ? (
              <>
                <label htmlFor="email">Your work email</label>
                <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                <p className="muted small">We'll email you a six-digit code. There's no password to remember.</p>
              </>
            ) : (
              <>
                <p className="muted">{sent}</p>
                <label htmlFor="code">Six-digit code</label>
                <input id="code" inputMode="numeric" autoComplete="one-time-code" required pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
              </>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" busy={busy === "code" || busy === "verify"}>
              {sent ? "Sign in" : "Email me a code"}
            </Button>
            {sent && (
              <Button variant="link" onClick={() => (setSent(null), setCode(""))}>
                Use a different email
              </Button>
            )}
          </form>
        )}
        {error && !showEmail && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {boot.brand.powered && <p className="powered">Powered by Suvriti</p>}
    </div>
  );
}
