// A page behind a module: a role without it, or an install with the module
// switched off, gets a plain explanation instead of a page whose data the
// server would refuse. Products guard their own pages the same way.

import type { ReactNode } from "react";
import { adminWord } from "../../shared/products.ts";
import { ButtonLink, Empty, PageHead } from "../components/ui.tsx";
import { useBoot, useCan, useIsAdmin, useProduct } from "./boot.tsx";

export function ModuleGuard({ module, children }: { module: string; children: ReactNode }) {
  const boot = useBoot();
  const p = useProduct();
  const can = useCan();
  const admin = useIsAdmin();
  if (can(module)) return <>{children}</>;
  const mod = p.modules.find((m) => m.id === module);
  const off = !!boot.modules && !!mod && !mod.core && !boot.modules.includes(module);
  return (
    <>
      <PageHead title={mod?.label ?? "Not available"} />
      {off ? (
        <Empty icon="settings" title={`${mod?.label ?? "This part"} is switched off`} action={admin ? <ButtonLink to="/settings/modules">Open Settings</ButtonLink> : undefined}>
          <p>{admin ? "Switch it on in Settings to use it." : `The ${adminWord(p)} can switch it on in Settings.`}</p>
        </Empty>
      ) : (
        <Empty icon="shield" title="Your role can't open this">
          <p>Ask the {adminWord(p)} if you need it.</p>
        </Empty>
      )}
    </>
  );
}
