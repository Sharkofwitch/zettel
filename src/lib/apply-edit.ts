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
