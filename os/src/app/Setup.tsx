// First sign-in on a new install: the business's details, its brand, then
// the records that make the product useful on day one. Each step saves on
// its own, so leaving halfway loses nothing.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet } from "react-router";
import { post, upload } from "../lib/api.ts";
import { Button, ButtonLink, Note } from "../components/ui.tsx";
import { Icon } from "../components/Icons.tsx";
import { BOOT_KEY, useBoot, useIsAdmin, useProduct } from "./boot.tsx";
import { BrandMark } from "./Layout.tsx";

const COLOURS = ["#0f766e", "#1d4ed8", "#be185d", "#7c3aed", "#c2410c", "#15803d", "#0e7490", "#b91c1c", "#334155", "#a16207"];
/** The step survives a trip to Settings or Import and back. */
const STEP_KEY = "os-setup-step";

/** Settings and Import, opened from set-up before it's finished, with a way back. */
export function SetupFrame() {
  const boot = useBoot();
  return (
    <div className="setup-frame">
      <header className="setup-frame__bar">
        <span className="setup-frame__brand">
          <BrandMark size={28} />
          <span>{boot.brand.name}</span>
        </span>
        <ButtonLink to="/" icon="chevronLeft">
          Back to set-up
        </ButtonLink>
      </header>
      <main id="main" className="page">
        <Outlet />
      </main>
    </div>
  );
}

export function Setup() {
  const boot = useBoot();
  const p = useProduct();
  const admin = useIsAdmin();
  const qc = useQueryClient();
  const [step, setStepNow] = useState(() => Math.min(3, Math.max(0, Number(sessionStorage.getItem(STEP_KEY)) || 0)));
  const setStep = (n: number) => {
    setStepNow(n);
    sessionStorage.setItem(STEP_KEY, String(n));
  };
  const [biz, setBiz] = useState({ ...boot.business });
  const [brand, setBrand] = useState({ ...boot.brand });
  // A new owner's name starts as the front of their email: ask for the real one.
  const [myName, setMyName] = useState(() => (boot.me && boot.me.name !== boot.me.email.split("@")[0] ? boot.me.name : ""));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!admin)
    return (
      <div className="signin">
        <div className="signin__card">
          <BrandMark size={52} />
          <h1 tabIndex={-1}>Set-up isn't finished yet</h1>
          <p>The owner is still setting up {boot.brand.name}. You'll be able to start once they're done.</p>
        </div>
      </div>
    );

  const steps = ["Your business", "Your brand", "Your records", "Your team"];
  const save = async (data: Record<string, unknown>, next: number) => {
    setBusy(true);
    setError(null);
    try {
      await post("/admin/setup", data);
      // Fresh details everywhere: the new colour shows at once, and coming
      // back to an earlier step shows what was saved.
      await qc.invalidateQueries({ queryKey: BOOT_KEY });
      if (data.done) sessionStorage.removeItem(STEP_KEY);
      else setStep(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };
  const records: Record<string, { text: string; links: [string, string][] }> = {
    dental: { text: "Add your dentists, chairs and treatment prices, then import your patients from Excel or a CSV file.", links: [["/settings/clinic", "Dentists, chairs and prices"], ["/import/patient", "Import patients"]] },
    ca: { text: "Import your clients from Excel or a CSV file with their PAN, GSTINs and services. Due dates for the next three months are added for each one.", links: [["/import/client", "Import clients"]] },
    events: { text: "Add your price list and your vendors. Both can be imported from Excel or a CSV file.", links: [["/import/package", "Import the price list"], ["/import/vendor", "Import vendors"]] },
  };
  const field = (k: keyof typeof biz, label: string, hint?: string, type = "text") => (
    <div className="field">
      <label htmlFor={`b-${k}`} className="field__label">
        {label}
      </label>
      <input id={`b-${k}`} type={type} value={biz[k]} onChange={(e) => setBiz({ ...biz, [k]: e.target.value })} />
      {hint && <p className="field__hint">{hint}</p>}
    </div>
  );

  return (
    <div className="setup">
      <header className="setup__head">
        <BrandMark size={40} />
        <div>
          <h1 tabIndex={-1}>Set up {p.name}</h1>
          <p className="muted">Four short steps. Each one saves as you go, and everything can be changed later in Settings.</p>
        </div>
      </header>
      <ol className="steps" aria-label="Set-up steps">
        {steps.map((s, i) => (
          <li key={s} data-state={i < step ? "done" : i === step ? "now" : "next"} aria-current={i === step ? "step" : undefined}>
            <span className="steps__n">{i < step ? <Icon name="check" /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      <section className="card setup__body" data-pad>
        {step === 0 && (
          <>
            <h2>Your business</h2>
            <p className="muted">These appear on invoices, receipts and messages.</p>
            <div className="form-grid">
              {field("legal_name", "Legal name", "As registered, e.g. for GST.")}
              {field("phone", "Phone", "Your WhatsApp business number, if it's the same.", "tel")}
              {field("email", "Email", undefined, "email")}
              {field("city", "City")}
              <div className="field" data-wide>
                <label htmlFor="b-address" className="field__label">
                  Address
                </label>
                <textarea id="b-address" rows={2} value={biz.address} onChange={(e) => setBiz({ ...biz, address: e.target.value })} />
              </div>
              {field("gstin", "GSTIN", "Leave blank if you're not registered for GST.")}
              {field("upi", "UPI ID", "Payment links on your invoices pay this UPI ID directly, with no gateway fees.")}
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h2>Your brand</h2>
            <p className="muted">Your team, and everyone you send a link to, sees your name and colour, not ours.</p>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="br-name" className="field__label">
                  Name people know you by
                </label>
                <input id="br-name" value={brand.name} onChange={(e) => setBrand({ ...brand, name: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="br-short" className="field__label">
                  Short name
                </label>
                <input id="br-short" value={brand.short} onChange={(e) => setBrand({ ...brand, short: e.target.value })} />
                <p className="field__hint">For the menu and the browser tab.</p>
              </div>
              <div className="field" data-wide>
                <span className="field__label">Colour</span>
                <div className="swatches" role="radiogroup" aria-label="Brand colour">
                  {COLOURS.map((c) => (
                    <button key={c} type="button" role="radio" aria-checked={brand.colour === c} aria-label={c} className="swatch-btn" style={{ background: c }} onClick={() => setBrand({ ...brand, colour: c })} />
                  ))}
                  <input type="color" aria-label="Another colour" value={brand.colour} onChange={(e) => setBrand({ ...brand, colour: e.target.value })} />
                </div>
              </div>
              <div className="field" data-wide>
                <label htmlFor="br-logo" className="field__label">
                  Logo (optional)
                </label>
                <input
                  id="br-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const form = new FormData();
                    form.append("file", f);
                    form.append("entity", "brand");
                    try {
                      const r = await upload<{ id: string }>("/files", form);
                      setBrand({ ...brand, logo: r.id });
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Couldn't upload the logo.");
                    }
                  }}
                />
                <p className="field__hint">A square PNG or JPG works best. Without one, your initials are used.</p>
              </div>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h2>Your records</h2>
            <p>{records[p.id]!.text}</p>
            <ul className="link-list">
              {records[p.id]!.links.map(([to, label]) => (
                <li key={to}>
                  <Link to={to}>
                    {label}
                    <Icon name="arrowRight" />
                  </Link>
                </li>
              ))}
            </ul>
            <Note>Do it now or after set-up: set-up doesn't wait for it. "Back to set-up" brings you back to this step.</Note>
          </>
        )}
        {step === 3 && (
          <>
            <h2>Your team</h2>
            <div className="field setup__me">
              <label htmlFor="me-name" className="field__label">
                Your name
              </label>
              <input id="me-name" value={myName} autoComplete="name" aria-describedby="me-name-hint" onChange={(e) => setMyName(e.target.value)} />
              <p id="me-name-hint" className="field__hint">
                As your team will see it, e.g. on the work you approve. Signed in as {boot.me?.email}.
              </p>
            </div>
            <p>Then add the people who'll use {p.name} and choose each one's role. They sign in with a code sent to their email.</p>
            <ul className="role-list">
              {p.roles.map((r) => (
                <li key={r.id}>
                  <strong>{r.label}:</strong> {r.about}
                </li>
              ))}
            </ul>
            <ul className="link-list">
              <li>
                <Link to="/settings/team">
                  Add people to the team
                  <Icon name="arrowRight" />
                </Link>
              </li>
            </ul>
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="setup__actions">
          {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
          {step === 0 && (
            <Button variant="primary" busy={busy} onClick={() => void save({ business: biz }, 1)}>
              Save and continue
            </Button>
          )}
          {step === 1 && (
            <Button variant="primary" busy={busy} onClick={() => void save({ brand }, 2)}>
              Save and continue
            </Button>
          )}
          {step === 2 && (
            <Button variant="primary" onClick={() => setStep(3)}>
              Continue
            </Button>
          )}
          {step === 3 && (
            <Button variant="primary" busy={busy} onClick={() => void save({ ...(myName.trim() ? { me: { name: myName } } : {}), done: true }, 4)}>
              Finish set-up and open {p.name}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
