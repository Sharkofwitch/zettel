import { useEffect, useRef, useState } from "react";
import type { RemotePeer } from "@/lib/use-collab";

type Props = {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  text: string;
  peers: RemotePeer[];
  fontSize: number;
  fontFamily: string;
};

type Pos = { top: number; left: number; lineHeight: number };

// Mirror-div technique to measure caret coordinates inside a textarea.
function measure(ta: HTMLTextAreaElement, mirror: HTMLDivElement, index: number): Pos {
  const cs = window.getComputedStyle(ta);
  const props = [
    "boxSizing",
    "width",
    "paddingTop",
    "paddingRight",
    "paddingBottom",
    "paddingLeft",
    "borderTopWidth",
    "borderRightWidth",
    "borderBottomWidth",
    "borderLeftWidth",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "fontStyle",
    "letterSpacing",
    "lineHeight",
    "textTransform",
    "wordSpacing",
    "textIndent",
    "whiteSpace",
    "wordWrap",
  ] as const;
  for (const p of props) mirror.style[p] = cs[p];
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.top = "0";
  mirror.style.left = "0";
  mirror.style.overflow = "hidden";
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.wordWrap = "break-word";
  mirror.style.width = ta.clientWidth + "px";

  const value = ta.value;
  const before = value.slice(0, index).replace(/\n$/, "\n\u200b");
  mirror.textContent = before;
  const span = document.createElement("span");
  span.textContent = value.slice(index) || ".";
  mirror.appendChild(span);

  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
  return {
    top: span.offsetTop - ta.scrollTop,
    left: span.offsetLeft - ta.scrollLeft,
    lineHeight: lh,
  };
}

export function RemoteCursors({ textareaRef, text, peers, fontSize, fontFamily }: Props) {
  const mirrorRef = useRef<HTMLDivElement>(null);
  const [positions, setPositions] = useState<Record<number, Pos>>({});
  const [tick, setTick] = useState(0);

  // recompute when text / peers / size / scroll change
  useEffect(() => {
    const ta = textareaRef.current;
    const mirror = mirrorRef.current;
    if (!ta || !mirror) return;
    const next: Record<number, Pos> = {};
    for (const p of peers) {
      try {
        const idx = Math.min(Math.max(0, p.head), text.length);
        next[p.clientId] = measure(ta, mirror, idx);
      } catch {
        // Skip a peer whose caret cannot be measured this frame.
        continue;
      }
    }
    setPositions(next);
  }, [text, peers, fontSize, fontFamily, tick, textareaRef]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const onScroll = () => setTick((t) => t + 1);
    const onResize = () => setTick((t) => t + 1);
    ta.addEventListener("scroll", onScroll);
    window.addEventListener("resize", onResize);
    return () => {
      ta.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [textareaRef]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div ref={mirrorRef} aria-hidden />
      {peers.map((p) => {
        const pos = positions[p.clientId];
        if (!pos) return null;
        return (
          <div key={p.clientId} className="absolute" style={{ top: pos.top, left: pos.left }}>
            <div style={{ width: 2, height: pos.lineHeight, background: p.color }} />
            <div
              className="absolute -top-[14px] left-0 whitespace-nowrap rounded px-1 py-[1px] text-[10px] font-medium text-white shadow"
              style={{ background: p.color }}
            >
              {p.name}
            </div>
          </div>
        );
      })}
    </div>
  );
}
