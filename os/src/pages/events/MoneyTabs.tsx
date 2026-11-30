// Money's extra tabs on Event OS, beside Invoices and Payments received:
// what's been paid to vendors, and expenses (with adding one).

import { useState } from "react";
import { useBoot, useCan } from "../../app/boot.tsx";
import { Button, Empty } from "../../components/ui.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";

export function PayoutsTab() {
  return <EntityList entity="payout" statusFilter={false} empty={<Empty icon="store" title="No vendor payments yet">Record them from an event's Vendors tab.</Empty>} />;
}

export function ExpensesTab() {
  const boot = useBoot();
  const can = useCan();
  const [adding, setAdding] = useState(false);
  return (
    <>
      {can("billing", "edit") && (
        <div className="toolbar">
          <Button icon="plus" onClick={() => setAdding(true)}>
            Add an expense
          </Button>
        </div>
      )}
      <EntityList entity="expense" statusFilter={false} empty={<Empty icon="receipt" title="No expenses yet" />} />
      <RecordDialog entity="expense" open={adding} onClose={() => setAdding(false)} initial={{ date: boot.today }} />
    </>
  );
}
