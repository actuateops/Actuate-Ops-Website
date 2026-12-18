// Settings → Online shop (key "jewellery_shop"): selling online on or off,
// the payment gateway's state (Razorpay's keys are Worker secrets, never
// typed here) and the webhook address to give Razorpay, delivery and its
// charge, where it delivers, collection from the store, how long pieces are
// held while a buyer pays, the return and exchange windows, the policies,
// the grievance officer, and how many pieces are on the shop.
import { useId, useState } from "react";
import { Link } from "react-router";
import { plural } from "../../../../../shared/format.ts";
import type { ShopSettings, ShopSetup } from "../../../../../shared/products/jewellery/shop.ts";
import { useApi } from "../../../../lib/data.ts";
import { MoneyInput } from "../../../../components/fields.tsx";
import { Badge, Button, CopyButton, ErrorNote, Loading, Note, Segmented } from "../../../../components/ui.tsx";
import { Section, Text, Toggle, useSaveSetting, type SettingsData } from "../../../shared/settings-kit.tsx";
import { NumInput } from "../../common.tsx";
import "../../jewellery.css";
import "./shop.css";

export function ShopSettingsTab({ d }: { d: SettingsData }) {
  const on = !d.modules || d.modules.includes("shop");
  const initial = d.jewellery_shop as ShopSettings | null | undefined;
  if (!initial) return <Note tone="warn">The online shop's settings couldn't be read. Reload the page.</Note>;
  return (
    <>
      {!on && (
        <Note tone="warn" icon="settings">
          The online shop is switched off, so the website doesn't show it. These settings are kept for when it's back on: switch it on in <Link to="/settings/modules">Settings, Modules</Link>.
        </Note>
      )}
      <ShopForm initial={initial} on={on} />
    </>
  );
}

function ShopForm({ initial, on }: { initial: ShopSettings; on: boolean }) {
  const id = useId();
  const [s, setS] = useState<ShopSettings>(initial);
  const [pins, setPins] = useState(initial.delivery_pins.join(", "));
  const save = useSaveSetting("jewellery_shop");
  const set = <K extends keyof ShopSettings>(k: K, v: ShopSettings[K]) => setS((cur) => ({ ...cur, [k]: v }));
  const setup = useApi<ShopSetup>(on ? "/jewellery/shop/setup" : null);
  return (
    <div className="jw-stack">
      <Section title="Selling online" sub="Whether customers can buy and pay on the website. Off, the pieces still show there with a line asking people to call or visit to buy.">
        <Toggle label="Take orders and payments on the website" checked={s.selling} onChange={(v) => set("selling", v)} hint="Turn it off for a day you can't send orders, or while you check the shop's pieces." />
      </Section>
      <Section title="Payments" sub="How the website takes payments. Nothing here can be changed on this page.">
        {setup.isLoading ? (
          <Loading />
        ) : setup.error || !setup.data ? (
          on ? <ErrorNote error={setup.error} retry={() => void setup.refetch()} /> : <p className="muted">Shown when the online shop is switched on.</p>
        ) : (
          <div className="jw-stack">
            <p className="sh-gateway">
              {setup.data.gateway === "razorpay" ? <Badge tone="good">Razorpay connected</Badge> : <Badge tone="warn">Test payments (no Razorpay keys set)</Badge>}
              <span>{setup.data.gateway === "razorpay" ? (setup.data.webhook_ready ? "Real payments, confirmed by Razorpay's webhook as well as the checkout." : "Real payments. The webhook secret isn't set yet, so Razorpay's events aren't accepted: only the checkout confirms a payment.") : "Buyers see a clearly marked test step instead of paying, and no money moves."}</span>
            </p>
            <p className="muted small">Razorpay's keys are set as secrets on this install's Worker by Actuate Ops, never typed here, so they can't be seen or copied from the app. Ask Actuate Ops to connect your Razorpay account.</p>
            <p className="link-line sh-gateway">
              <span className="muted small">Webhook address to give Razorpay:</span> <code>{setup.data.webhook_url}</code>
              <CopyButton value={setup.data.webhook_url} label="Copy the webhook address" />
            </p>
            <p className="muted small">In Razorpay's dashboard, add it under Webhooks with the events payment.captured, order.paid and payment.failed.</p>
          </div>
        )}
      </Section>
      <Section title="Pieces on the shop" sub="Which pieces customers can buy online.">
        {setup.data ? (
          <p>
            <strong>{plural(setup.data.pieces.on_shop, "piece")}</strong> {setup.data.pieces.on_shop === 1 ? "is" : "are"} on the shop, {setup.data.pieces.for_sale} of them free to buy now (the rest are held for a buyer).
          </p>
        ) : null}
        <p className="muted small">
          To add a piece, open it in the <Link to="/catalogue">Catalogue</Link>, change its details and switch on "Sell in the online shop". It needs to be shown on the website too. It's priced at today's rate like every other piece.
        </p>
      </Section>
      <Section title="Delivery" sub="What delivery costs the buyer and where you send orders. Every parcel is insured, tracked and signed for.">
        <div className="form-grid">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-dc`}>
              Delivery charge, before GST
            </label>
            <MoneyInput id={`${id}-dc`} value={s.delivery_charge} onChange={(v) => set("delivery_charge", v ?? 0)} describedBy={`${id}-dc-h`} />
            <p className="field__hint" id={`${id}-dc-h`}>
              0 for free delivery on every order.
            </p>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-fa`}>
              Free delivery on orders of
            </label>
            <MoneyInput id={`${id}-fa`} value={s.free_delivery_above} onChange={(v) => set("free_delivery_above", v || null)} describedBy={`${id}-fa-h`} />
            <p className="field__hint" id={`${id}-fa-h`}>
              Or more, with GST. Leave empty to charge on every order.
            </p>
          </div>
          <Text label="The line about insured delivery" value={s.insured_note} onChange={(v) => set("insured_note", v)} wide hint="Shown on every piece and at checkout." />
          <div className="field" data-wide>
            <span className="field__label">Where you deliver</span>
            <Segmented
              label="Where you deliver"
              value={s.delivery_area}
              onChange={(v) => set("delivery_area", v)}
              options={[
                { value: "india", label: "Anywhere in India" },
                { value: "pins", label: "Only some PIN codes" },
              ]}
            />
          </div>
          {s.delivery_area === "pins" && <Text label="PIN codes you deliver to" value={pins} onChange={setPins} wide placeholder="500, 501, 502034" hint="Separated by commas. A PIN code's first digits cover every PIN code starting with them: 500 is all of Hyderabad's 500 codes." />}
        </div>
      </Section>
      <Section title="Collecting from the store" sub="Whether a buyer can choose to collect instead of having it delivered. With more than one store, they choose from the stores marked for collection.">
        <Toggle label="Let buyers collect from the store" checked={s.pickup} onChange={(v) => set("pickup", v)} hint="They're told on WhatsApp when it's ready, and show a photo ID when they collect it." />
      </Section>
      <Section title="Holding pieces while a buyer pays" sub="A piece in someone's checkout is held for them so no one else can buy it. If they haven't paid in time, the order is cancelled and the piece goes back on sale.">
        <div className="form-grid">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-hm`}>
              Hold for
            </label>
            <NumInput id={`${id}-hm`} value={s.hold_minutes} onChange={(v) => set("hold_minutes", v ?? 15)} suffix="minutes" describedBy={`${id}-hm-h`} />
            <p className="field__hint" id={`${id}-hm-h`}>
              5 to 60 minutes. 15 is usual.
            </p>
          </div>
        </div>
      </Section>
      <Section title="Returns and exchanges" sub="How long after delivery or collection a buyer can ask, on their own page, to return a piece for a refund or exchange it. 0 for none.">
        <div className="form-grid">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-rd`}>
              Returns within
            </label>
            <NumInput id={`${id}-rd`} value={s.return_days} onChange={(v) => set("return_days", v ?? 0)} suffix="days" />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-ed`}>
              Exchanges within
            </label>
            <NumInput id={`${id}-ed`} value={s.exchange_days} onChange={(v) => set("exchange_days", v ?? 0)} suffix="days" />
          </div>
        </div>
      </Section>
      <Section title="Policies" sub="Shown on the website, linked at checkout, where buyers tick that they've read them. Check them with your lawyer.">
        <div className="form-grid sh-policy">
          <Text label="Returns and exchanges policy" type="textarea" wide value={s.return_policy} onChange={(v) => set("return_policy", v)} />
          <Text label="Shipping policy" type="textarea" wide value={s.shipping_policy} onChange={(v) => set("shipping_policy", v)} />
        </div>
      </Section>
      <Section title="Grievance officer" sub="Who customers can write to with a complaint about an online order, as the e-commerce rules require. Shown at checkout and on every order. Without a name, the business's own email and phone are shown.">
        <div className="form-grid">
          <Text label="Name" value={s.grievance.name} onChange={(v) => set("grievance", { ...s.grievance, name: v })} />
          <Text label="Email" type="email" value={s.grievance.email} onChange={(v) => set("grievance", { ...s.grievance, email: v })} />
          <Text label="Phone" type="tel" value={s.grievance.phone} onChange={(v) => set("grievance", { ...s.grievance, phone: v })} />
        </div>
      </Section>
      <div className="form-actions">
        <Button variant="primary" busy={save.pending} onClick={() => void save.save({ ...s, delivery_pins: pins }, "The online shop's settings are saved")}>
          Save the online shop's settings
        </Button>
      </div>
    </div>
  );
}
