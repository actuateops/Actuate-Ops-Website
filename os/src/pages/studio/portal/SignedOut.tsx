// Signed out, or a link that stopped working: a plain explanation, and
// "Email me a new link". The answer is the same whether or not the email is
// known; a demo shows the new link straight away, so it can be tried.
import { useEffect, useId, useState, type FormEvent } from "react";
import { phone } from "../../../../shared/format.ts";
import { themeVars } from "../../../app/boot.tsx";
import { Avatar, brandLetters, Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { usePublic, type Face } from "../../public/Shell.tsx";
import { portalPost } from "./api.ts";
import "../ui/index.ts";
import "./portal.css";
export type SignedOutWhy = "left" | "signed_out" | "expired" | "stopped" | "preview" | "error";
const WORDS: Record<SignedOutWhy, { title: string; text: string }> = {
  left: { title: "You've signed out", text: "This device is signed out of your client portal. To come back, open the newest link we sent you, or ask for a new one below." },
  signed_out: { title: "Sign in to your client portal", text: "This device isn't signed in. Your portal opens from the private link we send you. If you can't find it, or it has stopped working, ask for a new one below." },
  expired: { title: "This link has expired", text: "Portal links work for 14 days, to keep your work private. Ask for a new one below and we'll send it to you." },
  stopped: { title: "This link doesn't work any more", text: "It may have been replaced by a newer link, or your access may have been stopped. Ask for a new one below. If you think you should still have access, contact us." },
  preview: { title: "This preview can't open", text: "" },
  error: { title: "The portal couldn't open", text: "Something went wrong on our side. Try again in a moment." },
};
export function SignedOut({ why, message }: { why: SignedOutWhy; message?: string }) {
  const face = usePublic<Face>("/brand");
  const brand = face.data?.brand;
  const business = face.data?.business;
  useEffect(() => {
    if (brand) for (const [k, v] of Object.entries(themeVars(brand.colour))) document.documentElement.style.setProperty(k, v);
    document.title = `${WORDS[why].title}${brand ? ` · ${brand.name}` : ""}`;
  }, [brand, why]);
  const words = WORDS[why];
  return (
    <div className="portal pt-bare">
      <main className="pt-bare__main">
        <div className="pt-gate">
          {brand && (
            <div className="pt-brand pt-gate__brand">
              {brand.logo ? <img src="/api/brand/logo" alt="" width={40} height={40} className="pt-brand__logo" /> : <Avatar name={brand.short || brand.name} letters={brandLetters(brand)} colour="var(--brand)" size={40} />}
              <div className="pt-brand__words">
                <strong>{brand.name}</strong>
                <span>Client portal</span>
              </div>
            </div>
          )}
          <span className="pt-gate__icon" aria-hidden="true">
            <Icon name={why === "left" ? "check" : why === "expired" ? "clock" : "key"} />
          </span>
          <h1 tabIndex={-1}>{words.title}</h1>
          <p className="pt-lead">{why === "preview" ? message || "Sign in to Studio OS again, then open View as client from the contact." : why === "error" && message ? message : words.text}</p>
          {why !== "preview" && why !== "error" && <AskForLink />}
          {why === "preview" && (
            <a className="btn" data-variant="primary" href="/">
              <span className="btn__label">Open Studio OS</span>
            </a>
          )}
          <p className="pt-gate__note">
            <Icon name="key" /> Only people we've invited can open this portal. There's no password: each person gets their own link.
          </p>
          {business && (business.email || business.phone) && (
            <p className="pt-gate__contact">
              Need help? {[business.email, business.phone && phone(business.phone)].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
function AskForLink() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ message: string; link?: string } | null>(null);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setDone(await portalPost<{ message: string; link?: string }>("/link", { email }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't ask for a link. Try again.");
    } finally {
      setBusy(false);
    }
  };
  if (done)
    return (
      <div className="pt-gate__done" role="status">
        <p>
          <Icon name="send" /> {done.message}
        </p>
        {done.link && (
          <p className="pt-gate__demo">
            This is a demo, so nothing is emailed: <a href={new URL(done.link, location.origin).pathname}>open the new link</a>.
          </p>
        )}
      </div>
    );
  return (
    <form className="pt-gate__form" onSubmit={(e) => void send(e)} noValidate>
      <label htmlFor={`${id}-email`} className="field__label">
        Your email address
      </label>
      <div className="pt-gate__row">
        <input id={`${id}-email`} className="input" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby={`${id}-why`} aria-invalid={error ? true : undefined} />
        <Button type="submit" variant="primary" icon="send" busy={busy}>
          Email me a new link
        </Button>
      </div>
      <p id={`${id}-why`} className="pt-hint">
        Use the address we know you by. If it can use the portal, a new link is on its way; it works for 14 days.
      </p>
      {error && (
        <p className="pt-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
