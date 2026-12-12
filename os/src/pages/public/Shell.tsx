// The frame for pages anyone with a link can open: the client's name, logo
// and colour, their contact details at the foot, and nothing of Actuate Ops'
// unless they've chosen to show "Powered by Actuate Ops".

import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Brand } from "../../../shared/api.ts";
import { phone } from "../../../shared/format.ts";
import { api, ApiError } from "../../lib/api.ts";
import { themeVars } from "../../app/boot.tsx";
import { Avatar, brandLetters, Loading } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";

export interface Face {
  brand: Brand;
  business: { legal_name?: string; phone?: string; email?: string; address?: string; city?: string; website?: string; gstin?: string };
  product: string;
}

export function usePublic<T extends Face>(path: string) {
  return useQuery<T, ApiError>({ queryKey: ["public", path], queryFn: () => api<T>(`/public${path}`), retry: false, staleTime: 30_000 });
}

export function PublicShell({ face, title, children, wide }: { face: Face | undefined; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!face) return;
    for (const [k, v] of Object.entries(themeVars(face.brand.colour))) document.documentElement.style.setProperty(k, v);
    document.title = `${title} · ${face.brand.name}`;
  }, [face, title]);
  const b = face?.business;
  return (
    <div className="public">
      {face && (
        <header className="public__bar">
          {face.brand.logo ? <img src="/api/brand/logo" alt="" width={36} height={36} className="brand-mark--logo" /> : <Avatar name={face.brand.short || face.brand.name} letters={brandLetters(face.brand)} colour="var(--brand)" size={36} />}
          <strong>{face.brand.name}</strong>
          {b?.phone && (
            <a className="public__call" href={`tel:${b.phone}`} aria-label={`Call ${phone(b.phone)}`}>
              <Icon name="phone" />
              <span>{phone(b.phone)}</span>
            </a>
          )}
        </header>
      )}
      <main className="public__body" style={wide ? { maxInlineSize: 1000 } : undefined}>
        {children}
      </main>
      {face && (
        <footer className="public__foot">
          <p>{[b?.legal_name || face.brand.name, b?.address].filter(Boolean).join(", ")}</p>
          {face.brand.powered && <p>Powered by Actuate Ops</p>}
        </footer>
      )}
    </div>
  );
}

export function PublicState({ error, loading }: { error: unknown; loading: boolean }) {
  if (loading)
    return (
      <div className="public">
        <main className="public__body">
          <Loading />
        </main>
      </div>
    );
  return (
    <div className="public">
      <main className="public__body">
        <div className="card" data-pad>
          <h1 tabIndex={-1}>This link doesn't work</h1>
          <p className="muted">{error instanceof Error ? error.message : "It may have been replaced by a newer one. Ask whoever sent it for a new link."}</p>
        </div>
      </main>
    </div>
  );
}
