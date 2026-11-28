// An invoice as the customer opens it from WhatsApp: pay by UPI, print or
// save as a PDF.

import { useParams } from "react-router";
import { Button } from "../../components/ui.tsx";
import { InvoicePaper, type InvoiceViewData } from "../shared/InvoicePaper.tsx";
import { PublicShell, PublicState, usePublic, type Face } from "./Shell.tsx";

export function InvoiceView() {
  const { token = "" } = useParams();
  const q = usePublic<InvoiceViewData & Face>(`/invoice/${token}`);
  if (!q.data) return <PublicState error={q.error} loading={q.isLoading} />;
  const v = q.data;
  return (
    <PublicShell face={v} title={v.invoice.data.number}>
      <div className="public__actions no-print">
        <Button icon="print" onClick={() => window.print()}>
          Print or save as PDF
        </Button>
      </div>
      <InvoicePaper v={v} logo={v.brand.logo ? "/api/brand/logo" : null} />
    </PublicShell>
  );
}
