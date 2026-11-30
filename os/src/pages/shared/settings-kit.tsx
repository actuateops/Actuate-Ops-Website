// What Settings' tabs share: the settings the API returns, saving one, and
// the small form pieces. Products' own tabs (src/pages/<id>/, listed in
// their product.tsx) use these too.

import { useId, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AiMode, AiWorkflow, Brand, Business } from "../../../shared/api.ts";
import type { Template } from "../../../shared/templates.ts";
import { put } from "../../lib/api.ts";
import { useAction } from "../../lib/data.ts";
import { BOOT_KEY } from "../../app/boot.tsx";
import { Card } from "../../components/ui.tsx";
import { useToast } from "../../components/Toast.tsx";

/** GET /api/admin/settings. Each product's own settings are under their keys (clinic, firm, events...), null on other products. */
export interface SettingsData {
  brand: Brand;
  business: Business;
  modules: string[] | null;
  ai: { modes: Record<string, AiMode>; workflows: AiWorkflow[]; live: boolean; runs: { task: string; provider: string; n: number; ms: number; ok: number }[] };
  templates: { overrides: Record<string, Record<string, string>>; defs: Template[] };
  jobs: { id: string; label: string; when: string }[];
  whatsapp: { connected: boolean };
  links: boolean;
  email: boolean;
  [key: string]: unknown;
}

/** Saves one setting, then refreshes the app (the brand and modules live in boot). */
export function useSaveSetting(key: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const m = useAction((value: unknown) => put(`/admin/settings/${key}`, value));
  return {
    pending: m.isPending,
    save: async (value: unknown, ok = "Saved") => {
      try {
        await m.mutateAsync(value);
        await qc.invalidateQueries({ queryKey: BOOT_KEY });
        toast(ok);
        return true;
      } catch (err) {
        toast(err instanceof Error ? err.message : "Couldn't save.", "error");
        return false;
      }
    },
  };
}

export function Section({ title, sub, children, actions }: { title: string; sub?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <Card title={title} sub={sub} actions={actions}>
      {children}
    </Card>
  );
}

export function Text({ label, value, onChange, hint, type = "text", wide, placeholder }: { label: string; value: string; onChange: (v: string) => void; hint?: string; type?: string; wide?: boolean; placeholder?: string }) {
  const id = useId();
  return (
    <div className="field" data-wide={wide || undefined}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      {type === "textarea" ? <textarea id={id} rows={2} value={value} onChange={(e) => onChange(e.target.value)} /> : <input id={id} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
      {hint && <p className="field__hint">{hint}</p>}
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label className="check" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={hint ? `${id}-h` : undefined} />
        <span>{label}</span>
      </label>
      {hint && (
        <p className="field__hint" id={`${id}-h`}>
          {hint}
        </p>
      )}
    </div>
  );
}
