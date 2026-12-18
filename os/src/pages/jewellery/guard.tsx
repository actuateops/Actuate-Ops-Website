// Jewellery OS's page guard: a page whose module the role can't open (or
// the studio has switched off) says so, instead of a list the server would
// refuse. Used by routes.tsx and the ERP modules' pages (erp/).
import type { ReactNode } from "react";
import { page } from "../../app/page.tsx";
import { useBoot, useCan, useIsAdmin, useProduct } from "../../app/boot.tsx";
import { ButtonLink, Empty, PageHead } from "../../components/ui.tsx";

/** Shows the page to a role that may open any of `modules`; else says why it can't. */
export function Guard({ modules, children }: { modules: string[]; children: ReactNode }) {
  const boot = useBoot();
  const p = useProduct();
  const can = useCan();
  const admin = useIsAdmin();
  if (modules.some((m) => can(m))) return <>{children}</>;
  const mod = p.modules.find((m) => m.id === modules[0]);
  const off = !!boot.modules && !!mod && !mod.core && !boot.modules.includes(mod.id);
  return (
    <>
      <PageHead title={mod?.label ?? "Not available"} />
      {off ? (
        <Empty icon="settings" title={`${mod?.label ?? "This part"} is switched off`} action={admin ? <ButtonLink to="/settings/modules">Open Settings</ButtonLink> : undefined}>
          <p>{admin ? "Switch it on in Settings, Modules, to use it." : "The owner can switch it on in Settings."}</p>
        </Empty>
      ) : (
        <Empty icon="shield" title="Your role can't open this">
          <p>{mod?.about ? `${mod.about} ` : ""}Ask the owner if you need it.</p>
        </Empty>
      )}
    </>
  );
}

export const guarded = (modules: string | string[], node: ReactNode) => page(<Guard modules={typeof modules === "string" ? [modules] : modules}>{node}</Guard>);

