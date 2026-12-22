import { useEffect, useRef, useState } from "react";

export type ImageEdits = {
  rotate: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  brightness: number; // 0.5 – 1.5
  contrast: number; // 0.5 – 1.5
  saturate: number; // 0 – 2
  grayscale: number; // 0 – 1
  invert: number; // 0 – 1
  blur: number; // px 0 – 6
  scale: number; // 0.25 – 1 (final downscale)
  cropL: number;
  cropR: number;
  cropT: number;
  cropB: number; // 0 – 0.45 each
};

const DEFAULTS: ImageEdits = {
  rotate: 0,
  flipH: false,
  flipV: false,
  brightness: 1,
  contrast: 1,
  saturate: 1,
  grayscale: 0,
  invert: 0,
  blur: 0,
  scale: 1,
  cropL: 0,
  cropR: 0,
  cropT: 0,
  cropB: 0,
};

function fileToImg(file: Blob): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      res(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      rej(e);
    };
    img.src = url;
  });
}

async function render(img: HTMLImageElement, e: ImageEdits, mime = "image/png"): Promise<Blob> {
  const rot = e.rotate;
  const swap = rot === 90 || rot === 270;
  const w0 = img.naturalWidth,
    h0 = img.naturalHeight;
  // Crop first (fractions of the source), then rotate/scale.
  const sx = Math.round(w0 * e.cropL),
    sy = Math.round(h0 * e.cropT);
  const cw = Math.max(16, Math.round(w0 * (1 - e.cropL - e.cropR)));
  const ch = Math.max(16, Math.round(h0 * (1 - e.cropT - e.cropB)));
  const sw = Math.max(16, Math.round((swap ? ch : cw) * e.scale));
  const sh = Math.max(16, Math.round((swap ? cw : ch) * e.scale));
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d")!;
  ctx.filter = `brightness(${e.brightness}) contrast(${e.contrast}) saturate(${e.saturate}) grayscale(${e.grayscale}) invert(${e.invert}) blur(${e.blur}px)`;
  ctx.translate(sw / 2, sh / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(e.flipH ? -1 : 1, e.flipV ? -1 : 1);
  const dw = swap ? sh : sw;
  const dh = swap ? sw : sh;
  ctx.drawImage(img, sx, sy, cw, ch, -dw / 2, -dh / 2, dw, dh);
  return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), mime, 0.92));
}

export function ImageEditor({
  file,
  onCancel,
  onConfirm,
}: {
  file: File;
  onCancel: () => void;
  onConfirm: (blob: Blob, name: string) => void;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [edits, setEdits] = useState<ImageEdits>({ ...DEFAULTS });
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const previewBlob = useRef<Blob | null>(null);
  const [busy, setBusy] = useState(false);

  // Latest onCancel without re-loading the image when the parent
  // re-renders with a fresh inline callback.
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  useEffect(() => {
    const revoked = "";
    fileToImg(file)
      .then(setImg)
      .catch(() => onCancelRef.current());
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [file]);

  // Re-render preview when edits change.
  useEffect(() => {
    if (!img) return;
    let cancelled = false;
    (async () => {
      const blob = await render(img, edits);
      if (cancelled) return;
      previewBlob.current = blob;
      const url = URL.createObjectURL(blob);
      setPreviewUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return url;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [img, edits]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onCancel]);

  const set = <K extends keyof ImageEdits>(k: K, v: ImageEdits[K]) =>
    setEdits((e) => ({ ...e, [k]: v }));

  const confirm = async () => {
    if (!img) return;
    setBusy(true);
    // Keep the source format: a JPEG photo must not become a PNG.
    const mime = ["image/jpeg", "image/png", "image/webp"].includes(file.type)
      ? file.type
      : "image/png";
    const ext = mime === "image/jpeg" ? ".jpg" : mime === "image/webp" ? ".webp" : ".png";
    const blob = await render(img, edits, mime);
    setBusy(false);
    onConfirm(blob, file.name.replace(/\.(jpe?g|png|webp|gif|bmp)$/i, "") + ext);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="glass w-full max-w-[920px] overflow-hidden rounded-2xl border border-border/70 shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-2.5">
          <div className="text-[13px] font-medium">
            Edit image · <span className="text-muted-foreground">{file.name}</span>
          </div>
          <div className="flex gap-1.5">
            <button
              className="rounded-md px-2.5 py-1 text-[12px] text-muted-foreground hover:text-foreground"
              onClick={() => setEdits({ ...DEFAULTS })}
            >
              Reset
            </button>
            <button
              className="rounded-md px-2.5 py-1 text-[12px] hover:bg-muted"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              disabled={busy}
              className="rounded-md bg-foreground px-3 py-1 text-[12px] font-medium text-background disabled:opacity-50"
              onClick={confirm}
            >
              {busy ? "Saving…" : "Insert"}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-0 md:grid-cols-[1fr_260px]">
          <div className="flex min-h-[280px] items-center justify-center bg-[oklch(0.18_0.005_260)] p-4">
            {previewUrl ? (
              <img
                src={previewUrl}
                className="max-h-[60vh] max-w-full rounded-md object-contain shadow-soft"
              />
            ) : (
              <div className="text-xs text-white/50">Loading…</div>
            )}
          </div>
          <div className="flex flex-col gap-3 border-t border-border/60 p-3 text-[12px] md:border-l md:border-t-0">
            <div className="flex flex-wrap gap-1.5">
              <button
                className="rounded-md border border-border px-2 py-1"
                onClick={() => set("rotate", ((edits.rotate + 270) % 360) as ImageEdits["rotate"])}
              >
                ⟲ 90°
              </button>
              <button
                className="rounded-md border border-border px-2 py-1"
                onClick={() => set("rotate", ((edits.rotate + 90) % 360) as ImageEdits["rotate"])}
              >
                ⟳ 90°
              </button>
              <button
                className={`rounded-md border border-border px-2 py-1 ${edits.flipH ? "bg-muted" : ""}`}
                onClick={() => set("flipH", !edits.flipH)}
              >
                Flip H
              </button>
              <button
                className={`rounded-md border border-border px-2 py-1 ${edits.flipV ? "bg-muted" : ""}`}
                onClick={() => set("flipV", !edits.flipV)}
              >
                Flip V
              </button>
            </div>
            <Range
              label="Brightness"
              min={0.5}
              max={1.5}
              step={0.05}
              value={edits.brightness}
              onChange={(v) => set("brightness", v)}
            />
            <Range
              label="Contrast"
              min={0.5}
              max={1.5}
              step={0.05}
              value={edits.contrast}
              onChange={(v) => set("contrast", v)}
            />
            <Range
              label="Saturation"
              min={0}
              max={2}
              step={0.05}
              value={edits.saturate}
              onChange={(v) => set("saturate", v)}
            />
            <Range
              label="Grayscale"
              min={0}
              max={1}
              step={0.05}
              value={edits.grayscale}
              onChange={(v) => set("grayscale", v)}
            />
            <Range
              label="Invert"
              min={0}
              max={1}
              step={1}
              value={edits.invert}
              onChange={(v) => set("invert", v)}
            />
            <Range
              label="Blur (px)"
              min={0}
              max={6}
              step={0.25}
              value={edits.blur}
              onChange={(v) => set("blur", v)}
            />
            <Range
              label="Scale"
              min={0.25}
              max={1}
              step={0.05}
              value={edits.scale}
              onChange={(v) => set("scale", v)}
            />
            <div className="mt-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Crop
            </div>
            <Range
              label="Crop left"
              min={0}
              max={0.45}
              step={0.01}
              value={edits.cropL}
              onChange={(v) => set("cropL", v)}
            />
            <Range
              label="Crop right"
              min={0}
              max={0.45}
              step={0.01}
              value={edits.cropR}
              onChange={(v) => set("cropR", v)}
            />
            <Range
              label="Crop top"
              min={0}
              max={0.45}
              step={0.01}
              value={edits.cropT}
              onChange={(v) => set("cropT", v)}
            />
            <Range
              label="Crop bottom"
              min={0}
              max={0.45}
              step={0.01}
              value={edits.cropB}
              onChange={(v) => set("cropB", v)}
            />
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Preset label="None" onClick={() => setEdits({ ...DEFAULTS })} />
              <Preset
                label="Mono"
                onClick={() => setEdits({ ...DEFAULTS, grayscale: 1, contrast: 1.1 })}
              />
              <Preset
                label="Punch"
                onClick={() => setEdits({ ...DEFAULTS, contrast: 1.2, saturate: 1.25 })}
              />
              <Preset
                label="Dim"
                onClick={() => setEdits({ ...DEFAULTS, brightness: 0.85, contrast: 0.95 })}
              />
              <Preset label="Invert" onClick={() => setEdits({ ...DEFAULTS, invert: 1 })} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Range({
  label,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center justify-between text-muted-foreground">
        <span>{label}</span>
        <span className="font-mono text-foreground/70">{value.toFixed(2)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-foreground"
      />
    </label>
  );
}

function Preset({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      className="rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
      onClick={onClick}
    >
      {label}
    </button>
  );
}
