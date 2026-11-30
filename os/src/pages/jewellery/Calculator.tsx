// The price calculator on its own page: describe a piece and see its price
// at today's rate, line by line, exactly as a bill would work it out. It
// starts on the worked example (a 10 g 22K chain at 10% making), copies the
// breakdown as a message and can start a bill with the piece on it.

import { useState } from "react";
import { useNavigate } from "react-router";
import { useBoot, useCan } from "../../app/boot.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, ButtonLink, Card, Explained, PageHead } from "../../components/ui.tsx";
import { breakdownText, CalcFields, CalcResult, EXAMPLE, priceBody, usePrice, type CalcInput } from "./calc.tsx";
import "./jewellery.css";

export function Calculator() {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const [input, setInput] = useState<CalcInput>(EXAMPLE);
  const q = usePrice(priceBody(input));
  const b = q.data?.breakdown;
  const when = q.data?.rate_date === boot.today ? "today's rate" : "the last rates set";
  return (
    <>
      <PageHead
        title="Price calculator"
        sub="Price any piece at today's rate: metal, making, wastage, stones and hallmarking, with GST worked out line by line, the same way the bill will."
        actions={
          <ButtonLink to="/rates" icon="rupee">
            Today's rates
          </ButtonLink>
        }
      />
      <div className="grid-3 jw-calcpage">
        <Card
          title="The piece"
          sub="It opens on the worked example, a 10 g 22K chain at 10% making. Change anything and the price follows."
          actions={
            <Button size="small" variant="quiet" icon="refresh" onClick={() => setInput(EXAMPLE)}>
              Back to the example
            </Button>
          }
        >
          <CalcFields value={input} onChange={setInput} />
        </Card>
        <aside className="jw-calcpage__out" aria-label="The price">
          <Card title="The price">
            <CalcResult input={input} today={boot.today} />
            <div className="jw-calcpage__actions">
              <Explained why="Copies the breakdown as a message, to paste into WhatsApp or a note for the customer.">
                {(db) => (
                  <Button
                    icon="copy"
                    disabled={!b}
                    aria-describedby={db}
                    onClick={async () => {
                      if (!b) return;
                      try {
                        await navigator.clipboard.writeText(breakdownText(b, input, when));
                        toast("Copied the breakdown as a message");
                      } catch {
                        toast("Couldn't copy. Select the text and copy it instead.", "error");
                      }
                    }}
                  >
                    Copy as a message
                  </Button>
                )}
              </Explained>
              {can("billing", "edit") && (
                <Explained why="Opens a new bill with this piece on it, priced at today's rate. You choose the customer there.">
                  {(db) => (
                    <Button icon="receipt" disabled={!b} aria-describedby={db} onClick={() => nav("/bills/new", { state: { line: input } })}>
                      Start a bill with this
                    </Button>
                  )}
                </Explained>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}
