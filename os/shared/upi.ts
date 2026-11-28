// UPI payment links: any UPI app opens them with the payee, amount and note
// filled in, and the money goes straight to the client's own UPI ID. No
// payment gateway, so no fees; the payment is recorded by a person.

const VPA = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export const isValidVpa = (vpa: string) => VPA.test(vpa.trim());

export function upiLink(o: { vpa: string; name: string; amount?: number; note?: string; ref?: string }): string {
  const q = new URLSearchParams({ pa: o.vpa.trim(), pn: o.name.slice(0, 50), cu: "INR" });
  if (o.amount && o.amount > 0) q.set("am", (o.amount / 100).toFixed(2));
  if (o.note) q.set("tn", o.note.slice(0, 80));
  if (o.ref) q.set("tr", o.ref.slice(0, 35));
  return `upi://pay?${q.toString().replace(/\+/g, "%20")}`;
}
