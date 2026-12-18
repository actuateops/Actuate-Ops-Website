// The shop in the assistant's answers: a catalogue piece that's also on
// the online shop gets "Buy online", which puts it in the bag and opens the
// bag. Which pieces are on the shop comes from the shop's own list (GET
// …/shop/pieces), asked once and shared by every answer.

import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import type { ShopPieceList } from "../../../../../shared/products/jewellery/shop.ts";
import type { PieceItem } from "../../../../../shared/products/jewellery/site.ts";
import { get } from "../../../../lib/api.ts";
import { useSiteDataMaybe } from "../../../../site/data.tsx";
import { ArtThumb, Btn } from "../../../../site/kit.tsx";
import { artOf } from "../parts.tsx";
import { useBag, useShopInfo } from "./api.ts";
import { BagIcon } from "./parts.tsx";

/** Every piece on the shop that can be bought now (the shop's pages, 24 each, at most 5 pages asked). */
function useShopIds(enabled: boolean) {
  return useQuery({
    queryKey: ["shop", "ids"],
    enabled,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const ids = new Set<string>();
      for (let page = 1, pages = 1; page <= pages && page <= 5; page++) {
        const r = await get<ShopPieceList>(`/public/site/jewellery/shop/pieces${page > 1 ? `?page=${page}` : ""}`);
        pages = r.pages;
        for (const p of r.items) if (p.available && p.price) ids.add(p.id);
      }
      return ids;
    },
  });
}

/** "Buy online" for a piece on the shop: into the bag, then the bag opens. Nothing for other pieces. */
export function BuyOnline({ id, name }: { id: string; name: string }) {
  const x = useSiteDataMaybe();
  const info = useShopInfo();
  const on = !!x && !!info.data?.on && info.data.selling;
  const ids = useShopIds(on);
  const bag = useBag();
  const navigate = useNavigate();
  if (!on || !ids.data?.has(id)) return null;
  return (
    <Btn
      size="sm"
      variant="primary"
      className="sp-buy-online"
      aria-label={`Buy ${name} online: adds it to your bag and opens the bag`}
      onClick={() => {
        bag.add(id);
        navigate(x!.href("cart"));
      }}
    >
      <BagIcon />
      Buy online
    </Btn>
  );
}

/** A catalogue piece in an answer (as parts.tsx PieceRow draws it), with "Buy online" when it's on the shop. */
export function ShopPickRow({ p, i }: { p: PieceItem; i: number }) {
  const a = artOf(p, i);
  return (
    <li className="pick-row sp-pick-row">
      {p.photo_url ? <img className="thumb" src={p.photo_url} alt="" loading="lazy" /> : <ArtThumb art={a.art} tone={a.tone} />}
      <div>
        <p className="pick-row__name">{p.name}</p>
        <p className="pick-row__meta">
          {p.detail}
          {p.status === "reserved" ? ", reserved" : ""}
        </p>
      </div>
      <span className="sp-pick-row__end">
        <b>{p.price_label}</b>
        <BuyOnline id={p.id} name={p.name} />
      </span>
    </li>
  );
}
