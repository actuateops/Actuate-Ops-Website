// An invoice as the customer sees it, in the client's brand: the same for
// the team's view, the public link and the printout (or PDF).

import type { Brand, Business } from "../../../shared/api.ts";
import type { Rec } from "../../../shared/schema.ts";
import type { InvoiceTotals } from "../../../shared/invoice.ts";
import { formatDate } from "../../../shared/dates.ts";
import { money, phone } from "../../../shared/format.ts";
import { stateName, stateOfGstin } from "../../../shared/gst.ts";
import { entity } from "../../../shared/entities.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { Avatar, Badge, brandLetters, Status } from "../../components/ui.tsx";
import { Qr } from "../../lib/qr.tsx";

export interface InvoiceData {
  number: string;
  party_name: string;
  party_phone: string;
  party_gstin: string;
  party_address: string;
  date: string;
  due_date: string;
  items: { id: string; desc: string; hsn: string; qty: number; rate: number; tax: number | null }[];
  discount: number | null;
  inter_state: boolean;
  notes: string;
  paid: number | null;
  status: string;
}

export interface InvoiceViewData {
  invoice: Rec<InvoiceData>;
  totals: InvoiceTotals;
  due: number;
  words: string;
  payments: { id: string; receipt: string; date: string; amount: number; mode: string; reference: string }[];
  upi: string | null;
  brand: Brand;
  business: Partial<Business>;
}

const PAY_MODES = entity("payment")!.fields.find((f) => f.key === "mode")!.options;

export function docTitle(business: Partial<Business>, totals: InvoiceTotals): string {
  if (!business.gstin) return "Invoice";
  return totals.tax > 0 ? "Tax invoice" : "Bill of supply";
}

export function InvoicePaper({ v, logo }: { v: InvoiceViewData; logo?: string | null }) {
  const d = v.invoice.data;
  const t = v.totals;
  const statuses = entity("invoice")!.statuses;
  const place = stateOfGstin(d.party_gstin) ?? stateOfGstin(v.business.gstin);
  return (
    <article className="paper" aria-label={`${docTitle(v.business, t)} ${d.number || "draft"}`}>
      <header className="paper__head">
        <div className="paper__from">
          {logo ? <img src={logo} alt="" width={52} height={52} className="brand-mark--logo" /> : <Avatar name={v.brand.short || v.brand.name} letters={brandLetters(v.brand)} colour="var(--brand)" size={52} />}
          <div>
            <h2>{v.business.legal_name || v.brand.name}</h2>
            {v.business.address && <p className="muted small">{v.business.address}</p>}
            <p className="muted small">{[v.business.phone && phone(v.business.phone), v.business.email].filter(Boolean).join(" · ")}</p>
            {v.business.gstin && <p className="small">GSTIN {v.business.gstin}</p>}
          </div>
        </div>
        <div className="paper__doc">
          <h1>{docTitle(v.business, t)}</h1>
          <p className="num">
            <strong>{d.number || "Draft"}</strong>
          </p>
          <p className="muted small">Date {formatDate(d.date)}</p>
          {d.due_date && d.due_date !== d.date && <p className="muted small">Due by {formatDate(d.due_date)}</p>}
          <p style={{ marginBlockStart: 6 }}>{d.status === "draft" ? <Badge>Draft</Badge> : <Status options={statuses} value={d.status} />}</p>
        </div>
      </header>

      <div className="paper__parties">
        <div>
          <p className="paper__label">Billed to</p>
          <p>
            <strong>{d.party_name}</strong>
          </p>
          {d.party_address && <p className="small">{d.party_address}</p>}
          {d.party_phone && <p className="small">{phone(d.party_phone)}</p>}
          {d.party_gstin && <p className="small">GSTIN {d.party_gstin}</p>}
        </div>
        {v.business.gstin && place && (
          <div>
            <p className="paper__label">Place of supply</p>
            <p>
              {stateName(place)} ({place})
            </p>
          </div>
        )}
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              <th data-align="end">Qty</th>
              <th data-align="end">Rate</th>
              <th data-align="end">GST</th>
              <th data-align="end">Amount</th>
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={r.id ?? i}>
                <td>{i + 1}</td>
                <td>
                  {r.desc}
                  {r.hsn && <span className="muted small"> · HSN/SAC {r.hsn}</span>}
                </td>
                <td data-align="end" className="num">
                  {r.qty}
                </td>
                <td data-align="end" className="num">
                  {money(r.rate)}
                </td>
                <td data-align="end" className="num">
                  {r.tax ? `${r.tax}%` : "–"}
                </td>
                <td data-align="end" className="num">
                  {money(r.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="totals">
        <div>
          <span>Subtotal</span>
          <span>{money(t.subtotal)}</span>
        </div>
        {t.discount > 0 && (
          <div>
            <span>Discount</span>
            <span>−{money(t.discount)}</span>
          </div>
        )}
        {t.tax > 0 && (
          <div>
            <span>Taxable value</span>
            <span>{money(t.taxable)}</span>
          </div>
        )}
        {t.cgst > 0 && (
          <div>
            <span>CGST</span>
            <span>{money(t.cgst)}</span>
          </div>
        )}
        {t.sgst > 0 && (
          <div>
            <span>SGST</span>
            <span>{money(t.sgst)}</span>
          </div>
        )}
        {t.igst > 0 && (
          <div>
            <span>IGST</span>
            <span>{money(t.igst)}</span>
          </div>
        )}
        <div className="totals__grand">
          <span>Total</span>
          <span>{money(t.total)}</span>
        </div>
        {(d.paid ?? 0) > 0 && (
          <div>
            <span>Paid</span>
            <span>{money(d.paid)}</span>
          </div>
        )}
        {d.status !== "draft" && d.status !== "cancelled" && (
          <div>
            <strong>Balance due</strong>
            <strong>{money(v.due)}</strong>
          </div>
        )}
      </div>
      <p className="small">
        <span className="muted">In words: </span>
        {v.words} only.
      </p>

      {v.upi && v.due > 0 && (
        <section className="paper__pay" aria-label="Pay with UPI">
          <Qr value={v.upi} size={132} label={`UPI payment code for ${money(v.due)}`} />
          <div>
            <p className="paper__label">Pay with any UPI app</p>
            <p>
              Scan the code, or tap the button on your phone. It pays <strong>{money(v.due)}</strong> straight to {v.brand.name}.
            </p>
            <a className="btn no-print" data-variant="primary" href={v.upi}>
              <span className="btn__label">Pay {money(v.due)} with UPI</span>
            </a>
          </div>
        </section>
      )}

      {v.payments.length > 0 && (
        <section>
          <p className="paper__label">Payments received</p>
          <table>
            <tbody>
              {v.payments.map((p) => (
                <tr key={p.id}>
                  <td>{formatDate(p.date)}</td>
                  <td>
                    {p.receipt} · {optionLabel(PAY_MODES, p.mode)}
                    {p.reference && <span className="muted"> · ref {p.reference}</span>}
                  </td>
                  <td data-align="end" className="num">
                    {money(p.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {d.notes && (
        <section>
          <p className="paper__label">Notes</p>
          <p className="small" style={{ whiteSpace: "pre-wrap" }}>
            {d.notes}
          </p>
        </section>
      )}
      <footer className="paper__foot">
        <span>This is a computer-generated document and needs no signature.</span>
        {v.brand.powered && <span>Powered by Actuate Ops</span>}
      </footer>
    </article>
  );
}
