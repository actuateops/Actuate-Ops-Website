// Checkout (`checkout`): name, mobile, email, the address and PIN (or the
// store to collect from), the PAN when the order is above ₹2 lakh (or how
// to buy in the studio without one), the seller and the policies, a
// consent tick and "Pay ₹X". A 409 brings back the new quote (the price
// changed, or a piece went) to confirm. Then the payment step, and on
// success the order's own page (/p/shop/<token>).

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import type { ShopCheckoutResponse, ShopInfo, ShopOrderStatus } from "../../../../../shared/products/jewellery/shop.ts";
import { Fine, FormProblem, formError, Honeypot, NamePhone, type FormError } from "../../../../site/cards/forms.tsx";
import { Icon } from "../../../../site/icons.tsx";
import { Btn, Field, KV, Widget } from "../../../../site/kit.tsx";
import type { Screen, ScreenProps, SiteData } from "../../../../site/registry.ts";
import { Rule } from "../parts.tsx";
import { placeOrder, useBag, useQuote } from "./api.ts";
import { BagLine, DeliveryChoice, Totals } from "./cart.tsx";
import { isMobile, panProblem, quoteBody } from "./logic.ts";
import { ContactActions } from "./parts.tsx";
import { orderPageHref, PaymentStep } from "./payment.tsx";
import { ShopGate } from "./screens.tsx";

/** The look's address params (?clean, ?theme=) to carry to the order's page. */
const keepOf = (x: SiteData) => {
  const h = x.href("");
  const i = h.indexOf("?");
  return i >= 0 ? h.slice(i) : "";
};

/** The seller, the grievance officer and the policies in full: shown at checkout, as the law asks. */
export function SellerAndPolicies({ info }: { info: ShopInfo }) {
  const s = info.seller;
  return (
    <div className="sp-seller">
      <p className="filters__k mono">Sold by</p>
      <KV items={([["Seller", s.name], ["Address", s.address], ["GSTIN", s.gstin], ["Phone", s.phone], ["Email", s.email]] as [string, string][]).filter(([, v]) => v)} />
      <Rule icon="info">{info.grievance.text}</Rule>
      <details className="more">
        <summary>Returns policy</summary>
        <p className="sp-policy__text">{info.policies.returns}</p>
      </details>
      <details className="more">
        <summary>Shipping policy</summary>
        <p className="sp-policy__text">{info.policies.shipping}</p>
      </details>
    </div>
  );
}

function Checkout({ x, info }: { x: SiteData; info: ShopInfo }) {
  const qc = useQueryClient();
  const bag = useBag();
  const q = useQuote(bag.bag);
  const quote = q.data;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [pan, setPan] = useState("");
  const [agree, setAgree] = useState(false);
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [changed, setChanged] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [placed, setPlaced] = useState<ShopCheckoutResponse | null>(null);

  const done = (o: ShopOrderStatus) => {
    if (placed && o.status !== "pending_payment") location.assign(orderPageHref(placed.token, keepOf(x)));
  };

  if (placed)
    return (
      <div className="grid grid--flow sp-grid">
        <Widget id="pay" span={7} hue="a" icon="lock" title={`Pay for order ${placed.number}`} desc={`Your pieces are held for you for ${info.hold_minutes} minutes while you pay.`}>
          <PaymentStep token={placed.token} start={placed.payment} brand={x.site.brand.colour} onDone={done} />
          <p className="w__fine">
            Your order's page has where it is from now on, and we send updates on WhatsApp.{" "}
            <a href={orderPageHref(placed.token, keepOf(x))}>Open your order's page</a>
          </p>
        </Widget>
        <Widget id="pay-what" span={5} icon="gem" title="Your order">
          <ul className="sp-lines sp-lines--plain">
            {placed.order.lines.map((l) => (
              <li key={l.piece_id} className="sp-mini">
                <span>{l.name}</span>
                <b>{l.price.label}</b>
              </li>
            ))}
          </ul>
          <p className="calc__total">
            <span>Total</span>
            <b>{placed.order.total.label}</b>
          </p>
        </Widget>
      </div>
    );

  if (!bag.count)
    return (
      <div className="grid grid--flow">
        <Widget
          id="checkout-empty"
          hue="a"
          icon="gem"
          span={8}
          title="Nothing to check out yet"
          desc="Your bag is empty. Add pieces from the shop first: each is priced exactly at today's rate."
          foot={
            <Btn variant="primary" size="sm" to={x.href("shop")} iconEnd="arrow">
              Open the shop
            </Btn>
          }
        />
      </div>
    );

  const ship = bag.bag.delivery === "ship";
  const panNeeded = !!quote?.pan.needed;
  const panErr = panProblem(pan, panNeeded);
  const fieldErr = (f: string) => (error?.field === f ? error.text : null);
  const submit = async () => {
    setError(null);
    if (!quote?.ok) return setError({ field: null, text: quote?.problems[0] ?? "The bag can't be bought as it is. Go back to your bag to see why." });
    if (name.trim().length < 2) return setError({ field: "name", text: "Enter your name." });
    if (!isMobile(phone)) return setError({ field: "phone", text: "Enter your 10-digit mobile number: the order's updates come on WhatsApp." });
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError({ field: "email", text: "That email doesn't look right." });
    if (ship && address.trim().length < 10) return setError({ field: "address", text: "Enter the full address: house, street, area and city." });
    if (panErr) return setError({ field: "pan", text: panErr });
    if (!agree) return setError({ field: "agree", text: "Tick to say you've read the return and shipping policies." });
    setSending(true);
    try {
      const out = await placeOrder({
        ...quoteBody(bag.bag),
        name: name.trim(),
        phone: phone.trim(),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(ship ? { address: address.trim() } : {}),
        ...(panNeeded ? { pan: pan.trim().toUpperCase() } : {}),
        agree: true,
        expected_total: quote.total.amount,
        website: hp,
      });
      if (out.ok) {
        bag.clear();
        setPlaced(out.res);
      } else {
        // The Worker's new quote replaces the old one: the buyer sees it, then pays again.
        qc.setQueryData(["shop", "quote", quoteBody(bag.bag)], out.problem.quote);
        setChanged(out.problem.code === "price_changed" ? `${out.problem.error} The new total is ${out.problem.quote.total.label}: check it below, then pay.` : out.problem.error);
      }
    } catch (e) {
      setError(formError(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid--flow sp-grid">
      <Widget id="checkout-form" span={7} icon="user" title="Your details" desc="Updates on the order come on WhatsApp to this number.">
        <form
          className="sp-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <NamePhone name={name} phone={phone} setName={setName} setPhone={setPhone} error={error} />
          <Field label="Email, for the bill (optional)" error={fieldErr("email")}>
            {(id, d) => <input className="input" id={id} type="email" autoComplete="email" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby={d} aria-invalid={!!fieldErr("email") || undefined} />}
          </Field>
          <DeliveryChoice info={info} bag={bag} quote={quote} />
          {ship && (
            <Field label="Delivery address" hint="House or flat, street, area and city. The PIN code is above." error={fieldErr("address")}>
              {(id, d) => <textarea className="input sp-address" id={id} rows={3} autoComplete="street-address" maxLength={400} value={address} onChange={(e) => setAddress(e.target.value)} aria-describedby={d} aria-invalid={!!fieldErr("address") || undefined} />}
            </Field>
          )}
          {panNeeded && (
            <div className="sp-pan inner">
              <Field label="Your PAN" hint="Needed by law on orders above ₹2 lakh. Five letters, four digits and a letter." error={fieldErr("pan") ?? (pan.length >= 10 ? panErr : null)}>
                {(id, d) => <input className="input input--mono" id={id} autoComplete="off" autoCapitalize="characters" maxLength={10} placeholder="ABCDE1234F" value={pan} onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} aria-describedby={d} aria-invalid={!!fieldErr("pan") || undefined} />}
              </Field>
              <p className="w__fine">No PAN? You can still buy it in the studio with Form 60. Call or visit us.</p>
              <ContactActions x={x} />
            </div>
          )}
          <label className="sp-agree">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} aria-invalid={!!fieldErr("agree") || undefined} aria-describedby="agree-err" />
            <span>I've read the returns and shipping policies, shown with your order, and agree to buy on these terms.</span>
          </label>
          {fieldErr("agree") && (
            <p className="field__err" id="agree-err">
              {fieldErr("agree")}
            </p>
          )}
          <Honeypot value={hp} onChange={setHp} />
          {changed && (
            <p className="sp-changed" role="alert">
              <Icon name="alert" />
              <span>{changed}</span>
            </p>
          )}
          <FormProblem error={error && ["email", "address", "pan", "agree"].includes(error.field ?? "") ? null : error} />
          <Btn type="submit" variant="primary" block busy={sending} disabled={!quote?.ok} icon="lock" aria-describedby="pay-next">
            {quote ? `Pay ${quote.total.label}` : "Pay"}
          </Btn>
          <p className="w__fine" id="pay-next">
            {info.payment.text} The pieces are held for you for {info.hold_minutes} minutes while you pay.
          </p>
          <Fine icon="lock">Only the studio sees your details, to send and bill the order.</Fine>
        </form>
      </Widget>
      <Widget id="checkout-summary" span={5} hue="a" icon="wallet" title="Your order" meta={<Link to={x.href("cart")}>Change the bag</Link>}>
        {quote ? (
          <>
            <ul className="sp-lines sp-lines--plain">
              {quote.lines.map((l, i) => (
                <BagLine key={l.piece_id} x={x} l={l} i={i} />
              ))}
            </ul>
            <Totals quote={quote} stale={q.isFetching} />
          </>
        ) : (
          <div className="calc calc--wait" aria-hidden="true" />
        )}
        <SellerAndPolicies info={info} />
      </Widget>
    </div>
  );
}

function CheckoutBody(x: ScreenProps) {
  return <ShopGate x={x} wait="Opening the checkout">{(info) => (info.selling ? <Checkout x={x} info={info} /> : <NotSelling x={x} info={info} />)}</ShopGate>;
}

function NotSelling({ x, info }: { x: SiteData; info: ShopInfo }) {
  return (
    <div className="grid grid--flow">
      <Widget id="checkout-off" hue="a" icon="info" span={8} title="Orders aren't taken online just now" desc={info.message}>
        <ContactActions x={x} />
      </Widget>
    </div>
  );
}

export const checkoutScreen: Screen = {
  path: "checkout",
  nav: "shop",
  grid: "flow",
  title: () => "Check out",
  head: (x) => ({
    kicker: (
      <Link className="sp-back" to={x.href("cart")}>
        <Icon name="back" />
        Back to your bag
      </Link>
    ),
    title: "Check out",
    lede: "Your details, then the payment.",
  }),
  body: CheckoutBody,
};
