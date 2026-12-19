// "Try it on": the visitor picks a photo of themselves (the camera or a
// file) and sees the piece's photo laid over it on a canvas, to drag,
// resize and turn with a finger, two fingers, the mouse and wheel, or the
// keyboard (arrows move, + and - resize, [ and ] turn), with sliders for
// the same. Everything happens in this browser: the photo is read from the
// device into the canvas and never uploaded or sent anywhere.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "../../../../site/icons.tsx";
import { Btn } from "../../../../site/kit.tsx";
import { fitInside, pinch, placementKey, SIZE_MAX, SIZE_MIN, START_PLACEMENT, tidy, type Placement } from "./logic.ts";

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That picture couldn't be opened."));
    img.src = src;
  });

/** Is the picture's corner see-through (a cut-out PNG, like the demo's illustrations)? */
function seeThrough(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 4;
    const g = c.getContext("2d");
    if (!g) return false;
    g.drawImage(img, 0, 0, 4, 4);
    return g.getImageData(0, 0, 1, 1).data[3]! < 250;
  } catch {
    return false;
  }
}

export function TryOn({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  const uid = useId();
  const [photo, setPhoto] = useState<{ img: HTMLImageElement; url: string } | null>(null);
  const [piece, setPiece] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [p, setP] = useState<Placement>(START_PLACEMENT);
  const [blend, setBlend] = useState(true);
  const [said, setSaid] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  // The piece's own photo, from the shop (same address, so the canvas stays readable).
  useEffect(() => {
    let live = true;
    loadImage(src).then(
      (img) => {
        if (!live) return;
        setPiece(img);
        // A picture with a see-through background needs no blending: multiply would only darken the metal.
        if (seeThrough(img)) setBlend(false);
      },
      () => live && setError("The piece's photo didn't load. Try again in a moment."),
    );
    return () => {
      live = false;
    };
  }, [src]);

  // The visitor's photo stays a local object URL: freed when it's replaced or the try-on closes.
  useEffect(() => () => void (photo && URL.revokeObjectURL(photo.url)), [photo]);

  const choose = async (f: File | undefined) => {
    if (!f) return;
    if (!/^image\//.test(f.type)) {
      setError("Choose a photo: a JPEG, PNG or WebP picture.");
      return;
    }
    const url = URL.createObjectURL(f);
    try {
      const img = await loadImage(url);
      setPhoto({ img, url });
      setP(START_PLACEMENT);
      setError(null);
    } catch {
      URL.revokeObjectURL(url);
      setError("That photo couldn't be opened. Try another one.");
    }
  };

  // The canvas as wide as its box, as tall as the photo's shape allows.
  useEffect(() => {
    const el = wrap.current;
    if (!el || !photo) return;
    const size = () => {
      const w = el.clientWidth;
      const ratio = photo.img.naturalHeight / Math.max(1, photo.img.naturalWidth);
      setBox({ w, h: Math.round(Math.min(w * ratio, Math.max(260, window.innerHeight * 0.62))) });
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    return () => ro.disconnect();
  }, [photo]);

  const rect = photo ? fitInside(photo.img.naturalWidth, photo.img.naturalHeight, box.w, box.h) : { x: 0, y: 0, w: 0, h: 0 };

  // Draw: the photo fitted in, then the piece at its place, size and turn.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !photo || !box.w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(box.w * dpr);
    c.height = Math.round(box.h * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, box.w, box.h);
    ctx.drawImage(photo.img, rect.x, rect.y, rect.w, rect.h);
    if (!piece) return;
    const w = p.size * rect.w;
    const h = w * (piece.naturalHeight / Math.max(1, piece.naturalWidth));
    ctx.save();
    ctx.translate(rect.x + p.x * rect.w, rect.y + p.y * rect.h);
    ctx.rotate((p.angle * Math.PI) / 180);
    // "Multiply" lets a white studio background disappear into the photo.
    if (blend) ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(piece, -w / 2, -h / 2, w, h);
    ctx.restore();
  }, [photo, piece, p, box, blend, rect.x, rect.y, rect.w, rect.h]);

  const at = useCallback((e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }, []);

  // The wheel resizes (a listener that may stop the page scrolling).
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setP((cur) => tidy({ ...cur, size: cur.size * (e.deltaY < 0 ? 1.05 : 1 / 1.05) }));
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, [photo]);

  const hint = `${uid}-hint`;
  if (!photo)
    return (
      <div className="tryon">
        <div className="tryon__start inner">
          <p className="tryon__t">Try the {name} on</p>
          <p className="w__fine" id={hint}>
            Take a photo, or choose one where your face and neck are clear and well lit. Then move the piece into place.
          </p>
          <div className="sp-acts">
            <label className="btn btn--primary btn--sm tryon__pick">
              <input type="file" className="sr-only" accept="image/*" capture="user" onChange={(e) => void choose(e.target.files?.[0])} aria-describedby={hint} />
              <Icon name="camera" />
              Take a photo
            </label>
            <label className="btn btn--secondary btn--sm tryon__pick">
              <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={(e) => void choose(e.target.files?.[0])} aria-describedby={hint} />
              <Icon name="image" />
              Choose a photo
            </label>
          </div>
          <p className="tryon__private">
            <Icon name="lock" />
            <span>Your photo stays on this device. It's drawn here in your browser and never uploaded or sent to anyone.</span>
          </p>
          {error && (
            <p className="form__err" role="alert">
              {error}
            </p>
          )}
        </div>
        <Btn size="sm" variant="quiet" icon="back" onClick={onClose}>
          Back to the piece's photo
        </Btn>
      </div>
    );

  const keyHelp = `${uid}-keys`;
  return (
    <div className="tryon">
      <div className="tryon__stage" ref={wrap}>
        <canvas
          ref={canvas}
          className="tryon__canvas"
          style={{ width: box.w || "100%", height: box.h || 260 }}
          tabIndex={0}
          role="application"
          aria-roledescription="try-on picture"
          aria-label={`Your photo with the ${name} on it`}
          aria-describedby={keyHelp}
          onKeyDown={(e) => {
            const next = placementKey(p, e.key, e.shiftKey);
            if (!next) return;
            e.preventDefault();
            setP(next);
            setSaid(`Size ${Math.round(next.size * 100)}%, turned ${Math.round(next.angle)} degrees`);
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, at(e));
          }}
          onPointerMove={(e) => {
            const ps = pointers.current;
            const prev = ps.get(e.pointerId);
            if (!prev || !rect.w) return;
            const now = at(e);
            if (ps.size >= 2) {
              const [a, b] = [...ps.entries()].slice(0, 2);
              const other = a![0] === e.pointerId ? b! : a!;
              setP((cur) => pinch(cur, prev, other[1], now, other[1]));
            } else setP((cur) => tidy({ ...cur, x: cur.x + (now.x - prev.x) / rect.w, y: cur.y + (now.y - prev.y) / rect.h }));
            ps.set(e.pointerId, now);
          }}
          onPointerUp={(e) => void pointers.current.delete(e.pointerId)}
          onPointerCancel={(e) => void pointers.current.delete(e.pointerId)}
        />
        {!piece && !error && <p className="tryon__wait">Loading the piece</p>}
      </div>
      <p className="w__fine" id={keyHelp}>
        Drag the piece into place; pinch or use the wheel to resize it. With the keyboard: the arrows move it, + and − resize it, [ and ] turn it.
      </p>
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
      <div className="tryon__ctl">
        <label className="field">
          <span className="field__label">Size</span>
          <input type="range" min={Math.round(SIZE_MIN * 100)} max={Math.round(SIZE_MAX * 100)} value={Math.round(p.size * 100)} onChange={(e) => setP(tidy({ ...p, size: Number(e.target.value) / 100 }))} aria-valuetext={`${Math.round(p.size * 100)}% of the photo's width`} />
        </label>
        <label className="field">
          <span className="field__label">Turn</span>
          <input type="range" min={-180} max={180} value={Math.round(p.angle)} onChange={(e) => setP(tidy({ ...p, angle: Number(e.target.value) }))} aria-valuetext={`${Math.round(p.angle)} degrees`} />
        </label>
        <label className="tryon__blend">
          <input type="checkbox" checked={blend} onChange={(e) => setBlend(e.target.checked)} />
          <span>Blend away a white background</span>
        </label>
      </div>
      <p className="tryon__private">
        <Icon name="lock" />
        <span>Your photo stays on this device: it's drawn here and never uploaded.</span>
      </p>
      {error && (
        <p className="form__err" role="alert">
          {error}
        </p>
      )}
      <div className="sp-acts">
        <label className="btn btn--secondary btn--sm tryon__pick">
          <input type="file" className="sr-only" accept="image/*" onChange={(e) => void choose(e.target.files?.[0])} />
          <Icon name="image" />
          Use another photo
        </label>
        <Btn size="sm" variant="quiet" icon="refresh" onClick={() => setP(START_PLACEMENT)}>
          Put the piece back in the middle
        </Btn>
        <Btn size="sm" variant="quiet" icon="back" onClick={onClose}>
          Back to the piece's photo
        </Btn>
      </div>
    </div>
  );
}
