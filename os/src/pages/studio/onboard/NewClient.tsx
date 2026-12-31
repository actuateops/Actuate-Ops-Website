// /clients/new: a new client in four steps (Company, People, Services,
// Check and create). Back and Next keep what's typed; each Next asks the
// server to check everything so far (dryRun) and shows its errors on their
// fields; the last step makes the client and its projects in one go, then
// opens the client's page. On demo installs, ?sample=1&step=3 fills in a
// made-up client for review screenshots.
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useBoot, useCan } from "../../../app/boot.tsx";
import { Button, Empty, ButtonLink, Note, PageHead } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { useRefresh, useTeam } from "../../../lib/data.ts";
import { Breadcrumbs } from "../ui/index.ts";
import { plural, usePlaybooks } from "../playbooks/common.tsx";
import { chosen, emptyDraft, payload, sampleDraft, send, stepOf, STEPS, type Created, type Draft, type Preview } from "./model.ts";
import { CheckStep, CompanyStep, PeopleStep, ServicesStep, type StepProps } from "./steps.tsx";
import "../playbooks/playbooks.css";
import "./onboard.css";

export function NewClient() {
  const boot = useBoot();
  const can = useCan();
  const [params] = useSearchParams();
  const team = useTeam();
  const playbooks = usePlaybooks();
  const nav = useNavigate();
  const toast = useToast();
  const refresh = useRefresh();
  const withFee = can("billing", "edit");
  const sample = boot.demo && params.get("sample") === "1";
  const me = boot.me?.id ?? "";
  const [draft, setDraft] = useState<Draft>(() => (sample ? sampleDraft(boot.today, { manager: "u_demo_manager", owner: "u_demo_owner" }) : emptyDraft(me)));
  const [step, setStep] = useState(() => (sample ? Math.min(4, Math.max(1, Number(params.get("step")) || 1)) : 1));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<"" | "next" | "create">("");
  const head = useRef<HTMLHeadingElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const toErrors = useRef(false);

  // A step opened from the address (review shots) needs its preview too.
  useEffect(() => {
    if (sample && step === 4 && !preview) void send<Preview>({ ...payload(draft, withFee), dryRun: true }).then((r) => r.ok && setPreview(r.data));
  }, [sample, step, preview, draft, withFee]);
  // Focus follows the step (its heading) or the first field with a problem.
  useEffect(() => {
    if (toErrors.current) {
      toErrors.current = false;
      const el = root.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error-anchor]');
      if (el) {
        el.focus();
        return;
      }
    }
    if (moved.current) {
      moved.current = false;
      head.current?.focus();
    }
  });

  if (!can("clients", "edit"))
    return (
      <>
        <PageHead title="Add a client" />
        <Empty icon="shield" title="Your role can't add clients" action={<ButtonLink to="/clients">Back to Clients</ButtonLink>}>
          <p>Owners and account managers add clients. Ask one of them if a client is missing.</p>
        </Empty>
      </>
    );

  const go = (n: number) => {
    moved.current = true;
    setProblem("");
    setStep(n);
  };
  const showErrors = (list: { field: string; message: string }[]) => {
    setErrors(Object.fromEntries(list.map((e) => [e.field, e.message])));
    const first = Math.min(...list.map((e) => stepOf(e.field)));
    if (first !== step) go(first);
    toErrors.current = true;
  };
  const next = async () => {
    setBusy("next");
    setProblem("");
    const r = await send<Preview>({ ...payload(draft, withFee), dryRun: true });
    setBusy("");
    if (r.ok) {
      setErrors({});
      setPreview(r.data);
      return go(step + 1);
    }
    if (r.status !== 400) return setProblem(r.error);
    // Only this step's problems (and earlier ones') stop it: later steps aren't filled in yet.
    const mine = r.errors.filter((e) => stepOf(e.field) <= step);
    if (!mine.length) {
      setErrors({});
      setPreview(null);
      return go(step + 1);
    }
    showErrors(mine);
  };
  const create = async () => {
    setBusy("create");
    setProblem("");
    const r = await send<Created>(payload(draft, withFee));
    if (r.ok) {
      void refresh();
      toast(`${r.data.name} is set up${r.data.counts.projects ? ` with ${plural(r.data.counts.projects, "project", "projects")}` : ""}.`);
      nav(`/clients/${r.data.id}`);
      return;
    }
    setBusy("");
    if (r.status === 400 && r.errors.length) return showErrors(r.errors);
    setProblem(r.error);
  };
  const set: StepProps["set"] = (change, clear) => {
    setDraft(change);
    if (clear?.length) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !clear.some((c) => k === c || k.startsWith(`${c}.`)))));
  };
  const props: StepProps = { draft, set, errors, team: (team.data?.users ?? []).filter((u) => u.status !== "disabled"), playbooks: playbooks.data?.playbooks ?? null, playbooksError: playbooks.error, withFee, today: boot.today, preview, go };
  const n = chosen(draft).length;
  const createLabel = n ? `Create the client and ${plural(n, "project", "projects")}` : "Create the client";

  return (
    <div className="ob" ref={root}>
      <Breadcrumbs items={[{ label: "Clients", to: "/clients" }, { label: "Add a client" }]} />
      <PageHead title="Add a client" sub="Set up a new client in four steps: the company, its people, the services you'll do for them, and a last check. Nothing is saved until you create it." />
      <nav className="ob-progress" aria-label="Steps">
        <p className="ob-progress__count">
          Step {step} of {STEPS.length}
        </p>
        <ol className="steps">
          {STEPS.map((s, i) => {
            const state = i + 1 < step ? "done" : i + 1 === step ? "now" : "next";
            return (
              <li key={s} data-state={state} aria-current={state === "now" ? "step" : undefined}>
                <span className="steps__n" aria-hidden="true">
                  {state === "done" ? <Icon name="check" /> : i + 1}
                </span>
                {s}
                {state === "done" && <span className="sr-only"> (done)</span>}
              </li>
            );
          })}
        </ol>
      </nav>
      <section className="ob-step" aria-labelledby="ob-step-title">
        <h2 id="ob-step-title" ref={head} tabIndex={-1} className="ob-step__title">
          {STEPS[step - 1]}
        </h2>
        {step === 1 && <CompanyStep {...props} />}
        {step === 2 && <PeopleStep {...props} />}
        {step === 3 && <ServicesStep {...props} />}
        {step === 4 && <CheckStep {...props} />}
      </section>
      {problem && (
        <div data-error-anchor tabIndex={-1}>
          <Note tone="bad">{problem}</Note>
        </div>
      )}
      <div className="ob-actions">
        {step === 3 && (
          <p className="ob-actions__note">
            {n ? `${plural(n, "service", "services")} chosen` : "No services chosen yet"}
          </p>
        )}
        {step > 1 ? (
          <Button icon="chevronLeft" onClick={() => go(step - 1)} disabled={!!busy}>
            Back to {STEPS[step - 2]!.toLowerCase()}
          </Button>
        ) : (
          <ButtonLink to="/clients" variant="quiet">
            Cancel
          </ButtonLink>
        )}
        {step < 4 ? (
          <Button variant="primary" busy={busy === "next"} onClick={() => void next()}>
            Next: {STEPS[step]!.toLowerCase()}
            <Icon name="chevronRight" />
          </Button>
        ) : (
          <Button variant="primary" icon="check" busy={busy === "create"} disabled={!preview} onClick={() => void create()}>
            {createLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
