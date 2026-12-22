// Undo/redo for the slide workbench. The workbench edits the
// whole note source through chunk replacement, so its history is
// whole-source snapshots — bounded, and independent of the main
// editor's native textarea undo (which never sees these edits:
// layout directives and splits are not textarea input at all).
//
// Typing coalesces: the first change of a burst records the
// source before it, further changes within the burst window on
// the same slide do not. Discrete actions (layout, split) always
// record. Any new edit clears the redo stack.

export type WorkbenchHistory = {
  past: string[];
  future: string[];
  /** Burst key of the last recorded typing change, if any. */
  burst: string | null;
  burstAt: number;
};

export const emptyHistory: WorkbenchHistory = { past: [], future: [], burst: null, burstAt: 0 };

const LIMIT = 100;
export const BURST_MS = 900;

/** Record `before` as an undo step for an edit about to happen.
 *  With a burst key, repeat calls inside the window are one step. */
export function recordEdit(
  h: WorkbenchHistory,
  before: string,
  burst: string | null,
  now: number,
): WorkbenchHistory {
  if (burst && h.burst === burst && now - h.burstAt < BURST_MS) {
    return { ...h, burstAt: now };
  }
  return {
    past: [...h.past.slice(-(LIMIT - 1)), before],
    future: [],
    burst,
    burstAt: now,
  };
}

/** Step back: returns the source to restore, or null. */
export function undoEdit(
  h: WorkbenchHistory,
  current: string,
): { history: WorkbenchHistory; source: string } | null {
  const source = h.past[h.past.length - 1];
  if (source === undefined) return null;
  return {
    history: {
      past: h.past.slice(0, -1),
      future: [current, ...h.future].slice(0, LIMIT),
      burst: null,
      burstAt: 0,
    },
    source,
  };
}

/** Step forward again after an undo. */
export function redoEdit(
  h: WorkbenchHistory,
  current: string,
): { history: WorkbenchHistory; source: string } | null {
  const source = h.future[0];
  if (source === undefined) return null;
  return {
    history: {
      past: [...h.past.slice(-(LIMIT - 1)), current],
      future: h.future.slice(1),
      burst: null,
      burstAt: 0,
    },
    source,
  };
}
