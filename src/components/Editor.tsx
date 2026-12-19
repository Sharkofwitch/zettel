import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

// The writing surface: a transparent textarea over a painted backdrop.
//
// Drift between caret and glyphs was the old editor's core defect, so
// the metrics are locked together by construction:
//  - backdrop and textarea share font, size, line-height, padding and
//    wrapping rules, and nothing in the backdrop may change a glyph's
//    advance width (colour, background and underline only — no bold,
//    no italic, no different family);
//  - the backdrop's inner width is set to the textarea's clientWidth
//    (scrollbar included in the measurement), so both wrap at exactly
//    the same column;
//  - the backdrop is translated by the textarea's scrollTop instead of
//    scrolling itself, so there is one scroll position, not two.
//
// Focus mode dims every paragraph except the one holding the caret
// (optionally: every sentence except the current one) by fading the
// backdrop spans — layout never moves, so nothing flickers or jumps.
//
// Typewriter mode measures the real caret position with a mirror
// element (wrapped lines included) and eases the scroll so the caret
// line rests at mid-height. It reacts to typing and keyboard caret
// movement only — clicking or selecting never tears the scroll away.

export type EditorProps = {
  value: string;
  onChange: (v: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  fontSize: number;
  serif: boolean;
  focus: boolean;
  focusSentence: boolean;
  typewriter: boolean;
  styleCheck: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  onPaste?: React.ClipboardEventHandler<HTMLTextAreaElement>;
  onCaret?: (start: number, end: number) => void;
  onTyping?: () => void;
  /** 1-based source line at the top of the viewport (split sync). */
  onTopLine?: (line: number) => void;
  /** Raw scroll position, so the parent can restore it across
   *  mode switches that unmount this editor. */
  onScrollTop?: (top: number) => void;
  /** Staged inside a plate (product page): compact padding so the
   *  text fits the plate, and wheel/touch scroll chains to the page
   *  instead of being trapped by the textarea. Defaults preserve the
   *  full-screen editor exactly. */
  embedded?: boolean;
  readOnly?: boolean;
  /** Caret position the backdrop starts from (focus dimming). */
  initialCaret?: number;
};

const LINE_HEIGHT = 1.75;
const PAD_X = 4;
const PAD_TOP = 24;

type Token = { text: string; cls?: string; at: number };
type LineInfo = { text: string; at: number; tokens: Token[]; para: number };

const FILLER = new Set([
  "very", "really", "just", "quite", "actually", "basically", "literally",
  "simply", "totally", "extremely", "sehr", "wirklich", "eigentlich",
  "einfach", "halt", "eben", "quasi", "irgendwie",
]);

function tokenizeLine(
  line: string,
  at: number,
  inFence: boolean,
  styleCheck: boolean,
): Token[] {
  if (inFence) return [{ text: line, cls: "src-code", at }];
  const tokens: Token[] = [];
  let rest = line;
  let pos = at;
  const push = (text: string, cls?: string) => {
    if (text) tokens.push({ text, cls, at: pos });
    pos += text.length;
  };

  const heading = rest.match(/^(#{1,6}\s+)(.*)$/);
  if (heading) {
    push(heading[1], "src-mark");
    push(heading[2], "src-h");
    return tokens;
  }
  if (/^\s*---\s*$/.test(rest)) {
    push(rest, "src-break");
    return tokens;
  }
  const prefix = rest.match(/^(\s*(?:>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+))/);
  if (prefix) {
    push(prefix[1], "src-mark");
    rest = rest.slice(prefix[1].length);
  }

  const inline =
    /(`[^`]+`)|(\*\*[^*]+\*\*)|(__[^_]+__)|(\*[^*\n]+\*)|(_[^_\n]+_)|(~~[^~]+~~)|(==[^=]+==)|(!\[[^\]]*\]\([^)]*\))|(\[\[[^\]]+\]\])|(\[[^\]]+\]\([^)]*\))|(\[\^[^\]]+\])|(\$\$?[^$\n]+\$\$?)|(?<![\w#])(#[A-Za-z][\w/-]*)|(<\/?[A-Za-z][^>]*>)/g;
  let last = 0;
  for (const m of rest.matchAll(inline)) {
    const i = m.index ?? 0;
    if (i > last) pushProse(rest.slice(last, i));
    const cls = m[1]
      ? "src-code-inline"
      : m[2] || m[3]
        ? "src-strong"
        : m[4] || m[5]
          ? "src-em"
          : m[6]
            ? "src-strike"
            : m[7]
              ? "src-highlight"
              : m[8]
                ? "src-image"
                : m[9]
                  ? "src-wiki"
                  : m[10]
                    ? "src-link"
                    : m[11]
                      ? "src-footnote"
                      : m[12]
                        ? "src-math"
                        : m[13]
                          ? "src-tag"
                          : "src-html";
    push(m[0], cls);
    last = i + m[0].length;
  }
  if (last < rest.length) pushProse(rest.slice(last));
  return tokens;

  function pushProse(s: string) {
    if (!styleCheck) {
      push(s);
      return;
    }
    // Honest, simple style hints: adverbs and filler words get a
    // dotted underline. No grammar claims, no fake analysis.
    for (const part of s.split(/(\b[\p{L}][\p{L}'-]*\b)/u)) {
      if (!part) continue;
      const lower = part.toLowerCase();
      if (/^\p{L}+ly$/u.test(lower) && lower.length > 4) push(part, "src-style-adv");
      else if (FILLER.has(lower)) push(part, "src-style-filler");
      else push(part);
    }
  }
}

function buildLines(value: string, styleCheck: boolean): LineInfo[] {
  const lines = value.split("\n");
  const out: LineInfo[] = [];
  let offset = 0;
  let inFence = false;
  let para = 0;
  lines.forEach((line, i) => {
    const fence = /^\s*(```|~~~)/.test(line);
    if (line.trim() === "" && i > 0) para++;
    out.push({
      text: line,
      at: offset,
      para,
      tokens: fence
        ? [{ text: line, cls: "src-mark", at: offset }]
        : tokenizeLine(line, offset, inFence, styleCheck),
    });
    if (fence) inFence = !inFence;
    offset += line.length + 1;
  });
  return out;
}

/** Sentence range [start, end) around the caret, within its paragraph. */
function sentenceRange(value: string, caret: number): [number, number] {
  const paraStart = value.lastIndexOf("\n\n", caret - 1) + 2;
  const paraEndIdx = value.indexOf("\n\n", caret);
  const paraEnd = paraEndIdx === -1 ? value.length : paraEndIdx;
  const before = value.slice(paraStart, caret);
  const after = value.slice(caret, paraEnd);
  const startMatch = before.match(/[\s\S]*[.!?…]["'”’)]?\s+/);
  const start = paraStart + (startMatch ? startMatch[0].length : 0);
  const endMatch = after.match(/^[\s\S]*?[.!?…]["'”’)]?(?=\s|$)/);
  const end = caret + (endMatch ? endMatch[0].length : after.length);
  return [start, end];
}

const BackdropLine = memo(function BackdropLine({
  line,
  dimmed,
  sentence,
}: {
  line: LineInfo;
  dimmed: boolean;
  sentence: [number, number] | null;
}) {
  return (
    <div data-line className="zet-editor-line" style={{ opacity: dimmed ? 0.26 : 1 }}>
      {line.tokens.length === 0 ? (
        " "
      ) : (
        line.tokens.map((t, i) => {
          const inSentence =
            !sentence || (t.at + t.text.length > sentence[0] && t.at < sentence[1]);
          return (
            <span
              key={i}
              className={t.cls}
              style={sentence && !inSentence ? { opacity: 0.26 } : undefined}
            >
              {t.text}
            </span>
          );
        })
      )}
    </div>
  );
});

/** Undo-safe edit: execCommand keeps the native undo stack alive. */
export function applyEdit(
  ta: HTMLTextAreaElement,
  start: number,
  end: number,
  replacement: string,
  selStart: number,
  selEnd: number,
) {
  ta.focus();
  ta.setSelectionRange(start, end);
  let ok = false;
  try {
    ok = document.execCommand("insertText", false, replacement);
  } catch {
    ok = false;
  }
  if (!ok) {
    ta.setRangeText(replacement, start, end, "end");
    ta.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }
  ta.setSelectionRange(selStart, selEnd);
}

const PAIRS: Record<string, string> = {
  "(": ")",
  "[": "]",
  "{": "}",
  '"': '"',
  "'": "'",
  "`": "`",
  "*": "*",
  _: "_",
};

export function Editor(p: EditorProps) {
  const [caret, setCaret] = useState(p.initialCaret ?? 0);
  const [innerWidth, setInnerWidth] = useState<number | undefined>(undefined);
  const backdropInnerRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const animRef = useRef(0);
  const topLineRaf = useRef(0);
  // Set by keyboard caret movement / jumps; consumed by the caret
  // effect once the mirror has re-rendered at the new position.
  // Centring from the keydown handler itself measured the stale
  // mirror — Ctrl+Home/End moved the caret off-screen and the
  // view never followed.
  const wantCentre = useRef(false);
  // Keyboard caret movement centres instantly: the 190ms ease
  // restarted on every ArrowDown, so fast movement lagged behind
  // the caret and only settled after the keys stopped.
  const wantCentreInstant = useRef(false);
  const wantVisible = useRef(false);

  const lines = useMemo(() => buildLines(p.value, p.styleCheck), [p.value, p.styleCheck]);
  const caretPara = useMemo(() => {
    let para = 0;
    for (const l of lines) {
      if (l.at <= caret) para = l.para;
      else break;
    }
    return para;
  }, [lines, caret]);
  const sentence = useMemo(
    () => (p.focus && p.focusSentence ? sentenceRange(p.value, caret) : null),
    [p.focus, p.focusSentence, p.value, caret],
  );

  const padTop = p.embedded
    ? p.typewriter
      ? "176px"
      : "14px"
    : p.typewriter
      ? "42dvh"
      : `${PAD_TOP}px`;
  const padBottom = p.embedded
    ? p.typewriter
      ? "176px"
      : "14px"
    : p.typewriter
      ? "46dvh"
      : "38dvh";
  const fontFamily = p.serif ? "var(--font-serif)" : "var(--font-mono)";
  const sharedStyle: React.CSSProperties = {
    fontSize: `${p.fontSize}px`,
    fontFamily,
    lineHeight: LINE_HEIGHT,
    padding: `${padTop} ${PAD_X}px ${padBottom} ${PAD_X}px`,
  };

  const syncBackdrop = useCallback((ta: HTMLTextAreaElement) => {
    const inner = backdropInnerRef.current;
    if (inner) inner.style.transform = `translateY(${-ta.scrollTop}px)`;
  }, []);

  // Backdrop wraps where the textarea wraps: same content width.
  useEffect(() => {
    const ta = p.textareaRef.current;
    if (!ta) return;
    const measure = () => {
      setInnerWidth(ta.clientWidth);
      syncBackdrop(ta);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ta);
    return () => ro.disconnect();
  }, [p.textareaRef, syncBackdrop, p.typewriter]);

  const centreCaret = useCallback(
    (animate = true) => {
      const ta = p.textareaRef.current;
      const mirror = mirrorRef.current;
      if (!ta || !mirror) return;
      const marker = mirror.querySelector<HTMLElement>("[data-caret]");
      if (!marker) return;
      const caretY = marker.offsetTop;
      const target = Math.max(
        0,
        Math.min(
          ta.scrollHeight - ta.clientHeight,
          caretY - ta.clientHeight / 2 + (p.fontSize * LINE_HEIGHT) / 2,
        ),
      );
      cancelAnimationFrame(animRef.current);
      if (!animate || Math.abs(target - ta.scrollTop) < 2) {
        ta.scrollTop = target;
        syncBackdrop(ta);
        return;
      }
      const from = ta.scrollTop;
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 190);
        const eased = 1 - Math.pow(1 - k, 3);
        ta.scrollTop = from + (target - from) * eased;
        syncBackdrop(ta);
        if (k < 1) animRef.current = requestAnimationFrame(step);
      };
      animRef.current = requestAnimationFrame(step);
    },
    [p.textareaRef, p.fontSize, syncBackdrop],
  );

  // Centre once when typewriter switches on.
  const wasTypewriter = useRef(false);
  useEffect(() => {
    if (p.typewriter && !wasTypewriter.current) {
      requestAnimationFrame(() => centreCaret(false));
    }
    wasTypewriter.current = p.typewriter;
  }, [p.typewriter, centreCaret]);

  const reportTopLine = useCallback(
    (ta: HTMLTextAreaElement) => {
      if (!p.onTopLine || topLineRaf.current) return;
      topLineRaf.current = requestAnimationFrame(() => {
        topLineRaf.current = 0;
        const inner = backdropInnerRef.current;
        if (!inner) return;
        const els = inner.children;
        // First line's offset includes the real top padding (42dvh
        // in typewriter mode) — subtracting a fixed PAD_TOP made
        // the reported top line wrong by a screenful there.
        const base = els.length ? (els[0] as HTMLElement).offsetTop : 0;
        // Anchor 24px below the pane top, matching the preview
        // pane and scrollEditorToLine. Reporting the line at the
        // very top while the preview anchored at 24px disagreed
        // by a line on every split sync.
        // Anchor line rests 24px below the pane top. Its scroll
        // coordinate is padTop + relative offset; with padTop 24
        // the relative anchor is exactly scrollTop. Adding PAD_TOP
        // reported the top line about a line too far.
        const padTopPx = parseFloat(getComputedStyle(ta).paddingTop) || PAD_TOP;
        const anchor = ta.scrollTop + 24 - padTopPx;
        let line = 1;
        for (let i = 0; i < els.length; i++) {
          const el = els[i] as HTMLElement;
          const y = el.offsetTop - base;
          if (y <= anchor) {
            // Fractional line: how far into this (possibly wrapped)
            // source line the anchor sits. Split sync and mode
            // switches use the fraction, so they land on the same
            // line instead of drifting proportionally.
            const frac = el.offsetHeight > 0
              ? Math.min(1, Math.max(0, (anchor - y) / el.offsetHeight))
              : 0;
            line = i + 1 + frac;
          } else break;
        }
        p.onTopLine?.(line);
      });
    },
    [p],
  );

  const onScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    syncBackdrop(e.currentTarget);
    reportTopLine(e.currentTarget);
    p.onScrollTop?.(e.currentTarget.scrollTop);
  };

  // The caret state must track the real selection however it got
  // there — programmatic jumps (quick open, outline, search, the
  // Live tap-to-edit offset) fire no click/select handler we own,
  // and a stale caret left the active paragraph dimmed in Live.
  useEffect(() => {
    const onSelection = () => {
      const ta = p.textareaRef.current;
      if (ta && document.activeElement === ta) {
        setCaret(ta.selectionStart);
        p.onCaret?.(ta.selectionStart, ta.selectionEnd);
      }
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.textareaRef]);

  // Follow the caret after it lands: centre in typewriter mode,
  // otherwise (focus mode, or any jump) scroll only if the caret
  // paragraph is outside the visible band.
  useEffect(() => {
    if (!wantCentre.current && !wantVisible.current && !p.focus && !p.typewriter) return;
    const ta = p.textareaRef.current;
    const mirror = mirrorRef.current;
    const marker = mirror?.querySelector<HTMLElement>("[data-caret]");
    if (!ta || !marker) return;
    if (ta.selectionStart !== ta.selectionEnd && !wantCentre.current) return;
    if (wantCentre.current && p.typewriter) {
      const instant = wantCentreInstant.current;
      wantCentre.current = false;
      wantCentreInstant.current = false;
      wantVisible.current = false;
      centreCaret(!instant);
      return;
    }
    wantCentre.current = false;
    const y = marker.offsetTop;
    const lineH = p.fontSize * LINE_HEIGHT;
    if (y < ta.scrollTop + lineH || y > ta.scrollTop + ta.clientHeight - lineH * 2) {
      ta.scrollTop = Math.max(0, y - ta.clientHeight / 3);
      syncBackdrop(ta);
      p.onScrollTop?.(ta.scrollTop);
    }
    wantVisible.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caret]);

  const onSelect = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    setCaret(ta.selectionStart);
    p.onCaret?.(ta.selectionStart, ta.selectionEnd);
  };

  const onChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    p.onChange(e.target.value);
    setCaret(e.target.selectionStart);
    p.onTyping?.();
    if (p.typewriter) wantCentre.current = true;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    const s = ta.selectionStart;
    const en = ta.selectionEnd;
    const value = ta.value;

    // Keyboard caret movement re-centres in typewriter mode and
    // keeps the caret visible in focus mode — including document
    // jumps (Ctrl/Cmd+Home/End). The caret effect does the actual
    // scrolling once the mirror reflects the new position.
    if (
      [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
        "PageUp",
        "PageDown",
      ].includes(e.key)
    ) {
      if (p.typewriter) {
        wantCentre.current = true;
        wantCentreInstant.current = true;
      } else if (p.focus) wantVisible.current = true;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      const lineStart = value.lastIndexOf("\n", s - 1) + 1;
      if (s === en && !e.shiftKey) {
        applyEdit(ta, s, en, "  ", s + 2, s + 2);
      } else {
        const blockEnd = (() => {
          const n = value.indexOf("\n", en);
          return n === -1 ? value.length : n;
        })();
        const block = value.slice(lineStart, blockEnd);
        const out = e.shiftKey
          ? block.replace(/^ {1,2}/gm, "")
          : block.replace(/^/gm, "  ");
        applyEdit(ta, lineStart, blockEnd, out, lineStart, lineStart + out.length);
      }
      return;
    }

    if (e.key === "Enter" && s === en && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      const lineStart = value.lastIndexOf("\n", s - 1) + 1;
      const line = value.slice(lineStart, s);
      const list = line.match(/^(\s*)([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?(.*)$/);
      const quote = line.match(/^(\s*>\s?)(.*)$/);
      if (list) {
        e.preventDefault();
        if (!list[4].trim()) {
          // Empty item: Enter ends the list instead of extending it.
          applyEdit(ta, lineStart, s, "", lineStart, lineStart);
        } else {
          const marker = /\d/.test(list[2])
            ? `${parseInt(list[2], 10) + 1}${list[2].endsWith(")") ? ")" : "."}`
            : list[2];
          const insert = `\n${list[1]}${marker} ${list[3] ? "[ ] " : ""}`;
          applyEdit(ta, s, en, insert, s + insert.length, s + insert.length);
        }
        if (p.typewriter) wantCentre.current = true;
        return;
      }
      if (quote && quote[2].trim()) {
        e.preventDefault();
        const insert = `\n${quote[1]}`;
        applyEdit(ta, s, en, insert, s + insert.length, s + insert.length);
        if (p.typewriter) wantCentre.current = true;
        return;
      }
    }

    // Auto-pairs: wrap a selection, close over an existing closer,
    // delete both halves together.
    if (e.key.length === 1 && PAIRS[e.key] && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const close = PAIRS[e.key];
      if (s !== en) {
        e.preventDefault();
        const sel = value.slice(s, en);
        applyEdit(ta, s, en, e.key + sel + close, s + 1, en + 1);
        return;
      }
      if (e.key === close && value[s] === close) {
        e.preventDefault();
        ta.setSelectionRange(s + 1, s + 1);
        return;
      }
      // Don't pair apostrophes inside words.
      if (e.key === "'" && /[\p{L}]$/u.test(value.slice(0, s))) return;
      e.preventDefault();
      applyEdit(ta, s, en, e.key + close, s + 1, s + 1);
      return;
    }
    if (e.key === "Backspace" && s === en && s > 0) {
      const before = value[s - 1];
      if (PAIRS[before] && value[s] === PAIRS[before]) {
        e.preventDefault();
        applyEdit(ta, s - 1, s + 1, "", s - 1, s - 1);
      }
    }
  };

  return (
    <div className="relative h-full min-h-0">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          ref={backdropInnerRef}
          className="zet-source-backdrop whitespace-pre-wrap"
          style={{ ...sharedStyle, width: innerWidth, overflowWrap: "break-word" }}
        >
          {lines.map((line, i) => (
            <BackdropLine
              key={i}
              line={line}
              dimmed={p.focus && line.para !== caretPara}
              sentence={p.focus && line.para === caretPara ? sentence : null}
            />
          ))}
        </div>
      </div>
      {/* Mirror for caret measurement: identical metrics, invisible. */}
      <div
        ref={mirrorRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 whitespace-pre-wrap"
        style={{ ...sharedStyle, width: innerWidth, overflowWrap: "break-word" }}
      >
        {p.value.slice(0, caret)}
        <span data-caret>​</span>
        {p.value.slice(caret)}
      </div>
      <textarea
        ref={p.textareaRef}
        value={p.value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => {
          // Repeated ArrowDown: the caret effect centres once, but
          // the browser's own caret-follow scroll fights the
          // animation between repeats and the line drifted off
          // centre. Re-centre on keyup, when the mirror and the
          // native scroll have both settled.
          if (
            p.typewriter &&
            [
              "ArrowUp",
              "ArrowDown",
              "ArrowLeft",
              "ArrowRight",
              "Home",
              "End",
              "PageUp",
              "PageDown",
            ].includes(e.key)
          ) {
            requestAnimationFrame(() => centreCaret(true));
          }
        }}
        onPaste={p.onPaste}
        onScroll={onScroll}
        onSelect={onSelect}
        onClick={onSelect}
        onFocus={onSelect}
        onWheel={() => cancelAnimationFrame(animRef.current)}
        onTouchMove={() => cancelAnimationFrame(animRef.current)}
        autoFocus={p.autoFocus}
        readOnly={p.readOnly}
        spellCheck={false}
        autoCapitalize="sentences"
        placeholder={p.placeholder}
        aria-label="Note editor"
        style={p.embedded ? { ...sharedStyle, overscrollBehavior: "auto" } : sharedStyle}
        className="zet-source scroll-clean relative h-full w-full resize-none overflow-y-auto overscroll-contain bg-transparent outline-none placeholder:text-muted-foreground/50"
      />
    </div>
  );
}
