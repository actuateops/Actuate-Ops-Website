// A Tally import file (XML) for a month's purchase or sales register:
// one accounting voucher per bill. In Tally, debits are negative with
// ISDEEMEDPOSITIVE Yes and credits positive with ISDEEMEDPOSITIVE No. Ledger
// names must match the ones in the client's Tally company (set them in
// Settings); party ledgers are created in Tally if they're missing.

export interface TallyLedgers {
  purchase: string;
  sales: string;
  inputCgst: string;
  inputSgst: string;
  inputIgst: string;
  outputCgst: string;
  outputSgst: string;
  outputIgst: string;
  cess: string;
}

export const DEFAULT_LEDGERS: TallyLedgers = {
  purchase: "Purchase Accounts",
  sales: "Sales Accounts",
  inputCgst: "Input CGST",
  inputSgst: "Input SGST",
  inputIgst: "Input IGST",
  outputCgst: "Output CGST",
  outputSgst: "Output SGST",
  outputIgst: "Output IGST",
  cess: "GST Cess",
};

export interface TallyVoucher {
  date: string;
  number: string;
  party: string;
  gstin: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  total: number;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const amt = (paise: number) => (paise / 100).toFixed(2);

function entry(ledger: string, paise: number, debit: boolean): string {
  return `      <ALLLEDGERENTRIES.LIST>
       <LEDGERNAME>${esc(ledger)}</LEDGERNAME>
       <ISDEEMEDPOSITIVE>${debit ? "Yes" : "No"}</ISDEEMEDPOSITIVE>
       <AMOUNT>${debit ? "-" : ""}${amt(Math.abs(paise))}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>`;
}

export function tallyXml(o: { company: string; kind: "purchase" | "sales"; vouchers: TallyVoucher[]; ledgers?: Partial<TallyLedgers> }): string {
  const L = { ...DEFAULT_LEDGERS, ...o.ledgers };
  const purchase = o.kind === "purchase";
  const vouchers = o.vouchers.map((v) => {
    const lines = [
      // The party: credited on a purchase, debited on a sale.
      entry(v.party, v.total, !purchase),
      entry(purchase ? L.purchase : L.sales, v.taxable, purchase),
      v.cgst ? entry(purchase ? L.inputCgst : L.outputCgst, v.cgst, purchase) : "",
      v.sgst ? entry(purchase ? L.inputSgst : L.outputSgst, v.sgst, purchase) : "",
      v.igst ? entry(purchase ? L.inputIgst : L.outputIgst, v.igst, purchase) : "",
      v.cess ? entry(L.cess, v.cess, purchase) : "",
    ].filter(Boolean);
    const type = purchase ? "Purchase" : "Sales";
    return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
     <VOUCHER VCHTYPE="${type}" ACTION="Create" OBJVIEW="Accounting Voucher View">
      <DATE>${v.date.replace(/-/g, "")}</DATE>
      <VOUCHERTYPENAME>${type}</VOUCHERTYPENAME>
      <VOUCHERNUMBER>${esc(v.number)}</VOUCHERNUMBER>
      <REFERENCE>${esc(v.number)}</REFERENCE>
      <PARTYLEDGERNAME>${esc(v.party)}</PARTYLEDGERNAME>
      <PARTYGSTIN>${esc(v.gstin)}</PARTYGSTIN>
      <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
${lines.join("\n")}
     </VOUCHER>
    </TALLYMESSAGE>`;
  });
  return `<ENVELOPE>
 <HEADER>
  <TALLYREQUEST>Import Data</TALLYREQUEST>
 </HEADER>
 <BODY>
  <IMPORTDATA>
   <REQUESTDESC>
    <REPORTNAME>Vouchers</REPORTNAME>
    <STATICVARIABLES>
     <SVCURRENTCOMPANY>${esc(o.company)}</SVCURRENTCOMPANY>
    </STATICVARIABLES>
   </REQUESTDESC>
   <REQUESTDATA>
${vouchers.join("\n")}
   </REQUESTDATA>
  </IMPORTDATA>
 </BODY>
</ENVELOPE>
`;
}

/** A CSV of the same register, for Excel. */
export function registerCsv(vouchers: TallyVoucher[]): string {
  const head = ["Date", "Invoice no.", "Party", "GSTIN", "Taxable", "CGST", "SGST", "IGST", "Cess", "Total"];
  const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const rows = vouchers.map((v) => [v.date, v.number, v.party, v.gstin, amt(v.taxable), amt(v.cgst), amt(v.sgst), amt(v.igst), amt(v.cess), amt(v.total)].map(cell).join(","));
  return `${head.join(",")}\n${rows.join("\n")}\n`;
}
