// Taking the payment, after checkout or from the order's page ("Pay now"):
// with Razorpay, its checkout script is loaded only on this step and opened
// with the order the Worker made, then the handler's response is verified
// by the Worker (POST …/razorpay); with no gateway keys, a clearly
// labelled test step that succeeds or fails on request. No card or bank
// details ever pass through this page.

import { useEffect, useRef, useState } from "react";
import type { ShopOrderStatus, ShopPaymentStart, ShopRazorpayStart, ShopRazorpayVerifyRequest } from "../../../../../shared/products/jewellery/shop.ts";
import { money } from "../../../../../shared/format.ts";
import { problem } from "../../../../site/api.ts";
import { Icon } from "../../../../site/icons.tsx";
import { Btn } from "../../../../site/kit.tsx";
import { testPay, verifyRazorpay } from "./api.ts";

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", cb: (r: { error?: { description?: string } }) => void) => void;
}
type RazorpayCtor = new (o: Record<string, unknown>) => RazorpayInstance;

const RAZORPAY_JS = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<RazorpayCtor> | null = null;

/** Razorpay Checkout's script, loaded once and only when a payment is taken. */
function razorpay(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  loading ??= new Promise<RazorpayCtor>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = RAZORPAY_JS;
    s.async = true;
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("no Razorpay")));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error("blocked"));
    };
    document.head.append(s);
  });
  return loading;
}

/** The order's own page, as a full page load (it's outside the website's screens). */
export function orderPageHref(token: string, keep = "") {
  return `/p/shop/${encodeURIComponent(token)}${keep}`;
}

export function PaymentStep({ token, start, brand, onDone }: { token: string; start: ShopPaymentStart; brand?: string; onDone: (o: ShopOrderStatus) => void }) {
  const [busy, setBusy] = useState<"paid" | "failed" | "open" | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const opened = useRef(false);

  const openRazorpay = async (s: ShopRazorpayStart) => {
    setBusy("open");
    setNote(null);
    try {
      const Rzp = await razorpay();
      const rzp = new Rzp({
        key: s.key_id,
        order_id: s.order_id,
        amount: s.amount,
        currency: s.currency,
        name: s.name,
        description: s.description,
        prefill: s.prefill,
        notes: s.notes,
        ...(brand ? { theme: { color: brand } } : {}),
        handler: async (r: ShopRazorpayVerifyRequest) => {
          setBusy("paid");
          setNote({ text: "Confirming your payment with the bank…", bad: false });
          try {
            onDone(await verifyRazorpay(token, { razorpay_order_id: r.razorpay_order_id, razorpay_payment_id: r.razorpay_payment_id, razorpay_signature: r.razorpay_signature }));
          } catch (e) {
            setNote({ text: problem(e), bad: true });
            setBusy(null);
          }
        },
        modal: {
          ondismiss: () => {
            setBusy(null);
            setNote({ text: "The payment window was closed before paying. Your pieces are still held for you for a little while: pay now, or from your order's page.", bad: false });
          },
        },
      });
      rzp.on("payment.failed", (r) => setNote({ text: `The payment didn't go through${r.error?.description ? `: ${r.error.description}` : ""}. Try again, or another way of paying.`, bad: true }));
      rzp.open();
    } catch {
      setBusy(null);
      setNote({ text: "The payment window couldn't open. Check your connection, or switch off anything that blocks scripts on this page, then try again.", bad: true });
    }
  };

  // Razorpay opens by itself the first time; afterwards with the button.
  useEffect(() => {
    if (start.gateway !== "razorpay" || opened.current) return;
    opened.current = true;
    void openRazorpay(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  if (start.gateway === "razorpay")
    return (
      <div className="sp-pay">
        <p className="sp-pay__amt">{money(start.amount)}</p>
        <p className="w__fine">{start.description}</p>
        <Btn variant="primary" block busy={busy === "open" || busy === "paid"} icon="lock" onClick={() => void openRazorpay(start)}>
          Pay {money(start.amount)} securely
        </Btn>
        <p className="w__fine">Razorpay takes the payment by UPI, card or net banking. We never see your card or bank details.</p>
        {note && (
          <p className={note.bad ? "form__err" : "sp-note"} role={note.bad ? "alert" : "status"}>
            {note.text}
          </p>
        )}
      </div>
    );

  const go = async (outcome: "paid" | "failed") => {
    setBusy(outcome);
    setNote(null);
    try {
      const o = await testPay(token, outcome);
      if (outcome === "failed" && o.status === "pending_payment") {
        setNote({ text: "The test payment failed, as asked. Your pieces are still held: try again with Pay (test).", bad: true });
        setBusy(null);
        return;
      }
      onDone(o);
    } catch (e) {
      setNote({ text: problem(e), bad: true });
      setBusy(null);
    }
  };
  return (
    <div className="sp-pay sp-pay--test">
      <p className="sp-test-tag mono">
        <Icon name="info" /> Test payment
      </p>
      <p className="sp-pay__t">{start.title}</p>
      <p className="w__fine">{start.text}</p>
      <p className="sp-pay__amt">{money(start.amount)}</p>
      <div className="sp-acts">
        {start.actions.map((a) => (
          <Btn key={a.outcome} variant={a.outcome === "paid" ? "primary" : "secondary"} busy={busy === a.outcome} disabled={busy !== null && busy !== a.outcome} onClick={() => void go(a.outcome)}>
            {a.label}
          </Btn>
        ))}
      </div>
      {note && (
        <p className={note.bad ? "form__err" : "sp-note"} role={note.bad ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </div>
  );
}
