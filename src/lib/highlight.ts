import type { HLJSApi } from "highlight.js";

// Lazy-loaded singleton highlight.js instance.
let hljsPromise: Promise<HLJSApi> | null = null;
export let hljsSync: HLJSApi | null = null;
export function getHljs() {
  if (!hljsPromise) {
    hljsPromise = import("highlight.js").then((m) => {
      hljsSync = m.default;
      return hljsSync;
    });
  }
  return hljsPromise;
}

// Map of friendly aliases -> hljs language names where they differ.
export const LANG_ALIAS: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  py: "python",
  yml: "yaml",
  md: "markdown",
};

export const highlightCache = new Map<string, string>();
export const highlightCacheKey = (lang: string, code: string) => `${lang}\n${code}`;

/** Warm the highlight cache so static export markup (no effects)
 *  contains coloured code, like the diagram prerender. */
export async function prerenderHighlight(source: string): Promise<void> {
  const blocks = [...source.matchAll(/```([\w+-]*)\n([\s\S]*?)```/g)];
  if (!blocks.length) return;
  const hljs = await getHljs().catch(() => null);
  if (!hljs) return;
  for (const [, rawLang, rawCode] of blocks) {
    const lang = rawLang.toLowerCase();
    const code = rawCode.replace(/\n$/, "");
    const target = LANG_ALIAS[lang] ?? lang;
    if (target && hljs.getLanguage(target)) {
      try {
        highlightCache.set(
          highlightCacheKey(lang, code),
          hljs.highlight(code, { language: target, ignoreIllegals: true }).value,
        );
      } catch {
        // One unhighlightable block stays plain; the rest still warm.
        continue;
      }
    }
  }
}
