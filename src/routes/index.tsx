import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkdownPreview, type ImageSelection } from "@/components/MarkdownPreview";
import { DEFAULT_FEATURES, type MdFeatures } from "@/lib/md-features";
import { Editor } from "@/components/Editor";
import { applyEdit } from "@/lib/apply-edit";
import { LibraryPanel } from "@/components/LibraryPanel";
import { RemoteCursors } from "@/components/RemoteCursors";
import { useCollab } from "@/lib/use-collab";
import {
  storeImage,
  inlineZettelImagesInHtml,
  imageHashesIn,
  resolveToDataUrl,
  storeDataUrl,
  probeImage,
  resizeImageBlob,
  getImageBlob,
  listImages,
  deleteImage,
} from "@/lib/image-store";
import {
  altFromFilename,
  findImages,
  imagesForOtherTools,
  isGenericAlt,
  serializeImage,
  stripCommentsFenceSafe,
  type ImageRef,
} from "@/lib/image-syntax";
import { ImageToolbar } from "@/components/ImageToolbar";
import { ImageUrlDialog } from "@/components/ImageUrlDialog";
import { SlideLayout } from "@/components/SlideLayout";
import { pdfToMarkdownRich } from "@/lib/pdf-import";
import { ImageEditor } from "@/components/ImageEditor";
import { GUIDE_BEGINNER, GUIDE_ADVANCED, GUIDE_CHEATSHEET } from "@/lib/docs";
import { PresentationMode } from "@/components/PresentationMode";
import { prerenderMermaid } from "@/lib/mermaid-render";
import { prerenderHighlight } from "@/lib/highlight";
import { LearnMode } from "@/components/LearnMode";
import { SlideWorkbench } from "@/components/SlideWorkbench";
import { SettingsPanel } from "@/components/SettingsPanel";
import { ExportPanel } from "@/components/ExportPanel";
import { DocumentPanel } from "@/components/DocumentPanel";
import {
  LIBRARY_KEY,
  makeNote,
  noteTitle,
  noteSnippet,
  proseStats,
  searchNotes,
  tocMarkdown,
  findNoteByTitle,
  outlineOf,
  uniqueNoteName,
  dedupeNoteNames,
  type Library,
  type Note,
} from "@/lib/notes";
import { matchShortcut, shortcutKeys } from "@/lib/shortcuts";
import {
  appendImageToSlide,
  exportPptx,
  hasTitlesDirective,
  setSlideLayout,
  slideIndexAtOffset,
  splitSlides,
  withTitlesDirective,
  type SlideTheme,
} from "@/lib/slides";
import { LAYOUT_NAMES, type SlideLayoutName } from "@/lib/slide-layout";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "zettel — write, present, publish" },
      {
        name: "description",
        content:
          "zettel. Notes for writing and presenting: markdown with LaTeX, diagrams and slides, free in your browser. Your words stay on your device.",
      },
    ],
  }),
  component: Index,
});

const SAMPLE = `# zettel

*Zettel* — German for *a single page*. Write like a document, present like slides: a line of three dashes starts a new slide, then press **Present**.

Your notes live in this browser — many of them, linked with [[double brackets]] and organised with #tags. Press ⌘K to jump between them. Nothing is uploaded; a share link carries the text itself.

---

## Math, set beautifully

$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
$$

Inline math like $E = mc^2$, a footnote[^1], and ==the point== flow naturally with prose.

[^1]: Footnotes collect at the end of the page.

---

## Code and diagrams

\`\`\`ts
type Zettel<T> = { id: string; body: T };
const note: Zettel<string> = { id: "a1", body: "hello" };
\`\`\`

\`\`\`mermaid
flowchart LR
  A[Write] --> B{Render}
  B -->|markdown| C[Page]
  B -->|latex| D[Math]
  B -->|--- + Present| E[Slides]
\`\`\`

> Less interface. More page.

<!-- notes: This whole sample is one note. The dashes made the slides. -->
`;

function templates() {
  const today = new Date().toLocaleDateString();
  const long = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  return [
    { id: "blank", name: "Blank page", hint: "A clean slate", body: `# Untitled\n\n` },
    {
      id: "meeting",
      name: "Meeting notes",
      hint: "Agenda · decisions · actions",
      body: `# Meeting — ${today}\n\n**Attendees:** \n**Goal:** \n\n## Agenda\n1. \n2. \n3. \n\n## Decisions\n- \n\n## Action items\n- [ ] Owner · task · due\n- [ ] Owner · task · due\n\n## Notes\n`,
    },
    {
      id: "daily",
      name: "Daily journal",
      hint: "Today · wins · tomorrow",
      body: `# ${long}\n\n## Three things\n1. \n2. \n3. \n\n## Wins\n- \n\n## Friction\n- \n\n## Tomorrow\n- [ ] One thing for tomorrow\n`,
    },
    {
      id: "spec",
      name: "Product spec",
      hint: "Problem · scope · risks",
      body: `# Spec — \n\n> **Status:** draft · **Owner:** · **Last updated:** ${today}\n\n## Problem\n\n## Goals & non-goals\n\n## Proposed solution\n\n## Open questions\n- \n\n## Risks\n| Risk | Likelihood | Mitigation |\n|---|---|---|\n|  |  |  |\n`,
    },
    {
      id: "math",
      name: "Math problem set",
      hint: "LaTeX-first",
      body: `# Problem set\n\n## 1.\n\nProve that for all $n \\in \\NN$,\n$$\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}.$$\n\n**Solution.** \n\n## 2.\n\nEvaluate $\\int_0^1 x^2\\,dx$.\n\n**Solution.** \n`,
    },

    {
      id: "slides-demo",
      name: "Slides demo",
      hint: "Every auto-layout, one note",
      body: `# Write what you want to say
Leave the slides to the text.

<!-- notes: Expected: title. This note must never appear on the stage. -->

---

## The starting point

Headings, paragraphs, lists, images — the layout follows the words.
Nothing to drag into place, no text boxes to push around.

<!-- notes: Expected: title-text. -->

---

## One image, one thought

- Drop, paste or pick — the image is simply there
- Size and alignment live in the markdown line
- Editing is an offer, not a toll booth

![Gold and green gradient](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='800'%20height='1000'%3E%3Cdefs%3E%3ClinearGradient%20id='g'%20x1='0'%20y1='0'%20x2='1'%20y2='1'%3E%3Cstop%20offset='0'%20stop-color='%23b08d4f'/%3E%3Cstop%20offset='1'%20stop-color='%234f6b4a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width='800'%20height='1000'%20fill='url%28%23g%29'/%3E%3C/svg%3E "Placeholder — drop your own image here"){ratio=800x1000}

<!-- notes: Expected: split-right, because the image follows the text. -->

---

![Green and gold gradient](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='800'%20height='1000'%3E%3Cdefs%3E%3ClinearGradient%20id='g'%20x1='0'%20y1='0'%20x2='0'%20y2='1'%3E%3Cstop%20offset='0'%20stop-color='%234f6b4a'/%3E%3Cstop%20offset='1'%20stop-color='%23b08d4f'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width='800'%20height='1000'%20fill='url%28%23g%29'/%3E%3C/svg%3E){ratio=800x1000}

## Left, because the image comes first

Source order decides the side. Put the image before the text and it
stands on the left — no directive, no setting.

<!-- notes: Expected: split-left. -->

---

# The stage belongs to the image
One sentence is enough as an overlay.

![Wide gradient](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='1600'%20height='900'%3E%3Cdefs%3E%3ClinearGradient%20id='g'%20x1='0'%20y1='0'%20x2='1'%20y2='1'%3E%3Cstop%20offset='0'%20stop-color='%232b2620'/%3E%3Cstop%20offset='1'%20stop-color='%23b08d4f'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width='1600'%20height='900'%20fill='url%28%23g%29'/%3E%3C/svg%3E){ratio=1600x900}

<!-- notes: Expected: image-full with the overlay bottom left. -->

---

## Two sides of one thing

### Embedded
- Works offline
- Travels in every export
- Costs storage on the device

### Linked
- Keeps the note small
- Needs the network and a foreign server
- Can change or disappear

<!-- notes: Expected: two-column from the two ### groups. -->

---

> The best slide is the one nobody had to format.
> It grows out of what the text already says.

— the rulebook, first sentence

<!-- notes: Expected: quote with its source line. -->

---

## Numbers, as bars

\`\`\`chart
Writing, 12
Formatting, 3
Presenting, 7
\`\`\`

<!-- notes: Expected: chart. -->

---

## What the rulebook recognises

- Title and subtitle
- Image with text, left or right
- Image full-bleed with an overlay
- Two columns, quote, code, table, chart
- A large list — and in doubt: as before

<!-- notes: Expected: list. -->

---

## Export, honestly

| Target | Images | Notes |
|---|---|---|
| HTML / PDF | embedded | invisible |
| .pptx | on the slide | in the notes field |
| Share link | stay behind | travel, with a warning |
| Bundle | all included | included |

<!-- notes: Expected: table. -->

---

<!-- notes: Expected: blank. This slide is a deliberate pause. -->

---

## And when nothing fits

Everything stays as it was: a centred flow, readable size, scrolling
instead of microtext. A paragraph, a list and another thought — mixed
enough that no layout would be honest:

- First point
- Second point

| Mixed | content |
|---|---|
| stays | centred |

The rulebook stays silent then. \`<!-- layout: stack -->\` says the
same by hand.

<!-- notes: Expected: stack, the fallback. The directive above is in backticks, so it is code, not a directive. -->
`,
    },
    {
      id: "readme",
      name: "README",
      hint: "Project starter",
      body: `# project-name\n\n> One-line tagline that sells it.\n\n## Install\n\n\`\`\`bash\nnpm i project-name\n\`\`\`\n\n## Usage\n\n\`\`\`ts\nimport { thing } from "project-name";\nthing();\n\`\`\`\n\n## License\nMIT\n`,
    },
  ];
}

type Mode = "write" | "read" | "split" | "live";
type Theme = "light" | "dark" | "auto";
type Version = {
  id: string;
  at: number;
  text: string;
  name: string;
  label?: string;
  noteId?: string;
};

// Original keys, unchanged. New state only ever adds keys.
const LS = {
  doc: "zet.tel:doc",
  name: "zet.tel:name",
  mode: "zet.tel:mode",
  theme: "zet.tel:theme",
  font: "zet.tel:font",
  serif: "zet.tel:serif",
  focus: "zet.tel:focus",
  versions: "zet.tel:versions",
  features: "zet.tel:features",
  user: "zet.tel:user",
  live: "zet.tel:live",
  welcomed: "zet.tel:welcomed",
  typewriter: "zet.tel:typewriter",
  library: LIBRARY_KEY,
  focusSentence: "zet.tel:focus-sentence",
  styleCheck: "zet.tel:style-check",
  goal: "zet.tel:goal-words",
  libraryOpen: "zet.tel:library-open",
  splitSync: "zet.tel:split-sync",
  autoLayout: "zet.tel:auto-layout",
  slideTheme: "zet.tel:slide-theme",
};

type LiveConfig = { alwaysEditing: boolean; autoPreview: boolean; mobileDefault: boolean };
const DEFAULT_LIVE: LiveConfig = { alwaysEditing: false, autoPreview: true, mobileDefault: true };

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

// Thrown values are not always Errors; keep the message when there is one.
function errorText(e: unknown): string {
  if ((typeof e === "object" || typeof e === "function") && e !== null && "message" in e) {
    const message = (e as { message: unknown }).message;
    if (message !== null && message !== undefined) return String(message);
  }
  return String(e);
}

function Index() {
  const navigate = useNavigate();
  const [notes, setNotes] = useState<Note[]>(() => [makeNote("zettel.md", SAMPLE)]);
  const [activeId, setActiveId] = useState(() => notes[0]?.id ?? "");
  const [mode, setMode] = useState<Mode>("write");
  const [theme, setTheme] = useState<Theme>("auto");
  const [fontSize, setFontSize] = useState(16);
  const [serifEditor, setSerifEditor] = useState(true);
  const [focus, setFocusState] = useState(false);
  const [focusSentence, setFocusSentence] = useState(false);
  const [typewriter, setTypewriter] = useState(false);
  const [styleCheck, setStyleCheck] = useState(false);
  const [goalWords, setGoalWords] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryTag, setLibraryTag] = useState<string | null>(null);
  const [splitSync, setSplitSync] = useState(true);
  const [versions, setVersions] = useState<Version[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [menu, setMenu] = useState<null | "more" | "versions" | "insert">(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [features, setFeatures] = useState<MdFeatures>(DEFAULT_FEATURES);
  const [userName, setUserName] = useState("");
  const [editingImage, setEditingImage] = useState<File | null>(null);
  const [showToolbar, setShowToolbar] = useState(true);
  const [liveEditing, setLiveEditing] = useState(false);
  const [liveConfig, setLiveConfig] = useState<LiveConfig>(DEFAULT_LIVE);
  const [presentation, setPresentation] = useState(false);
  const [workbenchIndex, setWorkbenchIndex] = useState<number | null>(null);
  const [learn, setLearn] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [docPanelOpen, setDocPanelOpen] = useState(false);
  const [docPanelSection, setDocPanelSection] = useState<"create" | "templates">("create");
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [selection, setSelection] = useState<[number, number]>([0, 0]);
  const [topLine, setTopLine] = useState(1);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareHasImages, setShareHasImages] = useState(false);
  const [shareHasNotes, setShareHasNotes] = useState(false);
  const [shareHasLinked, setShareHasLinked] = useState(false);
  const [autoLayout, setAutoLayout] = useState(true);
  const [slideTheme, setSlideTheme] = useState<SlideTheme>("paper");
  const [presentSubtitles, setPresentSubtitles] = useState(false);
  const [actionToast, setActionToast] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [imageUrlDialog, setImageUrlDialog] = useState<{
    slideIndex?: number;
    replaceText?: string;
    initialUrl?: string;
  } | null>(null);
  const [selectedImage, setSelectedImage] = useState<ImageRef | null>(null);
  const [editingImageTarget, setEditingImageTarget] = useState<ImageRef | null>(null);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const lastTouchedLine = useRef(1);
  const shrinkChoice = useRef<boolean | null>(null);
  // Reading position survives mode switches (which unmount panes):
  // editor scroll, preview scroll and the top source line — as a
  // fractional line, plus which pane last set it. The source
  // matters: scrolling the preview to paragraph 16 and switching
  // to Write must land the editor (and caret) there, not at the
  // editor's stale scrollTop from before.
  const paneScroll = useRef<{
    editor: number;
    preview: number;
    line: number;
    source: "editor" | "preview";
  }>({ editor: 0, preview: 0, line: 1, source: "editor" });
  // One guard per pane, not one global timestamp: a global guard
  // meant jumpToLine (editor -> preview) also muted the editor's
  // own next scroll reports for 180ms, so during a continuous
  // wheel the preview systematically lagged 2-4 paragraphs behind
  // and the final position was never reported. Each programmatic
  // scroll now mutes only the pane it moves.
  const syncGuard = useRef({ editor: 0, preview: 0 });
  // Latest line each pane reported, plus a retry timer: a user
  // scroll that lands inside the 180ms programmatic guard used
  // to be dropped entirely, so a small final scroll never synced
  // and the panes stayed paragraphs apart. The retry replays the
  // latest reported line once the guard expires.
  const lastPaneLine = useRef({ editor: 1, preview: 1 });
  const syncRetry = useRef<{ editor: number; preview: number }>({ editor: 0, preview: 0 });
  // After an outline jump the heading is the active one, even
  // though the viewport top still shows the previous section
  // (the jump centres the heading). The pin holds until the
  // reader scrolls manually again.
  const [outlinePin, setOutlinePin] = useState<number | null>(null);
  const outlinePinAt = useRef(0);

  const active = notes.find((n) => n.id === activeId) ?? notes[0];
  const text = active?.text ?? "";
  const filename = active?.name ?? "untitled.md";

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  // Last caret/selection in the editor, mirrored so closing any
  // overlay can hand focus back exactly where writing stopped.
  const caretRef = useRef<[number, number]>([0, 0]);
  // One focus-return path for every overlay close, however it was
  // triggered (Escape, Done, scrim): panels unmount on close and
  // the browser drops focus to <body>, and a single rAF focus can
  // lose that race. Retry briefly, but only while focus is still
  // nowhere — never steal it back from a deliberate click.
  const focusEditor = useCallback(() => {
    // Force, do not negotiate: closing an overlay is the user's
    // explicit "back to writing", and the element still holding
    // focus at that moment is exactly the invoker (the More
    // button, a panel input) — an earlier guard that refused to
    // steal from a connected element therefore refused in
    // precisely the cases that mattered, and typing was lost.
    const attempt = (force: boolean) => {
      const ta = editorRef.current;
      if (!ta || document.activeElement === ta) return;
      if (!force) {
        const ae = document.activeElement;
        if (ae && ae !== document.body && ae.isConnected) return;
      }
      ta.focus({ preventScroll: true });
      const [s, e] = caretRef.current;
      const max = ta.value.length;
      try {
        ta.setSelectionRange(Math.min(s, max), Math.min(e, max));
      } catch {
        // Selection restore is best-effort; focus already landed.
        return;
      }
    };
    attempt(true);
    requestAnimationFrame(() => attempt(true));
    window.setTimeout(() => attempt(true), 60);
    // Late retry only fills a vacuum; by then a deliberate click
    // elsewhere must win.
    window.setTimeout(() => attempt(false), 180);
  }, []);
  const chromeTimer = useRef<number | null>(null);
  const lastSnapText = useRef("");
  const stateRef = useRef({ notes, activeId, versions });
  stateRef.current = { notes, activeId, versions };

  const toastSeq = useRef(0);
  const flash = useCallback((s: string) => {
    const id = ++toastSeq.current;
    setToast(s);
    window.setTimeout(() => {
      if (toastSeq.current === id) setToast(null);
    }, 3200);
  }, []);

  // Print cleanup must never depend on afterprint alone: some
  // browsers (and test browsers with no visible native dialog)
  // never fire it, leaving a hidden frame holding focus, a stale
  // toast and a More button that seems dead. Cleanup is therefore
  // idempotent and reachable from afterprint, from the parent
  // window regaining focus, from the first pointer/key interaction
  // that reaches the page after printing was requested (proof the
  // native dialog is not modal over us), and from a failsafe
  // timeout. It removes the frame and toast and resets menu state
  // without swallowing the interaction that triggered it, so the
  // very click that cleans up still opens the menu.
  const printCleanup = useRef<null | (() => void)>(null);
  const openPrintDocument = async (html: string, message: string) => {
    printCleanup.current?.();
    document.querySelectorAll("iframe[data-zet-print]").forEach((el) => el.remove());
    setMenu(null);
    const iframe = document.createElement("iframe");
    iframe.dataset.zetPrint = "1";
    iframe.setAttribute("aria-hidden", "true");
    iframe.tabIndex = -1;
    iframe.style.cssText =
      "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none";
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument;
    if (!doc) {
      iframe.remove();
      flash("Print failed");
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    const win = iframe.contentWindow;
    if (!win) {
      iframe.remove();
      flash("Print failed");
      return;
    }
    let done = false;
    let armed = false;
    const timers: number[] = [];
    const cleanup = () => {
      if (done) return;
      done = true;
      timers.forEach((t) => window.clearTimeout(t));
      win.removeEventListener("afterprint", cleanup);
      window.removeEventListener("afterprint", cleanup);
      window.removeEventListener("focus", onInteract);
      window.removeEventListener("pointerdown", onInteract, true);
      window.removeEventListener("keydown", onInteract, true);
      document.removeEventListener("visibilitychange", onVisible);
      iframe.remove();
      if (printCleanup.current === cleanup) printCleanup.current = null;
      setMenu(null);
      setToast((t) => (t === message ? null : t));
      try {
        window.focus();
      } catch {
        // Refocus is best-effort; cleanup is already done.
        return;
      }
    };
    const onInteract = () => {
      if (armed) cleanup();
    };
    const onVisible = () => {
      if (armed && document.visibilityState === "visible") cleanup();
    };
    printCleanup.current = cleanup;
    win.addEventListener("afterprint", cleanup);
    window.addEventListener("afterprint", cleanup);
    window.addEventListener("focus", onInteract);
    window.addEventListener("pointerdown", onInteract, true);
    window.addEventListener("keydown", onInteract, true);
    document.addEventListener("visibilitychange", onVisible);
    flash(message);
    try {
      await doc.fonts?.ready;
    } catch {
      // Font loading is best-effort; print with what is ready.
      void 0;
    }
    if (done) return;
    timers.push(
      window.setTimeout(() => {
        armed = true;
        try {
          win.focus();
          win.print();
        } catch {
          cleanup();
          return;
        }
        // Failsafe: even with no afterprint, no focus return and
        // no interaction, the frame and toast cannot outlive this.
        timers.push(window.setTimeout(cleanup, 30_000));
      }, 350),
    );
  };

  const safeSet = useCallback((key: string, value: string): boolean => {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      // Quota or private mode: say so, loudly, with a way out.
      setSaveError(
        "This browser refused to save (storage full or blocked). Export a bundle to keep your notes safe.",
      );
      return false;
    }
  }, []);

  const setText = useCallback((value: string) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === stateRef.current.activeId ? { ...n, text: value } : n)),
    );
  }, []);
  const setFilename = useCallback((name: string) => {
    setNotes((prev) => prev.map((n) => (n.id === stateRef.current.activeId ? { ...n, name } : n)));
  }, []);
  // On blur a renamed note becomes unique again (counter if another
  // note already carries the name), so exports stay distinct.
  const normalizeFilename = useCallback(() => {
    const current = stateRef.current.notes.find((n) => n.id === stateRef.current.activeId);
    if (!current) return;
    const others = stateRef.current.notes.filter((n) => n.id !== current.id).map((n) => n.name);
    const unique = uniqueNoteName(current.name, current.text, others);
    if (unique !== current.name) setFilename(unique);
  }, [setFilename]);

  // Remote room text: keep the local caret where it was, shifted by
  // whatever changed before it, instead of losing the selection.
  const applyRemoteText = useCallback(
    (value: string) => {
      const ta = editorRef.current;
      const current =
        stateRef.current.notes.find((n) => n.id === stateRef.current.activeId)?.text ?? "";
      if (ta && document.activeElement === ta && current !== value) {
        const s = ta.selectionStart;
        const e = ta.selectionEnd;
        let prefix = 0;
        while (prefix < Math.min(current.length, value.length) && current[prefix] === value[prefix])
          prefix++;
        let suffix = 0;
        while (
          suffix < Math.min(current.length, value.length) - prefix &&
          current[current.length - 1 - suffix] === value[value.length - 1 - suffix]
        )
          suffix++;
        const delta = value.length - current.length;
        const adjust = (pos: number) =>
          pos <= prefix ? pos : pos >= current.length - suffix ? pos + delta : prefix;
        setText(value);
        requestAnimationFrame(() => {
          try {
            ta.setSelectionRange(adjust(s), adjust(e));
          } catch {
            // Caret restore is best-effort after a remote edit.
            return;
          }
        });
      } else {
        setText(value);
      }
    },
    [setText],
  );

  const collab = useCollab(text, applyRemoteText);

  const createNote = useCallback((name: string, body: string, activate = true): Note => {
    // Names are unique across the library (heading-derived for
    // generic names, counter on collision) so exports never clash.
    const unique = uniqueNoteName(
      name,
      body,
      stateRef.current.notes.map((n) => n.name),
    );
    const note = makeNote(unique, body);
    setNotes((prev) => [note, ...prev]);
    stateRef.current = { ...stateRef.current, notes: [note, ...stateRef.current.notes] };
    if (activate) {
      setActiveId(note.id);
      stateRef.current = { ...stateRef.current, activeId: note.id };
      setLibraryTag(null);
      paneScroll.current = { editor: 0, preview: 0, line: 1, source: "editor" };
      setTopLine(1);
      setOutlinePin(null);
    }
    return note;
  }, []);

  const openNote = useCallback(
    (id: string) => {
      if (collab.state.enabled && id !== stateRef.current.activeId) {
        collab.stop();
        flash("Room closed — it belonged to the previous note");
      }
      setNotes((prev) =>
        prev.map((n) => (n.id === stateRef.current.activeId ? { ...n, updatedAt: Date.now() } : n)),
      );
      setActiveId(id);
      stateRef.current = { ...stateRef.current, activeId: id };
      setLiveEditing(false);
      // A leftover tag filter must not hide the note just opened.
      setLibraryTag(null);
      paneScroll.current = { editor: 0, preview: 0, line: 1, source: "editor" };
      setTopLine(1);
      setOutlinePin(null);
      if (window.innerWidth < 1024) setLibraryOpen(false);
    },
    [collab, flash],
  );

  // ── Hydration: each key independently, so one corrupt value can
  // never take the rest (or the text) down with it. ──────────────
  useEffect(() => {
    const hash = window.location.hash;
    // Intents from the product page (/product): "Start writing",
    // "See it present", "learn markdown". Consumed once and stripped
    // from the URL immediately, so a reload never repeats them.
    const intent = new URLSearchParams(window.location.search).get("intent");
    if (intent) {
      history.replaceState(null, "", window.location.pathname + hash);
      try {
        localStorage.setItem(LS.welcomed, "1");
      } catch {
        // Storage blocked: the intent is still consumed for this visit.
        void 0;
      }
    }
    const lib = readJson<Library>(LS.library);
    let initial: Note[] = [];
    let initialActive = "";
    if (lib && Array.isArray(lib.notes) && lib.notes.length) {
      initial = dedupeNoteNames(
        lib.notes.filter((n) => n && typeof n.text === "string" && typeof n.id === "string"),
      );
      initialActive = initial.some((n) => n.id === lib.activeId)
        ? lib.activeId
        : (initial[0]?.id ?? "");
    }
    if (!initial.length) {
      // Lossless migration: the single document becomes the first
      // note. The old keys are copied, never deleted, and keep being
      // mirrored from the active note below.
      let savedDoc: string | null = null;
      let savedName: string | null = null;
      try {
        savedDoc = localStorage.getItem(LS.doc);
        savedName = localStorage.getItem(LS.name);
      } catch {
        // Unreadable storage: fall through with whatever was read.
        void 0;
      }
      const first = makeNote(savedName || "zettel.md", savedDoc ?? SAMPLE);
      initial = [first];
      initialActive = first.id;
      if (
        !savedDoc &&
        !intent &&
        !localStorage.getItem(LS.welcomed) &&
        !hash.startsWith("#s") &&
        !hash.startsWith("#room=")
      ) {
        // First visit: the product page is its own route now.
        void navigate({ to: "/product", replace: true });
      }
    }
    setNotes(initial);
    setActiveId(initialActive);
    stateRef.current = { notes: initial, activeId: initialActive, versions: [] };

    const m = localStorage.getItem(LS.mode);
    if (m === "write" || m === "split" || m === "read" || m === "live") setMode(m);
    const t = localStorage.getItem(LS.theme);
    if (t === "light" || t === "dark" || t === "auto") setTheme(t);
    const fs = Number(localStorage.getItem(LS.font));
    if (fs >= 12 && fs <= 22) setFontSize(fs);
    if (localStorage.getItem(LS.serif) !== null)
      setSerifEditor(localStorage.getItem(LS.serif) === "1");
    // Focus is deliberately not restored: a reload lands on the
    // normal page, never silently inside focus mode.
    setFocusSentence(localStorage.getItem(LS.focusSentence) === "1");
    setTypewriter(localStorage.getItem(LS.typewriter) === "1");
    setStyleCheck(localStorage.getItem(LS.styleCheck) === "1");
    setGoalWords(Math.max(0, Number(localStorage.getItem(LS.goal)) || 0));
    setSplitSync(localStorage.getItem(LS.splitSync) !== "0");
    setAutoLayout(localStorage.getItem(LS.autoLayout) !== "0");
    const st = localStorage.getItem(LS.slideTheme);
    if (st === "paper" || st === "evening" || st === "gold" || st === "sage") {
      setSlideTheme(st);
    }
    const libOpen = localStorage.getItem(LS.libraryOpen);
    setLibraryOpen(libOpen !== null ? libOpen === "1" : window.innerWidth >= 1280);
    const vs = readJson<Version[]>(LS.versions);
    if (Array.isArray(vs)) setVersions(vs.filter((v) => v && typeof v.text === "string"));
    const fts = readJson<Partial<MdFeatures>>(LS.features);
    if (fts) setFeatures({ ...DEFAULT_FEATURES, ...fts, html: false });
    const un = localStorage.getItem(LS.user);
    if (un) setUserName(un);
    const lv = readJson<Partial<LiveConfig>>(LS.live);
    const liveCfg = { ...DEFAULT_LIVE, ...(lv ?? {}) };
    setLiveConfig(liveCfg);
    if (!m && liveCfg.mobileDefault && window.innerWidth < 768) setMode("live");
    if (liveCfg.alwaysEditing) setLiveEditing(true);
    setHydrated(true);

    // Product-page intents. "Start writing" always creates a new
    // note — words typed into the product page's live editor plate
    // travel with it — and never touches an existing one.
    if (intent === "new") {
      let draft = "";
      try {
        draft = sessionStorage.getItem("zet.tel:product-draft") ?? "";
        sessionStorage.removeItem("zet.tel:product-draft");
      } catch {
        // Unreadable storage: keep whatever draft was read.
        void 0;
      }
      // Draft verbatim, line breaks included.
      const body = draft.trim() ? draft : "# Untitled\n\n";
      const note = makeNote(
        uniqueNoteName(
          "untitled.md",
          body,
          initial.map((n) => n.name),
        ),
        body,
      );
      setNotes((prev) => [note, ...prev]);
      setActiveId(note.id);
      stateRef.current = { ...stateRef.current, activeId: note.id };
      if (m === "read") setMode("write");
      setLiveEditing(true);
      window.setTimeout(() => {
        const ta = editorRef.current;
        if (ta) {
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      }, 80);
    } else if (intent === "present") {
      setPresentation(true);
    } else if (intent === "learn") {
      setLearn(true);
    }

    // Shared text and rooms open as their own note. Your notes are
    // never overwritten by a link someone sent you.
    if (hash.startsWith("#s=") || hash.startsWith("#s2=")) {
      history.replaceState(null, "", window.location.pathname);
      // A share link can arrive as an article (read view) or as a
      // slideshow (present, speaker notes as subtitles). Plain
      // links keep opening in the editor, as they always have.
      const viewMatch = hash.match(/&view=(article|slides)$/);
      const payload = viewMatch ? hash.slice(0, viewMatch.index) : hash;
      const open = (decoded: string) => {
        const note = makeNote(
          uniqueNoteName(
            "shared.md",
            decoded,
            stateRef.current.notes.map((n) => n.name),
          ),
          decoded,
        );
        setNotes((prev) => [note, ...prev]);
        setActiveId(note.id);
        stateRef.current = { ...stateRef.current, activeId: note.id };
        if (viewMatch?.[1] === "article") {
          setMode("read");
          flash("Shared as an article — added to your library, your notes untouched");
        } else if (viewMatch?.[1] === "slides") {
          setPresentSubtitles(true);
          setPresentation(true);
          flash("Shared as a slideshow — speaker notes show as subtitles");
        } else {
          flash("Shared note added to your library — your own notes are untouched");
        }
      };
      if (payload.startsWith("#s=")) {
        try {
          open(decodeURIComponent(escape(atob(decodeURIComponent(payload.slice(3))))));
        } catch {
          flash("That share link could not be read");
        }
      } else {
        decompressText(payload.slice(4))
          .then(open)
          .catch(() => flash("That share link could not be read"));
      }
    } else if (hash.startsWith("#room=")) {
      const room = decodeURIComponent(hash.slice(6));
      const note = makeNote(
        uniqueNoteName(
          `room-${room}.md`,
          "",
          stateRef.current.notes.map((n) => n.name),
        ),
        "",
      );
      setNotes((prev) => [note, ...prev]);
      setActiveId(note.id);
      stateRef.current = { ...stateRef.current, activeId: note.id };
      setTimeout(() => {
        collab.start(room);
        flash(
          `Joined room ${room} as a new note — last writer wins; embedded images stay on each device`,
        );
      }, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Theme
  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    // Deploy marker: lets validation confirm the live build
    // instead of guessing from behaviour (Settings → About
    // shows the same stamp).
    root.dataset.zetBuild = "2026-12-19-r4-product3";
    const apply = () => {
      const want =
        theme === "auto"
          ? window.matchMedia("(prefers-color-scheme: dark)").matches
          : theme === "dark";
      root.classList.toggle("dark", want);
    };
    apply();
    if (theme === "auto") {
      const mql = window.matchMedia("(prefers-color-scheme: dark)");
      mql.addEventListener("change", apply);
      return () => mql.removeEventListener("change", apply);
    }
  }, [theme, hydrated]);

  const persistAll = useCallback(() => {
    const { notes: ns, activeId: aid, versions: vs } = stateRef.current;
    if (!ns.length) return;
    const okLib = safeSet(
      LS.library,
      JSON.stringify({ version: 1, notes: ns, activeId: aid } satisfies Library),
    );
    const current = ns.find((n) => n.id === aid) ?? ns[0];
    // Mirror the active note into the original keys.
    const okDoc = safeSet(LS.doc, current.text);
    safeSet(LS.name, current.name);
    safeSet(LS.versions, JSON.stringify(vs));
    if (okLib && okDoc) {
      setSaved(Date.now());
      setSaveError(null);
    }
  }, [safeSet]);

  // Debounced autosave + flush on the way out.
  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(persistAll, 400);
    return () => window.clearTimeout(t);
  }, [notes, activeId, versions, hydrated, persistAll]);
  useEffect(() => {
    const flush = () => persistAll();
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [persistAll]);

  useEffect(() => {
    if (hydrated) safeSet(LS.mode, mode);
  }, [mode, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.theme, theme);
  }, [theme, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.font, String(fontSize));
  }, [fontSize, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.serif, serifEditor ? "1" : "0");
  }, [serifEditor, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.typewriter, typewriter ? "1" : "0");
  }, [typewriter, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.focusSentence, focusSentence ? "1" : "0");
  }, [focusSentence, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.styleCheck, styleCheck ? "1" : "0");
  }, [styleCheck, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.goal, String(goalWords));
  }, [goalWords, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.libraryOpen, libraryOpen ? "1" : "0");
  }, [libraryOpen, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.splitSync, splitSync ? "1" : "0");
  }, [splitSync, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.autoLayout, autoLayout ? "1" : "0");
  }, [autoLayout, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.slideTheme, slideTheme);
  }, [slideTheme, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.features, JSON.stringify(features));
  }, [features, hydrated, safeSet]);
  useEffect(() => {
    if (hydrated) safeSet(LS.live, JSON.stringify(liveConfig));
  }, [liveConfig, hydrated, safeSet]);
  useEffect(() => {
    if (!hydrated) return;
    if (userName) safeSet(LS.user, userName);
    else
      try {
        localStorage.removeItem(LS.user);
      } catch {
        // Storage blocked: the in-memory name is already cleared.
        void 0;
      }
    if (userName) collab.setName(userName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userName, hydrated]);

  const stats = useMemo(() => proseStats(text), [text]);
  const slideCount = useMemo(() => splitSlides(text, autoLayout).length, [text, autoLayout]);
  const selectionWords = useMemo(() => {
    const [s, e] = selection;
    return e > s ? proseStats(text.slice(s, e)).words : 0;
  }, [selection, text]);

  const snapshot = useCallback(
    (label?: string, of?: { text: string; name: string; noteId?: string }) => {
      const current = stateRef.current.notes.find((n) => n.id === stateRef.current.activeId);
      const v: Version = {
        id: Math.random().toString(36).slice(2, 9),
        at: Date.now(),
        text: of?.text ?? current?.text ?? "",
        name: of?.name ?? current?.name ?? "untitled.md",
        label,
        noteId: of?.noteId ?? current?.id,
      };
      lastSnapText.current = v.text;
      setVersions((prev) => {
        // Bounded by count and by total size, so history can never
        // silently eat the storage the notes themselves need.
        const next = [v, ...prev];
        let total = 0;
        return next.filter((x, i) => {
          total += x.text.length;
          return i < 30 && total <= 900_000;
        });
      });
      if (label !== "auto") flash("Snapshot saved");
    },
    [flash],
  );

  // Auto-snapshot on a steady clock (not reset by every keystroke).
  useEffect(() => {
    if (!hydrated) return;
    const id = window.setInterval(() => {
      const current = stateRef.current.notes.find((n) => n.id === stateRef.current.activeId);
      if (
        current &&
        current.text &&
        current.text !== lastSnapText.current &&
        Math.abs(current.text.length - lastSnapText.current.length) > 40
      ) {
        snapshot("auto");
      }
    }, 120_000);
    return () => window.clearInterval(id);
  }, [hydrated, snapshot]);

  const restore = (v: Version) => {
    snapshot("before restore");
    setText(v.text);
    setFilename(v.name);
    setMenu(null);
    flash("Version restored into this note");
  };

  const deleteNote = (id: string) => {
    const note = stateRef.current.notes.find((n) => n.id === id);
    if (!note) return;
    snapshot("before delete", { text: note.text, name: note.name, noteId: note.id });
    // Deterministic, no side effects inside a state updater: the
    // next library and the next active note are decided here, so
    // deleting the active note lands cleanly on its neighbour.
    const remaining = stateRef.current.notes.filter((n) => n.id !== id);
    const next = remaining.length ? remaining : [makeNote("untitled.md", "# Untitled\n\n")];
    const wasActive = id === stateRef.current.activeId;
    const nextActiveId = wasActive ? next[0].id : stateRef.current.activeId;
    stateRef.current = { ...stateRef.current, notes: next, activeId: nextActiveId };
    setNotes(next);
    if (wasActive) {
      setActiveId(nextActiveId);
      paneScroll.current = { editor: 0, preview: 0, line: 1, source: "editor" };
      setTopLine(1);
      setOutlinePin(null);
    }
    flash("Note deleted — a snapshot is in history");
  };

  // ── Import: everything lands as a new note, never over one ─────
  const openFile = (file: File) => {
    const name = file.name.toLowerCase();
    if (file.type.startsWith("image/")) {
      // An image opened as a file inserts into the current note
      // immediately; editing is an offer on the image afterwards.
      void insertImageFiles([file], { kind: "end" });
      return;
    }
    if (name.endsWith(".pdf") || file.type === "application/pdf") {
      flash("Importing PDF…");
      pdfToMarkdownRich(file)
        .then((res) => {
          createNote(file.name.replace(/\.pdf$/i, ".md"), res.markdown);
          flash(
            `PDF imported as a new note — ${res.pages} pages, ${res.images} image${res.images === 1 ? "" : "s"}`,
          );
        })
        .catch((e: unknown) => flash(`PDF failed: ${errorText(e)}`));
      return;
    }
    if (name.endsWith(".json")) {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const data = JSON.parse(String(reader.result ?? "{}"));
          if (data?.version === 2 && Array.isArray(data.notes)) {
            if (data.images && typeof data.images === "object") {
              for (const dataUrl of Object.values(data.images) as string[]) {
                await storeDataUrl(dataUrl).catch(() => undefined);
              }
            }
            const taken = stateRef.current.notes.map((n) => n.name);
            const imported: Note[] = data.notes
              .filter(
                (n: unknown): n is { name?: unknown; text: string } =>
                  typeof n === "object" &&
                  n !== null &&
                  "text" in n &&
                  typeof (n as { text: unknown }).text === "string",
              )
              .map((n: { name?: unknown; text: string }) => {
                const name = uniqueNoteName(
                  typeof n.name === "string" ? n.name : "imported.md",
                  n.text,
                  taken,
                );
                taken.push(name);
                return makeNote(name, n.text);
              });
            if (!imported.length) {
              flash("Bundle contained no notes");
              return;
            }
            setNotes((prev) => [...imported, ...prev]);
            setActiveId(imported[0].id);
            stateRef.current = { ...stateRef.current, activeId: imported[0].id };
            if (Array.isArray(data.versions)) {
              setVersions((prev) => [...data.versions, ...prev].slice(0, 30));
            }
            flash(
              `Bundle imported — ${imported.length} note${imported.length === 1 ? "" : "s"} added`,
            );
          } else if (typeof data?.text === "string") {
            createNote(
              typeof data.filename === "string" ? data.filename : "imported.md",
              data.text,
            );
            if (Array.isArray(data.versions)) {
              setVersions((prev) => [...data.versions.slice(0, 30), ...prev].slice(0, 30));
            }
            flash("Bundle imported as a new note");
          } else {
            flash("Not a zettel bundle");
          }
        } catch {
          flash("Invalid JSON bundle");
        }
      };
      reader.readAsText(file);
      return;
    }
    if (name.endsWith(".html") || name.endsWith(".htm")) {
      const reader = new FileReader();
      reader.onload = () => {
        // HTML imports become plain text: markup from a file must
        // not turn into live HTML inside a note.
        const doc = new DOMParser().parseFromString(String(reader.result ?? ""), "text/html");
        const bodyText = (doc.body?.innerText ?? "").trim();
        createNote(file.name.replace(/\.html?$/i, ".md"), bodyText);
        flash("HTML imported as text in a new note");
      };
      reader.readAsText(file);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      createNote(file.name, String(reader.result ?? ""));
      flash("Opened as a new note");
    };
    reader.readAsText(file);
  };

  // ── Images: insert first, refine after ────────────────────────
  // One path for drop, paste, picker and URL. No editor dialog
  // before inserting, original bytes kept, several files at once,
  // one undo step. Editing is an offer on the image afterwards.
  type InsertTarget =
    | { kind: "caret"; offset?: number }
    | { kind: "afterLine"; line: number }
    | { kind: "slide"; index: number }
    | { kind: "end" };

  const currentText = () =>
    stateRef.current.notes.find((n) => n.id === stateRef.current.activeId)?.text ?? "";

  const offerAction = (message: string, actionLabel?: string, onAction?: () => void) => {
    setActionToast({ message, actionLabel, onAction });
    window.setTimeout(
      () => setActionToast((t) => (t?.message === message ? null : t)),
      actionLabel ? 9000 : 5200,
    );
  };

  /** Insert markdown image blocks at a target. Returns an undo
   *  that removes exactly what was inserted. */
  const insertImageMarkdown = (blocks: string[], target: InsertTarget): { undo: () => void } => {
    const joined = blocks.join("\n\n");
    const ta = editorRef.current;
    if (target.kind === "caret" && ta && document.activeElement === ta) {
      const at = target.offset ?? ta.selectionStart;
      const before = ta.value.slice(0, at);
      const lead =
        before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
      const insert = `${lead}${joined}\n\n`;
      applyEdit(ta, at, at, insert, at + insert.length, at + insert.length);
      return {
        undo: () => {
          const now = currentText();
          const idx = now.indexOf(insert);
          if (idx >= 0) setText(now.slice(0, idx) + now.slice(idx + insert.length));
        },
      };
    }
    const source = currentText();
    let next: string;
    if (target.kind === "slide") {
      next = appendImageToSlide(source, target.index, joined);
    } else if (target.kind === "afterLine") {
      const lines = source.split("\n");
      const at = Math.min(Math.max(1, target.line), lines.length);
      next = [...lines.slice(0, at), "", joined, "", ...lines.slice(at)].join("\n");
    } else if (target.kind === "caret" && target.offset !== undefined) {
      const at = Math.min(target.offset, source.length);
      next = `${source.slice(0, at)}\n\n${joined}\n\n${source.slice(at)}`;
    } else {
      next = `${source.replace(/\s+$/, "")}\n\n${joined}\n`;
    }
    setText(next);
    return {
      undo: () => {
        const now = currentText();
        const idx = now.indexOf(joined);
        if (idx >= 0) {
          setText((now.slice(0, idx) + now.slice(idx + joined.length)).replace(/\n{3,}/g, "\n\n"));
        }
      },
    };
  };

  const insertImageFiles = async (
    files: File[],
    target: InsertTarget,
  ): Promise<{ message: string; undo?: () => void } | null> => {
    const images: File[] = [];
    const skipped: string[] = [];
    for (const file of files) {
      const looksImage =
        file.type.startsWith("image/") ||
        /\.(png|jpe?g|gif|webp|svg|avif|bmp|heic|heif)$/i.test(file.name);
      if (looksImage) images.push(file);
      else skipped.push(file.name);
    }
    if (!images.length) {
      const message = skipped.length
        ? `No image inserted — skipped: ${skipped.join(", ")}`
        : "No image found there.";
      flash(message);
      return { message };
    }
    const blocks: string[] = [];
    const rejected: string[] = [];
    const large: { file: File; ref: string; width: number; height: number }[] = [];
    for (const file of images) {
      const dims = await probeImage(file).catch(() => undefined);
      const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
      if (!dims && !isSvg) {
        // HEIC and friends the browser cannot decode: say so
        // instead of storing a broken picture.
        rejected.push(
          `${file.name} (this browser cannot decode it${/heic|heif/i.test(file.name + file.type) ? " — HEIC needs converting first" : ""})`,
        );
        continue;
      }
      try {
        const stored = await storeImage(file);
        const ref = stored.url;
        const dims2 =
          stored.meta.width && stored.meta.height
            ? { width: stored.meta.width, height: stored.meta.height }
            : dims;
        blocks.push(
          serializeImage({
            alt: altFromFilename(file.name),
            src: ref,
            ratio: dims2 ? `${dims2.width}x${dims2.height}` : undefined,
          }),
        );
        if (dims && (file.size > 8 * 1024 * 1024 || Math.max(dims.width, dims.height) > 4000)) {
          large.push({ file, ref, width: dims.width, height: dims.height });
        }
      } catch {
        // Storage refused (quota). Never fall back to a data URL in
        // the text — that would bloat autosave and share links.
        const message =
          "Image storage is full or blocked, so nothing was inserted. Export a bundle, then remove unused images in Settings.";
        offerAction(message);
        return { message };
      }
    }
    if (!blocks.length) {
      const message = `Not inserted: ${rejected.join("; ")}`;
      offerAction(message);
      return { message };
    }
    const { undo } = insertImageMarkdown(blocks, target);
    const parts = [
      blocks.length === 1
        ? "Image inserted — click it for size and caption"
        : `${blocks.length} images inserted`,
    ];
    if (skipped.length) parts.push(`skipped: ${skipped.join(", ")}`);
    if (rejected.length) parts.push(`not inserted: ${rejected.join("; ")}`);
    const message = parts.join(" · ");
    if (large.length && shrinkChoice.current !== false) {
      const first = large[0];
      const mb = (first.file.size / 1024 / 1024).toFixed(1);
      offerAction(
        `${message}. Original kept (${mb} MB, ${first.width}×${first.height}).`,
        "Shrink to 2560 px",
        () => {
          shrinkChoice.current = true;
          void (async () => {
            for (const item of large) {
              const smaller = await resizeImageBlob(item.file, 2560);
              if (!smaller) continue;
              const stored = await storeImage(smaller).catch(() => null);
              if (!stored) continue;
              const now = currentText();
              if (now.includes(item.ref)) {
                setText(now.split(item.ref).join(stored.url));
              }
            }
            flash("Shrunk copy inserted — the original stays in storage until cleaned up");
          })();
        },
      );
    } else if (target.kind !== "slide") {
      offerAction(message, "Undo", undo);
    }
    return { message, undo };
  };

  const defaultImageTarget = (): InsertTarget => {
    const ta = editorRef.current;
    if (ta && document.activeElement === ta) return { kind: "caret" };
    if (mode === "read" || (mode === "live" && !liveEditing)) {
      return { kind: "afterLine", line: lastTouchedLine.current };
    }
    return { kind: "end" };
  };

  const pickImage = (target: InsertTarget = defaultImageTarget()) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.multiple = true;
    inp.onchange = () => {
      const files = Array.from(inp.files ?? []);
      if (files.length) void insertImageFiles(files, target);
    };
    inp.click();
  };

  const insertImageFromUrl = async (
    url: string,
    embed: boolean,
    target: InsertTarget,
    replaceText?: string,
  ): Promise<{ ok: boolean; reason?: string }> => {
    let src = url;
    let ratio: string | undefined;
    const name = url.split(/[?#]/)[0].split("/").pop() ?? "image";
    if (embed) {
      try {
        const res = await fetch(url);
        if (!res.ok)
          return {
            ok: false,
            reason: `Download of ${name} failed (${res.status}) — ${url}. Linking still works.`,
          };
        const blob = await res.blob();
        if (!blob.type.startsWith("image/")) {
          return {
            ok: false,
            reason: `${name} did not return an image — ${url}. Linking still works.`,
          };
        }
        const stored = await storeImage(blob);
        src = stored.url;
        if (stored.meta.width && stored.meta.height) {
          ratio = `${stored.meta.width}x${stored.meta.height}`;
        } else {
          const dims = await probeImage(blob).catch(() => undefined);
          if (dims) ratio = `${dims.width}x${dims.height}`;
        }
      } catch {
        return {
          ok: false,
          reason: `${name} could not be downloaded — its server likely blocks other sites from fetching it (${url}). You can link it instead.`,
        };
      }
    }
    if (!embed && !ratio) {
      // Measure a linked image once, now, so its box is reserved
      // exactly on every later open. A server that will not load
      // it here simply leaves the ratio unknown.
      ratio = await new Promise<string | undefined>((res) => {
        const img = new Image();
        const t = window.setTimeout(() => res(undefined), 4000);
        img.onload = () => {
          window.clearTimeout(t);
          res(img.naturalWidth > 0 ? `${img.naturalWidth}x${img.naturalHeight}` : undefined);
        };
        img.onerror = () => {
          window.clearTimeout(t);
          res(undefined);
        };
        img.src = url;
      });
    }
    const md = serializeImage({ alt: altFromFilename(name), src, ratio });
    if (replaceText) {
      const now = currentText();
      const idx = now.indexOf(replaceText);
      if (idx >= 0) {
        setText(now.slice(0, idx) + md + now.slice(idx + replaceText.length));
        flash(embed ? "Image embedded" : "Image linked — it loads from its server each open");
        return { ok: true };
      }
    }
    insertImageMarkdown([md], target);
    flash(
      embed ? "Image embedded on this device" : "Image linked — it loads from its server each open",
    );
    return { ok: true };
  };

  const onPaste: React.ClipboardEventHandler<HTMLTextAreaElement> = (e) => {
    const files = Array.from(e.clipboardData?.items ?? [])
      .filter((it) => it.type.startsWith("image/"))
      .map((it) => it.getAsFile())
      .filter((f): f is File => !!f);
    if (files.length) {
      e.preventDefault();
      void insertImageFiles(files, { kind: "caret" });
      return;
    }
    const html = e.clipboardData?.getData("text/html") ?? "";
    const imgSrc = html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1];
    if (imgSrc && /^https?:\/\//i.test(imgSrc)) {
      e.preventDefault();
      setImageUrlDialog({ initialUrl: imgSrc });
      return;
    }
    const plain = (e.clipboardData?.getData("text/plain") ?? "").trim();
    if (/^https?:\/\/\S+\.(png|jpe?g|gif|webp|svg|avif)(\?\S*)?$/i.test(plain)) {
      // Let the URL land as text, then offer the conversion —
      // nothing is silently rewritten.
      window.setTimeout(() => {
        offerAction("That looks like an image URL.", "Insert as image…", () =>
          setImageUrlDialog({ initialUrl: plain, replaceText: plain }),
        );
      }, 50);
    }
  };

  const onPreviewPaste: React.ClipboardEventHandler<HTMLDivElement> = (e) => {
    const files = Array.from(e.clipboardData?.items ?? [])
      .filter((it) => it.type.startsWith("image/"))
      .map((it) => it.getAsFile())
      .filter((f): f is File => !!f);
    if (files.length) {
      e.preventDefault();
      void insertImageFiles(files, { kind: "afterLine", line: lastTouchedLine.current });
    }
  };

  /** Rewrite one image occurrence in the text. */
  const rewriteImage = (ref: ImageRef, next: Partial<ImageRef> & { src?: string }) => {
    const now = currentText();
    // The stored offsets may be stale after typing; relocate by
    // matching the exact construct nearest the old position.
    const candidates = findImages(now).filter((c) => c.src === ref.src && c.line === ref.line);
    const target = candidates[0] ?? findImages(now).find((c) => c.start === ref.start) ?? ref;
    // The text itself is the truth: attributes the caller did not
    // name (above all ratio) survive from the line as written,
    // even when the caller's snapshot predates a hand edit.
    const merged = { ...target, ...ref, ...next };
    if (!("ratio" in next) && target.ratio) merged.ratio = target.ratio;
    const md = serializeImage({
      alt: merged.alt,
      src: merged.src,
      caption: merged.caption,
      width: merged.width,
      align: merged.align,
      ratio: merged.ratio,
    });
    if (now.slice(target.start, target.end).startsWith("![")) {
      const ta = editorRef.current;
      if (ta && ta.value === now) {
        // Through the textarea, so caption/alt/size is one native
        // undo step instead of bypassing the undo stack via setText.
        applyEdit(
          ta,
          target.start,
          target.end,
          md,
          target.start + md.length,
          target.start + md.length,
        );
      } else {
        setText(now.slice(0, target.start) + md + now.slice(target.end));
      }
      setSelectedImage({
        ...merged,
        start: target.start,
        end: target.start + md.length,
        line: target.line,
      });
    }
  };

  const removeImage = (ref: ImageRef) => {
    const now = currentText();
    const target = findImages(now).find((c) => c.src === ref.src && c.line === ref.line) ?? ref;
    const next = (now.slice(0, target.start) + now.slice(target.end)).replace(/\n{3,}/g, "\n\n");
    setText(next);
    setSelectedImage(null);
    offerAction("Image removed from the note.", "Undo", () => setText(now));
  };

  const editSelectedImage = async (ref: ImageRef) => {
    try {
      let blob: Blob | null = null;
      if (ref.src.startsWith("zettel://")) {
        blob = await getImageBlob(ref.src.replace("zettel://img/", ""));
      } else {
        const res = await fetch(ref.src);
        if (res.ok) blob = await res.blob();
      }
      if (!blob) {
        flash("That image cannot be edited here — it is missing or its server blocks fetching it.");
        return;
      }
      const ext = blob.type === "image/jpeg" ? "jpg" : blob.type.split("/")[1] || "png";
      setEditingImageTarget(ref);
      setEditingImage(new File([blob], `image.${ext}`, { type: blob.type || "image/png" }));
    } catch {
      flash("That image cannot be edited here — its server blocks fetching it.");
    }
  };

  const replaceSelectedImage = (ref: ImageRef) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.onchange = () => {
      const file = inp.files?.[0];
      if (!file) return;
      void (async () => {
        const dims = await probeImage(file).catch(() => undefined);
        const stored = await storeImage(file).catch(() => null);
        if (!stored) {
          flash("Image storage is full or blocked — replacement not saved.");
          return;
        }
        rewriteImage(ref, {
          src: stored.url,
          alt: isGenericAlt(ref.alt) ? altFromFilename(file.name) : ref.alt,
          ratio:
            stored.meta.width && stored.meta.height
              ? `${stored.meta.width}x${stored.meta.height}`
              : dims
                ? `${dims.width}x${dims.height}`
                : undefined,
        });
        flash("Image replaced — size and caption kept");
      })();
    };
    inp.click();
  };

  // ── Export ─────────────────────────────────────────────────────
  function triggerDownload(content: string, type: string, name: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }
  const baseName = () => {
    const stem = filename.replace(/\.md$/i, "");
    // A generic working name (untitled-5) makes a meaningless
    // export file name; the note's title is the name the reader
    // knows. A name the writer chose is respected as-is.
    if (/^(untitled|shared|pasted|imported|blank)(-\d+)?$/i.test(stem)) {
      const slug = noteTitle(active)
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .trim()
        .replace(/\s+/g, "-")
        .slice(0, 60);
      if (slug && slug !== "untitled") return slug;
    }
    return stem || "zettel";
  };

  /** What an export will meet: embedded, linked and missing
   *  images, speaker notes. Shown in the export panel and named
   *  in the result message — never silently dropped. */
  const imageReport = async (source: string) => {
    const images = findImages(source);
    const missing: string[] = [];
    let embedded = 0;
    let linked = 0;
    for (const img of images) {
      if (img.src.startsWith("zettel://")) {
        const blob = await getImageBlob(img.src.replace("zettel://img/", "")).catch(() => null);
        if (blob) embedded++;
        else missing.push(img.alt || "image");
      } else if (/^https?:\/\//i.test(img.src)) {
        linked++;
      } else if (img.src.startsWith("data:")) {
        embedded++;
      }
    }
    return { embedded, linked, missing, hasNotes: /<!--\s*notes?:/i.test(source) };
  };
  const [exportReport, setExportReport] = useState<{
    embedded: number;
    linked: number;
    missing: string[];
    hasNotes: boolean;
  } | null>(null);
  useEffect(() => {
    if (exportOpen) void imageReport(text).then(setExportReport);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportOpen]);

  const downloadMd = async (opts: { otherTools?: boolean; stripNotes?: boolean } = {}) => {
    // Images travel as data URLs so the file is complete anywhere.
    // A missing image becomes a named placeholder, not a dead ref.
    let out = opts.stripNotes ? text.replace(/<!--\s*notes?:[\s\S]*?-->/gi, "") : text;
    const report = await imageReport(out);
    for (const img of findImages(out)) {
      if (!img.src.startsWith("zettel://")) continue;
      const data = await resolveToDataUrl(img.src).catch(() => null);
      out = out.split(img.src).join(data ?? `[image missing: ${img.alt || "image"}]`);
    }
    if (opts.otherTools) out = imagesForOtherTools(out);
    triggerDownload(out, "text/markdown;charset=utf-8", `${baseName()}.md`);
    const kb = Math.max(1, Math.round(new Blob([out]).size / 1024));
    flash(
      `Markdown downloaded (${kb} KB)` +
        (report.missing.length
          ? ` — missing images as placeholders: ${report.missing.join(", ")}`
          : "") +
        (report.hasNotes && !opts.stripNotes ? " — speaker notes included" : ""),
    );
  };

  const downloadBundle = async () => {
    const images: Record<string, string> = {};
    const allText = notes.map((n) => n.text).join("\n");
    for (const hash of imageHashesIn(allText)) {
      const data = await resolveToDataUrl(`zettel://img/${hash}`).catch(() => null);
      if (data) images[hash] = data;
    }
    const data = {
      version: 2,
      app: "zet.tel",
      exportedAt: Date.now(),
      notes: notes.map(({ name, text: t, createdAt, updatedAt }) => ({
        name,
        text: t,
        createdAt,
        updatedAt,
      })),
      images,
      versions,
      features,
      theme,
      fontSize,
      serifEditor,
      // v1 readers: the active note at the top level.
      filename,
      text,
    };
    triggerDownload(JSON.stringify(data, null, 2), "application/json", `${baseName()}.zet.json`);
    const missingCount = imageHashesIn(allText).length - Object.keys(images).length;
    flash(
      missingCount > 0
        ? `Bundle exported — ${missingCount} image${missingCount === 1 ? "" : "s"} missing on this device, so not included`
        : "Bundle exported — all notes and images included (speaker notes too)",
    );
  };

  const downloadPptx = async () => {
    try {
      const { warnings } = await exportPptx(text, `${baseName()}.md`, autoLayout, slideTheme);
      offerAction(
        warnings.length
          ? `PowerPoint exported. ${warnings.join(" ")}`
          : "PowerPoint exported — notes are in the notes field",
      );
    } catch (e: unknown) {
      flash(`PPTX failed: ${errorText(e)}`);
    }
  };

  const renderHtml = async () => {
    if (features.mermaid) await prerenderMermaid(text);
    if (features.highlight) await prerenderHighlight(text);
    return renderToStaticMarkup(<MarkdownPreview source={text} features={features} />);
  };

  // Math styling comes from a CDN (the KaTeX stylesheet and fonts);
  // images and diagrams are embedded. The export panel says so.
  const EXPORT_HEAD = `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css">`;
  const EXPORT_CSS = (dark: boolean) => `
    body{max-width:760px;margin:48px auto;padding:0 20px;background:${dark ? "#171410" : "#f7f2e9"};color:${dark ? "#f0e8d8" : "#2b2620"};font-family:Newsreader,Georgia,serif;line-height:1.72;font-size:17.5px}
    h1,h2,h3,h4{font-family:Georgia,serif;line-height:1.18}
    a{color:${dark ? "#d6b26e" : "#85652c"}}
    mark{background:rgba(176,141,79,.32);color:inherit;border-radius:3px}
    blockquote{border-left:3px solid #b08d4f;padding:.35em 1.1em;background:${dark ? "#262019" : "#f5eddc"};border-radius:0 12px 12px 0;font-style:italic}
    pre{background:${dark ? "#262019" : "#f5eddc"};padding:14px 16px;border-radius:12px;white-space:pre-wrap;overflow-wrap:break-word;font-size:13px;line-height:1.6}
    pre code{display:block;white-space:pre-wrap;overflow-wrap:break-word;background:transparent}
    :not(pre)>code{background:${dark ? "#2b241b" : "#efe7d8"};padding:.1em .35em;border-radius:4px;font-size:.88em;white-space:nowrap}
    code{font-family:ui-monospace,Menlo,monospace}
    .not-prose>div:first-child{display:none}
    .not-prose{background:transparent;border:none;box-shadow:none;padding:0;margin:1.2em 0;color:inherit}
    .hljs-keyword,.hljs-selector-tag,.hljs-built_in,.hljs-name,.hljs-tag{color:${dark ? "#d6b26e" : "#85652c"}}
    .hljs-string,.hljs-attr{color:${dark ? "#a8c09a" : "#4f6b4a"}}
    .hljs-number,.hljs-literal{color:${dark ? "#e0a08e" : "#a63d2f"}}
    .hljs-comment{color:${dark ? "#a99c86" : "#8a7c66"};font-style:italic}
    .hljs-title,.hljs-section,.hljs-type{color:${dark ? "#e8cf9f" : "#6b4f2a"}}
    img,svg{max-width:100%;height:auto;border-radius:10px}
    figure{margin:1.4em auto;max-width:100%}
    figure img{width:100%;display:block}
    .zet-img-plate{width:100%}
    figure .zet-img-plate{width:100%!important}
    .zet-img-plate img{width:100%!important;height:100%!important;object-fit:contain}
    figcaption{margin-top:.55em;font-family:ui-sans-serif,system-ui,sans-serif;font-size:.78em;color:#777;text-align:center}
    .zet-table-wrap{overflow-x:auto}
    table{border-collapse:collapse;width:100%}
    th,td{border-bottom:1px solid rgba(176,141,79,.4);padding:6px 10px;text-align:left}
    section[data-footnotes]{margin-top:2.4em;padding-top:1em;border-top:1px solid rgba(176,141,79,.35);font-size:.88em;opacity:.85}
    section[data-footnotes] h2{display:none}
    hr{border:none;height:1px;background:rgba(176,141,79,.6);margin:2.4em 0}`;

  const downloadHtml = async (
    opts: { selfContained: boolean; theme: "light" | "dark" } = {
      selfContained: true,
      theme: "light",
    },
  ) => {
    let body = await renderHtml();
    const failedLinked: string[] = [];
    if (opts.selfContained) {
      body = await inlineZettelImagesInHtml(body);
      // Linked images embed too when their server allows it;
      // failures stay links and are named in the result.
      const linked = [...body.matchAll(/<img[^>]+src="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
      for (const url of [...new Set(linked)]) {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(String(res.status));
          const blob = await res.blob();
          if (!blob.type.startsWith("image/")) throw new Error("not an image");
          const data = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result ?? ""));
            r.onerror = reject;
            r.readAsDataURL(blob);
          });
          body = body.split(url).join(data);
        } catch {
          failedLinked.push(url);
        }
      }
    }
    // Any zettel:// reference left is a missing image: a named
    // placeholder, never a broken src in the exported file.
    body = body.replace(/<img[^>]*src="zettel:\/\/[^"]*"[^>]*>/g, (tag) => {
      const alt = tag.match(/alt="([^"]*)"/)?.[1] ?? "";
      return `<span>[image missing${alt ? `: ${alt}` : ""}]</span>`;
    });
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(baseName())}</title>\n${EXPORT_HEAD}\n<style>${EXPORT_CSS(opts.theme === "dark")}</style>\n</head><body>${body}</body></html>`;
    triggerDownload(html, "text/html;charset=utf-8", `${baseName()}.html`);
    flash(
      "HTML exported — images embedded, math styles from CDN" +
        (failedLinked.length
          ? `; ${failedLinked.length} linked image${failedLinked.length === 1 ? "" : "s"} stayed a link (server blocked fetching)`
          : ""),
    );
  };

  /** Slides as one HTML file: the same zones as the stage, one
   *  1120×630 page per slide, notes nowhere in it. Print it in
   *  landscape for a PDF deck. */
  const buildSlidesHtml = async (includeNotes = false): Promise<string> => {
    if (features.mermaid) await prerenderMermaid(text);
    if (features.highlight) await prerenderHighlight(text);
    const slides = splitSlides(text, autoLayout);
    const sections = slides
      .map((slide) => {
        const inner =
          slide.classified.layout === "stack"
            ? renderToStaticMarkup(
                <div className="present-slide">
                  <MarkdownPreview source={slide.body} features={features} />
                </div>,
              )
            : renderToStaticMarkup(<SlideLayout slide={slide.classified} features={features} />);
        const notesPage =
          includeNotes && slide.notes
            ? `<section class="slide notes-page"><div class="notes-inner"><div class="notes-label">Speaker notes · ${escapeHtml(slide.title)}</div><p>${escapeHtml(slide.notes).replace(/\n/g, "<br>")}</p></div></section>`
            : "";
        return `<section class="slide slide-theme-${slideTheme}">${inner}</section>${notesPage}`;
      })
      .join("\n");
    let body = await inlineZettelImagesInHtml(sections);
    body = body.replace(/<img[^>]*src="zettel:\/\/[^"]*"[^>]*>/g, (tag) => {
      const alt = tag.match(/alt="([^"]*)"/)?.[1] ?? "";
      return `<span>[image missing${alt ? `: ${alt}` : ""}]</span>`;
    });
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(baseName())} — slides</title>
${EXPORT_HEAD}
<style>
  @page { size: landscape; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #e9e2d2; font-family: Newsreader, Georgia, serif; color: #2b2620; }
  .slide { width: 1120px; height: 630px; margin: 24px auto; background: #fffcf5; overflow: hidden; position: relative; page-break-after: always; }
  @media print { body { background: white; } .slide { margin: 0; zoom: 0.94; } }
  .present-slide { width: 1120px; height: 630px; padding: 64px 76px; display: flex; flex-direction: column; justify-content: center; }
  .prose-zet { font-size: 27px; line-height: 1.45; }
  .present-slide .prose-zet { max-width: 940px; margin-inline: auto; text-align: center; }
  .prose-zet h1 { font-size: 72px; line-height: 1.02; margin: 0 0 .4em; }
  .prose-zet h2 { font-size: 46px; line-height: 1.08; margin: 0 0 .4em; }
  .prose-zet h3 { font-size: 34px; margin: 0 0 .4em; }
  .prose-zet ul, .prose-zet ol { text-align: left; width: fit-content; margin-inline: auto; }
  .prose-zet blockquote { border-left: 3px solid #b08d4f; padding: .35em 1.1em; background: #f5eddc; font-style: italic; text-align: left; }
  .prose-zet pre { background: #f5eddc; padding: 14px 16px; border-radius: 12px; white-space: pre-wrap; font-size: 17px; text-align: left; }
  .prose-zet code { font-family: ui-monospace, Menlo, monospace; }
  .prose-zet table { border-collapse: collapse; width: 100%; font-size: 22px; }
  .prose-zet th, .prose-zet td { border-bottom: 1px solid rgba(176,141,79,.4); padding: 8px 12px; text-align: left; }
  .prose-zet img { max-width: 100%; height: auto; border-radius: 12px; }
  figure { margin: 0 auto; } figcaption { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 15px; color: #777; text-align: center; margin-top: 10px; }
  .slide-layout { width: 1120px; height: 630px; padding: 64px 76px; overflow: hidden; font-size: calc(27px * var(--slide-scale, 1)); }
  .slide-layout .prose-zet { font-size: 1em; text-align: left; }
  .slide-layout .prose-zet h1 { font-size: 2.65em; } .slide-layout .prose-zet h2 { font-size: 1.7em; } .slide-layout .prose-zet h3 { font-size: 1.25em; }
  .slide-layout .prose-zet ul, .slide-layout .prose-zet ol { width: auto; margin-inline: 0; }
  .slide-title { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  .slide-title .prose-zet { text-align: center; } .slide-title .prose-zet h1 { font-size: 72px; }
  .slide-subtitle { color: #665a49; }
  .slide-image-full { position: relative; padding: 0; }
  .slide-image-full-img { position: absolute; inset: 0; }
  .slide-image-full-img .prose-zet, .slide-image-full-img figure, .slide-image-full-img p { height: 100%; margin: 0; }
  .slide-image-full-img img { width: 100%; height: 100%; object-fit: cover; border-radius: 0; display: block; }
  .slide-image-full-img figcaption { display: none; }
  .slide-image-full-img .zet-img-plate { position: absolute !important; inset: 0; width: 100% !important; height: 100%; aspect-ratio: auto !important; border-radius: 0 !important; }
  .slide-image-full-img .zet-img-plate img { object-fit: cover !important; }
  .slide-image-full-scrim { position: absolute; left: 0; right: 0; bottom: 0; height: 46%; background: linear-gradient(to top, rgba(18,15,11,.72), transparent); }
  .slide-image-full-overlay { position: absolute; left: 76px; right: 76px; bottom: 56px; color: #f7f2e9; }
  .slide-image-full-overlay .prose-zet, .slide-image-full-overlay h1, .slide-image-full-overlay h2 { color: #f7f2e9; }
  .slide-split { display: grid; grid-template-columns: 46% 54%; gap: 48px; align-items: center; }
  .slide-split-image { margin: 0; } .slide-split-image img { width: 100%; max-height: 502px; object-fit: contain; display: block; }
  .slide-split-image .zet-img-plate { width: 100% !important; }
  .slide-split-image .prose-zet figcaption { display: none; }
  .slide-two-column { display: flex; flex-direction: column; }
  .slide-columns { display: grid; grid-template-columns: 1fr 1fr; gap: 56px; flex: 1; align-content: start; }
  .slide-quote { display: flex; flex-direction: column; justify-content: center; }
  .slide-quote-body { border-left: 3px solid #b08d4f; padding-left: 36px; max-width: 880px; }
  .slide-quote-body .prose-zet blockquote { border: none; background: transparent; padding: 0; margin: 0; font-size: 1.62em; line-height: 1.32; font-style: normal; }
  .slide-eyebrow .prose-zet h2 { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 17px; color: #665a49; }
  .not-prose > div:first-child { display: none; }
  .slide-theme-evening { background: #171410; color: #f0e8d8; }
  .slide-theme-evening .prose-zet, .slide-theme-evening h1, .slide-theme-evening h2, .slide-theme-evening h3 { color: #f0e8d8; }
  .slide-theme-evening .slide-layout { background: #171410; }
  .slide-theme-gold { background: #f3e7cf; } .slide-theme-gold .slide-layout { background: #f3e7cf; }
  .slide-theme-sage { background: #eef0e6; } .slide-theme-sage .slide-layout { background: #eef0e6; }
  .notes-page { background: #fffcf5; }
  .notes-inner { padding: 64px 76px; }
  .notes-label { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 13px; letter-spacing: .12em; text-transform: uppercase; color: #665a49; margin-bottom: 24px; }
  .notes-inner p { font-size: 24px; line-height: 1.6; }
  .zet-chart-label { font-family: Georgia, serif; font-size: 16px; fill: currentColor; }
  .zet-chart-value { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 14px; fill: #777; }
  .zet-chart-bar { fill: #b08d4f; } .zet-chart-bar-neg { fill: #a63d2f; }
  .zet-chart-title { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 13px; font-weight: 600; color: #665a49; }
</style></head><body>${body}</body></html>`;
    return html;
  };

  const downloadSlidesHtml = async () => {
    const html = await buildSlidesHtml(false);
    triggerDownload(html, "text/html;charset=utf-8", `${baseName()}-slides.html`);
    flash("Slides HTML exported — speaker notes not included");
  };

  /** Print the deck (save as PDF in the dialog), optionally with a
   *  speaker-notes page after each slide — the same notes the
   *  .pptx carries in its notes field. */
  const printSlides = async (includeNotes: boolean) => {
    const html = await buildSlidesHtml(includeNotes);
    await openPrintDocument(
      html,
      includeNotes
        ? "Opening print dialog — slides with speaker-notes pages; choose “Save as PDF”"
        : "Opening print dialog — slides only; choose “Save as PDF”",
    );
  };

  const downloadTxt = () => {
    const stripped = stripCommentsFenceSafe(text)
      .replace(
        /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)(\{[^}]*\})?/g,
        (_m, alt, src, caption) =>
          `[image: ${alt || "image"}]` +
          (/^https?:\/\//i.test(src) ? ` (${src})` : "") +
          (caption ? `\n${caption}` : ""),
      )
      .replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_m, t, l) => l || t)
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/[*_~]+/g, "")
      .replace(/^#+\s*/gm, "");
    triggerDownload(stripped, "text/plain;charset=utf-8", `${baseName()}.txt`);
    flash("Plain text exported");
  };

  const copyRich = async () => {
    try {
      const body = await inlineZettelImagesInHtml(await renderHtml());
      const item = new ClipboardItem({
        "text/html": new Blob([`<div>${body}</div>`], { type: "text/html" }),
        // Plain fallback without speaker notes, like the HTML.
        "text/plain": new Blob(
          [
            stripCommentsFenceSafe(text).replace(
              /!\[([^\]]*)\]\([^)]*\)(\{[^}]*\})?/g,
              "[image: $1]",
            ),
          ],
          { type: "text/plain" },
        ),
      });
      await navigator.clipboard.write([item]);
      flash("Rich text copied — paste into email or a document");
    } catch (e: unknown) {
      flash(`Couldn't copy: ${errorText(e)}`);
    }
  };

  const downloadPdf = async (opts: { cover: boolean } = { cover: true }) => {
    const body = await inlineZettelImagesInHtml(await renderHtml());
    const title = baseName();
    const dateStr = new Date().toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const cover = opts.cover
      ? `<section class="cover">
  <div class="top">zettel</div>
  <div class="title">${escapeHtml(title)}</div>
  <div class="meta"><span>${dateStr}</span><span>${stats.words.toLocaleString()} words · ${stats.minutes} min read</span></div>
</section>`
      : "";
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
${EXPORT_HEAD}
<style>
  @page { size: A4; margin: 22mm 20mm 24mm 20mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f7f2e9; color: #2b2620; font-family: Newsreader, Georgia, serif; line-height: 1.72; font-size: 11.5pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .cover { height: calc(297mm - 46mm); display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
  .cover .top { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 9.5pt; letter-spacing: .14em; text-transform: uppercase; color: #777; }
  .cover .title { font-size: 36pt; font-weight: 600; line-height: 1.05; border-bottom: 2px solid #b08d4f; padding-bottom: 14px; }
  .cover .meta { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 10pt; color: #555; display: flex; justify-content: space-between; border-top: 1px solid #e6e6e6; padding-top: 10px; }
  .doc { max-width: 165mm; margin: 0 auto; }
  ${EXPORT_CSS(false)}
  body { margin: 0; max-width: none; padding: 0; }
  h1 { font-size: 22pt; } h2 { font-size: 15pt; } h3 { font-size: 12.5pt; }
  pre, table, blockquote, img, svg, .katex-display { break-inside: avoid; }
</style>
</head><body>${cover}<article class="doc">${body}</article></body></html>`;

    await openPrintDocument(html, "Opening print dialog — choose “Save as PDF” there");
  };

  const copyMarkdown = async () => {
    await navigator.clipboard.writeText(text);
    if (imageHashesIn(text).length > 0) {
      // Raw zettel:// references mean nothing outside this
      // browser — say so, and offer the embedded variant.
      offerAction(
        "Markdown copied. Its embedded images are references that only work here.",
        "Copy with images embedded",
        () => {
          void (async () => {
            let out = text;
            for (const hash of imageHashesIn(text)) {
              const data = await resolveToDataUrl(`zettel://img/${hash}`).catch(() => null);
              if (data) out = out.split(`zettel://img/${hash}`).join(data);
            }
            await navigator.clipboard.writeText(out);
            flash("Copied with images embedded as data URLs");
          })();
        },
      );
    } else {
      flash("Markdown copied");
    }
  };

  const shareLink = async () => {
    try {
      const hasImages = imageHashesIn(text).length > 0;
      let url = "";
      const compressed = await compressText(text).catch(() => null);
      if (compressed) {
        url = `${window.location.origin}${window.location.pathname}#s2=${compressed}`;
      }
      const plain = `${window.location.origin}${window.location.pathname}#s=${encodeURIComponent(btoa(unescape(encodeURIComponent(text))))}`;
      if (!url || plain.length < url.length) url = plain;
      if (url.length > 7500) {
        flash("Note too large for a share link — export a bundle instead");
        return null;
      }
      // Show the URL, not just the clipboard: visible, selectable,
      // copyable again. Clipboard is best-effort on top.
      setShareHasImages(hasImages);
      setShareHasLinked(findImages(text).some((i) => /^https?:\/\//i.test(i.src)));
      setShareHasNotes(/<!--\s*notes?:/i.test(text));
      setShareUrl(url);
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // Clipboard is best-effort; the URL is shown for manual copying.
        void 0;
      }
      return url;
    } catch {
      flash("Could not create link");
      return null;
    }
  };

  const markWelcomed = () => {
    safeSet(LS.welcomed, "1");
  };

  const startCollaboration = async () => {
    let room = collab.state.room;
    if (!collab.state.enabled) room = await collab.start();
    if (room) {
      const url = `${window.location.origin}${window.location.pathname}#room=${encodeURIComponent(room)}`;
      try {
        await navigator.clipboard.writeText(url);
        flash("Room link copied — anyone with it can write, last writer wins");
      } catch {
        flash(url);
      }
    }
    setMenu(null);
  };

  const openGuide = (kind: "beginner" | "advanced" | "cheatsheet") => {
    const guide =
      kind === "beginner"
        ? GUIDE_BEGINNER
        : kind === "advanced"
          ? GUIDE_ADVANCED
          : GUIDE_CHEATSHEET;
    createNote(
      kind === "beginner"
        ? "getting-started.md"
        : kind === "advanced"
          ? "advanced.md"
          : "cheatsheet.md",
      guide,
    );
    setLearn(false);
    setMenu(null);
    markWelcomed();
    flash("Guide opened as a new note");
  };

  // ── Editing helpers (all undo-safe) ────────────────────────────
  const wrap = (before: string, after = before) => {
    const ta = editorRef.current;
    if (!ta) return;
    const s = ta.selectionStart,
      e = ta.selectionEnd;
    const value = ta.value;
    // Toggle: already wrapped → unwrap.
    if (
      value.slice(s - before.length, s) === before &&
      value.slice(e, e + after.length) === after
    ) {
      applyEdit(
        ta,
        s - before.length,
        e + after.length,
        value.slice(s, e),
        s - before.length,
        e - before.length,
      );
      return;
    }
    const sel = value.slice(s, e);
    applyEdit(ta, s, e, before + sel + after, s + before.length, e + before.length);
  };

  const linePrefix = (prefix: string | ((i: number) => string)) => {
    const ta = editorRef.current;
    if (!ta) return;
    const s = ta.selectionStart,
      e = ta.selectionEnd;
    const value = ta.value;
    const start = value.lastIndexOf("\n", s - 1) + 1;
    const endIdx = value.indexOf("\n", e);
    const end = endIdx === -1 ? value.length : endIdx;
    const lines = value.slice(start, end).split("\n");
    const first = typeof prefix === "string" ? prefix : prefix(0);
    const allHave =
      typeof prefix === "string" && lines.every((l) => l.startsWith(first) || l.trim() === "");
    const out = allHave
      ? lines.map((l) => (l.startsWith(first) ? l.slice(first.length) : l)).join("\n")
      : lines.map((l, i) => (typeof prefix === "string" ? prefix : prefix(i)) + l).join("\n");
    applyEdit(ta, start, end, out, start, start + out.length);
  };

  const cycleHeading = () => {
    const ta = editorRef.current;
    if (!ta) return;
    const s = ta.selectionStart;
    const value = ta.value;
    const start = value.lastIndexOf("\n", s - 1) + 1;
    const endIdx = value.indexOf("\n", s);
    const end = endIdx === -1 ? value.length : endIdx;
    const line = value.slice(start, end);
    const m = line.match(/^(#{1,6})\s+/);
    const level = m ? m[1].length : 0;
    const next = level === 0 ? "## " : level === 2 ? "### " : level === 3 ? "" : "## ";
    const out = next + line.replace(/^#{1,6}\s+/, "");
    applyEdit(ta, start, end, out, start + next.length, start + next.length);
  };

  /** Insert a block; returns the new source and where the snippet
   *  starts in it, so callers can land on the inserted content
   *  (the Talk starter opens the workbench on its first slide,
   *  not on slide 1 of whatever was already in the note). */
  const insertBlock = (snippet: string): { source: string; at: number } => {
    const ta = editorRef.current;
    if (!ta || document.activeElement !== ta) {
      const source = text + "\n\n" + snippet + "\n";
      setText(source);
      return { source, at: text.length + 2 };
    }
    const s = ta.selectionStart;
    const before = ta.value.slice(0, s);
    const needsNL =
      before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const insert = needsNL + snippet + "\n\n";
    applyEdit(ta, s, s, insert, s + insert.length, s + insert.length);
    return { source: ta.value, at: s + needsNL.length };
  };

  const insertLink = () => {
    const ta = editorRef.current;
    const sel = ta ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : "";
    const url = window.prompt("Link URL", "https://");
    if (!url) return;
    const label = sel || window.prompt("Link text", "link") || "link";
    if (ta && document.activeElement === ta) {
      const s = ta.selectionStart,
        e = ta.selectionEnd;
      const md = `[${label}](${url})`;
      applyEdit(ta, s, e, md, s + md.length, s + md.length);
    } else {
      insertBlock(`[${label}](${url})`);
    }
  };

  const insertFootnote = () => {
    const used = [...text.matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]));
    const n = (used.length ? Math.max(...used) : 0) + 1;
    const ta = editorRef.current;
    if (ta && document.activeElement === ta) {
      const s = ta.selectionStart;
      applyEdit(ta, s, s, `[^${n}]`, s + 4 + String(n).length, s + 4 + String(n).length);
      setText(ta.value + `\n\n[^${n}]: `);
    } else {
      setText(text + `[^${n}]\n\n[^${n}]: `);
    }
    flash(`Footnote ${n} added at the end`);
  };

  const toggleTask = (index: number) => {
    let i = -1;
    const next = text.replace(/^(\s*[-*+]\s+)\[([ xX])\]/gm, (m, pre, mark) => {
      i++;
      return i === index ? `${pre}[${mark === " " ? "x" : " "}]` : m;
    });
    if (next !== text) setText(next);
  };

  const jumpToOffset = useCallback(
    (at: number, len = 0) => {
      if (mode === "read") setMode("write");
      if (mode === "live") setLiveEditing(true);
      const line = text.slice(0, at).split("\n").length;
      setTopLine(line);
      paneScroll.current.line = line;
      // Two frames: the editor may mount on the mode switch first.
      // The editor itself then keeps the caret paragraph visible
      // (focus/typewriter) via its caret effect.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const ta = editorRef.current;
          if (ta) {
            ta.focus();
            ta.setSelectionRange(at, at + len);
            const lineHeight = fontSize * 1.75;
            // Measured on the backdrop's wrapped line boxes when
            // available; (line - 1) * lineHeight ignores wrapping
            // and landed short in long documents.
            const backdrop = ta.parentElement?.querySelector<HTMLElement>(".zet-source-backdrop");
            const els = backdrop ? (Array.from(backdrop.children) as HTMLElement[]) : [];
            const el = els[line - 1];
            const y =
              el && els[0]
                ? el.offsetTop - els[0].offsetTop + (typewriter ? ta.clientHeight * 0.42 : 8)
                : (typewriter ? ta.clientHeight * 0.42 : 8) + (line - 1) * lineHeight;
            if (y < ta.scrollTop || y > ta.scrollTop + ta.clientHeight - lineHeight * 2) {
              syncGuard.current.editor = Date.now();
              ta.scrollTop = Math.max(0, y - ta.clientHeight / 3);
              paneScroll.current.editor = ta.scrollTop;
            }
          }
        }),
      );
    },
    [mode, fontSize, text, typewriter],
  );

  // Rendered blocks at the top level only: nested data-line
  // elements (a paragraph inside a list item) double-counted
  // lines and pulled split sync off by a paragraph or two.
  const topBlocks = (preview: HTMLElement) =>
    Array.from(preview.querySelectorAll<HTMLElement>("[data-line]")).filter(
      (el) => !el.parentElement?.closest("[data-line]"),
    );

  // Visible-height weight per source line. Blank lines, hidden
  // comments (speaker notes) and slide breaks render as nothing,
  // headings render tall. Interpolating sync linearly over raw
  // source lines counted invisible lines as height: in a document
  // of short lines, headings and hidden notes the preview ran
  // paragraphs ahead of the editor and vice versa. Weights make
  // the fraction follow what is actually on screen.
  const lineWeights = useCallback((): number[] => {
    const out: number[] = [];
    let inComment = false;
    let inFence = false;
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      if (/^(```|~~~)/.test(line)) {
        inFence = !inFence;
        out.push(0.6);
        continue;
      }
      if (inFence) {
        out.push(1);
        continue;
      }
      if (inComment) {
        if (line.includes("-->")) inComment = false;
        out.push(0);
        continue;
      }
      if (line.startsWith("<!--")) {
        if (!line.includes("-->")) inComment = true;
        out.push(0);
        continue;
      }
      if (!line) {
        out.push(0);
        continue;
      }
      if (/^---+$/.test(line)) {
        out.push(0.4);
        continue;
      }
      if (/^#{1,6}\s/.test(line)) {
        out.push(1.9);
        continue;
      }
      out.push(1);
    }
    return out;
  }, [text]);

  // Fraction through lines [start, end) at fractional `line`,
  // weighted by visible height; and its inverse.
  const weightedFrac = useCallback(
    (start: number, end: number, line: number): number => {
      const w = lineWeights();
      let total = 0;
      let done = 0;
      for (let i = start; i < end; i++) {
        const weight = w[i - 1] ?? 1;
        total += weight;
        if (line >= i + 1) done += weight;
        else if (line > i) done += weight * (line - i);
      }
      return total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
    },
    [lineWeights],
  );

  const weightedLine = useCallback(
    (start: number, end: number, frac: number): number => {
      const w = lineWeights();
      let total = 0;
      for (let i = start; i < end; i++) total += w[i - 1] ?? 1;
      if (total <= 0) return start;
      let target = Math.min(1, Math.max(0, frac)) * total;
      for (let i = start; i < end; i++) {
        const weight = w[i - 1] ?? 1;
        if (weight <= 0) continue;
        if (target <= weight) return i + target / weight;
        target -= weight;
      }
      return end;
    },
    [lineWeights],
  );

  // Scroll the preview so fractional source `line` sits at the
  // top: the block starting at or before it, plus the fraction
  // through that block towards the next block's line. Block-top
  // only sync drifted by the height of long paragraphs — about
  // eleven lines by the end of a long document.
  const jumpToLine = useCallback(
    (line: number) => {
      setTopLine(line);
      paneScroll.current.line = line;
      const preview = previewRef.current;
      if (!preview) return;
      const els = topBlocks(preview);
      let target: HTMLElement | undefined;
      let next: HTMLElement | undefined;
      for (const el of els) {
        if (Number(el.dataset.line) <= line) target = el;
        else {
          next = el;
          break;
        }
      }
      if (target) {
        // Programmatic: the preview scroll handler must not sync
        // this straight back into the editor.
        syncGuard.current.preview = Date.now();
        const startLine = Number(target.dataset.line) || 1;
        const endLine = next ? Number(next.dataset.line) || startLine + 1 : startLine + 1;
        const frac = weightedFrac(startLine, endLine, line);
        // Interpolate over the distance to the next block's top,
        // not the block's own height: margins and blank lines are
        // part of the line span, and ignoring them drifted the
        // preview several paragraphs mid-document.
        const span = next
          ? Math.max(1, next.getBoundingClientRect().top - target.getBoundingClientRect().top)
          : target.offsetHeight;
        // Anchor: the line rests 24px below the pane top, matching
        // the editor's top padding. The old -12/+12 pair disagreed
        // by 24px between directions.
        const top =
          preview.scrollTop +
          target.getBoundingClientRect().top -
          preview.getBoundingClientRect().top +
          frac * span -
          24;
        preview.scrollTo({ top: Math.max(0, top), behavior: "auto" });
        paneScroll.current.preview = preview.scrollTop;
      }
    },
    [weightedFrac],
  );

  // Scroll the editor so fractional source `line` sits at the
  // top, measured on the backdrop's real (wrapped) line boxes —
  // never (line - 1) * lineHeight, which ignores wrapping.
  const scrollEditorToLine = useCallback(
    (line: number) => {
      const ta = editorRef.current;
      if (!ta) return;
      const backdrop = ta.parentElement?.querySelector<HTMLElement>(".zet-source-backdrop");
      const els = backdrop ? (Array.from(backdrop.children) as HTMLElement[]) : [];
      const whole = Math.max(1, Math.floor(line));
      const el = els[whole - 1];
      if (el && els[0]) {
        const frac = Math.min(1, Math.max(0, line - whole));
        syncGuard.current.editor = Date.now();
        // Same 24px anchor as the preview: the line rests 24px
        // below the pane top in both panes. Placing it at the very
        // top here while the preview anchored at 24px disagreed by
        // a line on every sync.
        // Line's scroll-coordinate top is padTop + relative offset;
        // resting it 24px below the pane top means
        // scrollTop = padTop + relative - 24. With the normal
        // padTop of 24 that is exactly the relative offset — the
        // old unconditional -24 put the line 48px down, a line low.
        const padTop = parseFloat(getComputedStyle(ta).paddingTop) || 24;
        ta.scrollTop = Math.max(
          0,
          padTop + el.offsetTop - els[0].offsetTop + frac * el.offsetHeight - 24,
        );
      } else {
        syncGuard.current.editor = Date.now();
        ta.scrollTop = Math.max(0, (line - 1) * fontSize * 1.75);
      }
      paneScroll.current.editor = ta.scrollTop;
      paneScroll.current.line = line;
    },
    [fontSize],
  );

  // Restore reading position after a mode switch unmounts and
  // remounts the panes. The pane that last set the position
  // wins: preview-scrolled positions move the editor and its
  // caret to that paragraph; editor positions keep their exact
  // scroll and caret.
  useEffect(() => {
    if (!hydrated) return;
    let raf2 = 0;
    const raf = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const { line, source } = paneScroll.current;
        const ta = editorRef.current;
        if (ta) {
          // Landing at the right scroll position is not enough:
          // after Live -> Write the focus stayed on the mode
          // button and typing did nothing. Focus the editor
          // (without scrolling) before placing caret and scroll.
          if (mode === "write" || mode === "split" || (mode === "live" && liveEditing)) {
            ta.focus({ preventScroll: true });
          }
          if (source === "preview" && line > 1) {
            scrollEditorToLine(line);
            const offset = text
              .split("\n")
              .slice(0, Math.floor(line) - 1)
              .reduce((n, l) => n + l.length + 1, 0);
            ta.setSelectionRange(offset, offset);
            setSelection([offset, offset]);
          } else if (paneScroll.current.editor > 0) {
            syncGuard.current.editor = Date.now();
            ta.scrollTop = paneScroll.current.editor;
          } else if (line > 1) {
            scrollEditorToLine(line);
          }
        }
        const preview = previewRef.current;
        if (preview && line > 1) jumpToLine(line);
        else if (preview) preview.scrollTop = paneScroll.current.preview;
        // A fresh note (template, quick open, library switch)
        // opens at the top: paneScroll was reset on activation,
        // but the panes kept the previous note's scroll because
        // this effect only ran on mode changes.
        if (line <= 1 && ta && paneScroll.current.editor === 0) ta.scrollTop = 0;
      });
    });
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(raf2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, liveEditing, activeId]);

  const onOutlineJump = (at: number, line: number) => {
    setTopLine(line);
    paneScroll.current.line = line;
    setOutlinePin(line);
    outlinePinAt.current = Date.now();
    if (mode === "read" || (mode === "live" && !liveEditing)) {
      jumpToLine(line);
    } else {
      jumpToOffset(at);
    }
    if (window.innerWidth < 1024) setLibraryOpen(false);
  };

  const openWiki = (title: string) => {
    const existing = findNoteByTitle(notes, title);
    if (existing) {
      openNote(existing.id);
    } else {
      createNote(`${title}.md`, `# ${title}\n\n`);
      flash(`New note “${title}” created`);
    }
    setLibraryTag(null);
  };

  const preFocusMode = useRef<Mode | null>(null);
  const setFocus = (on: boolean) => {
    setFocusState(on);
    if (on) {
      // Remember where focus was entered from: Escape used to
      // leave focus but stay in Write, silently dropping Split.
      // Only the first entry counts: re-asserting focus while
      // already focused (menu, settings, quick open) must not
      // overwrite Split with the Write it switched to.
      if (!focus) preFocusMode.current = mode;
      if (mode === "read" || mode === "split") setMode("write");
    } else if (preFocusMode.current) {
      if (preFocusMode.current !== mode) setMode(preFocusMode.current);
      preFocusMode.current = null;
    }
    if (on) {
      setMenu(null);
      setLibraryOpen(false);
      requestAnimationFrame(() => editorRef.current?.focus());
    }
    setChromeVisible(!on);
  };

  // Chrome auto-hide: typing tucks it away, mouse or a pause brings
  // it back. Reserved space means the text never moves.
  const onTyping = useCallback(() => {
    setChromeVisible(false);
    if (chromeTimer.current) window.clearTimeout(chromeTimer.current);
    chromeTimer.current = window.setTimeout(() => setChromeVisible(true), 2600);
  }, []);
  useEffect(() => {
    const show = () => setChromeVisible(true);
    window.addEventListener("mousemove", show);
    return () => window.removeEventListener("mousemove", show);
  }, []);

  const anyOverlay =
    presentation ||
    settingsOpen ||
    exportOpen ||
    docPanelOpen ||
    learn ||
    searchOpen ||
    quickOpen ||
    editingImage !== null;

  // ── Keyboard: one table, no conflicts, no firing behind panels ─
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // One innermost-first chain for every layer, and closing
        // a dialog hands focus back to the editor — Escape then
        // typing must work, never type into the void.
        const backToEditor = focusEditor;
        if (shareUrl) {
          setShareUrl(null);
          if (!exportOpen) backToEditor();
          return;
        }
        if (imageUrlDialog) {
          setImageUrlDialog(null);
          backToEditor();
          return;
        }
        if (menu) {
          setMenu(null);
          backToEditor();
          return;
        }
        if (selectedImage) {
          setSelectedImage(null);
          backToEditor();
          return;
        }
        if (quickOpen) {
          setQuickOpen(false);
          backToEditor();
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          backToEditor();
          return;
        }
        if (docPanelOpen) {
          setDocPanelOpen(false);
          backToEditor();
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          backToEditor();
          return;
        }
        if (exportOpen) {
          setExportOpen(false);
          backToEditor();
          return;
        }
        if (learn) {
          setLearn(false);
          backToEditor();
          return;
        }
        if (anyOverlay) return;
        // Innermost layer first: Live editing returns to preview
        // (as its pill says), then focus leaves.
        if (mode === "live" && liveEditing && !liveConfig.alwaysEditing) {
          setLiveEditing(false);
          return;
        }
        if (focus) {
          setFocus(false);
          return;
        }
        return;
      }
      const sc = matchShortcut(e);
      if (!sc) return;
      const target = e.target as HTMLElement;
      const inField =
        target &&
        (target.tagName === "INPUT" || target.tagName === "SELECT" || target.isContentEditable);
      const inEditor = target === editorRef.current;
      if (inField && !inEditor && !["present", "quickOpen", "search"].includes(sc.id)) return;
      if (anyOverlay && sc.id !== "quickOpen" && sc.id !== "search") return;
      if (sc.inEditor && !inEditor) return;
      e.preventDefault();
      switch (sc.id) {
        case "quickOpen":
          setSearchOpen(false);
          setQuickOpen((v) => !v);
          break;
        case "search":
          setQuickOpen(false);
          setSearchOpen((v) => !v);
          break;
        case "newNote":
          createNote("untitled.md", "# Untitled\n\n");
          break;
        case "library":
          setLibraryOpen((v) => !v);
          break;
        case "saveMd":
          void downloadMd();
          break;
        case "snapshot":
          snapshot("manual");
          break;
        case "printPdf":
          void downloadPdf();
          break;
        case "present":
          setPresentation(true);
          break;
        case "cycleMode":
          setMode((m) =>
            m === "write" ? "split" : m === "split" ? "read" : m === "read" ? "live" : "write",
          );
          break;
        case "bold":
          wrap("**");
          break;
        case "italic":
          wrap("*");
          break;
        case "link":
          insertLink();
          break;
        case "focus":
          setFocus(!focus);
          break;
        case "typewriter":
          setTypewriter((v) => !v);
          flash(typewriter ? "Typewriter off" : "Typewriter on — your line rests in the middle");
          break;
        case "outline":
          setLibraryOpen(true);
          break;
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  useEffect(() => {
    if (settingsOpen || exportOpen || searchOpen || docPanelOpen || learn || quickOpen)
      setMenu(null);
  }, [settingsOpen, exportOpen, searchOpen, docPanelOpen, learn, quickOpen]);

  // A clicked image's toolbar belongs to the view it was opened
  // in: switching mode closes it instead of leaving it floating
  // over the next view. Clearing the click selection alone was
  // not enough — back in Split the caret still sat on the image
  // line, so the caret-derived toolbar resurrected itself. The
  // caret image is therefore suppressed after a mode switch
  // until the caret actually moves.
  const [suppressedCaretImage, setSuppressedCaretImage] = useState<string | null>(null);
  useEffect(() => {
    setSelectedImage(null);
    const c = findImages(text).find((x) => selection[0] >= x.start && selection[0] <= x.end);
    setSuppressedCaretImage(c ? `${activeId}:${c.start}` : null);
    // text/selection are read for the switch moment only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activeId]);
  useEffect(() => {
    if (!suppressedCaretImage) return;
    const c = findImages(text).find((x) => selection[0] >= x.start && selection[0] <= x.end);
    if (!c || `${activeId}:${c.start}` !== suppressedCaretImage) {
      setSuppressedCaretImage(null);
    }
  }, [selection, text, activeId, suppressedCaretImage]);

  const overlayOpen =
    menu !== null || settingsOpen || exportOpen || searchOpen || docPanelOpen || learn || quickOpen;
  // The insert menu lives inside the dock, so it must not count as
  // an overlay that hides the dock — opening it unmounted the dock
  // and the menu with it, leaving only the dimming scrim.
  const showDock =
    !(
      settingsOpen ||
      exportOpen ||
      searchOpen ||
      docPanelOpen ||
      learn ||
      quickOpen ||
      (menu !== null && menu !== "insert")
    ) &&
    showToolbar &&
    (mode === "write" || mode === "split" || (mode === "live" && liveEditing));
  const goalPct = goalWords > 0 ? Math.min(100, Math.round((stats.words / goalWords) * 100)) : null;

  const editorPane = (
    <div className="relative h-full min-h-0 w-full min-w-0 max-w-full">
      <Editor
        value={text}
        onChange={setText}
        textareaRef={editorRef}
        fontSize={fontSize}
        serif={serifEditor}
        focus={focus}
        focusSentence={focusSentence}
        typewriter={typewriter}
        styleCheck={styleCheck}
        placeholder="Begin your zettel…"
        onPaste={onPaste}
        onTyping={onTyping}
        onCaret={(s, e) => {
          caretRef.current = [s, e];
          setSelection([s, e]);
          if (collab.state.enabled) collab.updateSelection(s, e);
        }}
        onTopLine={(line) => {
          lastPaneLine.current.editor = line;
          // Programmatic scrolls (preview sync, mode restore)
          // must not claim the position or sync straight back —
          // including overwriting the source line with this pane's
          // derived line, which accumulated drift mid-document.
          // But a user scroll inside the guard window is replayed
          // after it expires instead of being dropped: dropping
          // it left the final position unsynced.
          const apply = (l: number) => {
            setTopLine(l);
            paneScroll.current.line = l;
            paneScroll.current.source = "editor";
            if (Date.now() - outlinePinAt.current > 900) setOutlinePin(null);
            if (mode === "split" && splitSync) jumpToLine(l);
          };
          if (Date.now() - syncGuard.current.editor > 180) {
            apply(line);
          } else if (mode === "split" && splitSync) {
            window.clearTimeout(syncRetry.current.editor);
            syncRetry.current.editor = window.setTimeout(() => {
              const l = lastPaneLine.current.editor;
              if (Math.abs(l - paneScroll.current.line) > 0.35) apply(l);
            }, 200);
          }
        }}
        onScrollTop={(top) => {
          paneScroll.current.editor = top;
        }}
      />
      {collab.state.enabled && collab.state.remotes.length > 0 && (
        <RemoteCursors
          textareaRef={editorRef}
          text={text}
          peers={collab.state.remotes}
          fontSize={fontSize}
          fontFamily={serifEditor ? "serif" : "mono"}
        />
      )}
    </div>
  );

  const previewPane = (reading: boolean) => (
    <div
      ref={previewRef}
      onPaste={onPreviewPaste}
      onScroll={(e) => {
        const preview = e.currentTarget;
        paneScroll.current.preview = preview.scrollTop;
        // Fractional top line: the block at the viewport top plus
        // how far through it (towards the next block's line) the
        // reader has scrolled. Outline, split sync and mode
        // switches all consume the fraction, so none of them
        // drift inside long paragraphs.
        const els = topBlocks(preview);
        const pTop = preview.getBoundingClientRect().top;
        let line = 1;
        for (let i = 0; i < els.length; i++) {
          const el = els[i];
          const rect = el.getBoundingClientRect();
          if (rect.top - pTop <= 24) {
            const startLine = Number(el.dataset.line) || 1;
            const nextLine =
              i + 1 < els.length ? Number(els[i + 1].dataset.line) || startLine + 1 : startLine + 1;
            const span =
              i + 1 < els.length
                ? Math.max(1, els[i + 1].getBoundingClientRect().top - rect.top)
                : rect.height;
            const frac = span > 0 ? Math.min(1, Math.max(0, (pTop + 24 - rect.top) / span)) : 0;
            line = weightedLine(startLine, nextLine, frac);
          } else break;
        }
        lastPaneLine.current.preview = line;
        if (Math.abs(line - paneScroll.current.line) > 0.01) {
          // Programmatic jumps are guarded so the two panes
          // never ping-pong, never steal the position source and
          // never overwrite the source line with a derived one.
          // A user scroll inside the guard window is replayed
          // after expiry, not dropped.
          const apply = (l: number) => {
            paneScroll.current.line = l;
            setTopLine(l);
            paneScroll.current.source = "preview";
            if (Date.now() - outlinePinAt.current > 900) setOutlinePin(null);
            if (mode === "split" && splitSync) scrollEditorToLine(l);
          };
          if (Date.now() - syncGuard.current.preview > 180) {
            apply(line);
          } else if (mode === "split" && splitSync) {
            window.clearTimeout(syncRetry.current.preview);
            syncRetry.current.preview = window.setTimeout(() => {
              const l = lastPaneLine.current.preview;
              if (Math.abs(l - paneScroll.current.line) > 0.35) apply(l);
            }, 200);
          }
        }
      }}
      onClick={
        mode === "live" && !liveEditing
          ? (e) => {
              // Images select themselves (toolbar); every other
              // tap opens editing in that paragraph.
              if ((e.target as HTMLElement).closest("img")) return;
              const el = (e.target as HTMLElement).closest<HTMLElement>("[data-line]");
              if (el?.dataset.line) lastTouchedLine.current = Number(el.dataset.line);
              const line = el ? Number(el.dataset.line) : 1;
              const offset = text
                .split("\n")
                .slice(0, line - 1)
                .reduce((n, l) => n + l.length + 1, 0);
              // jumpToOffset mounts the editor, places the caret
              // in the tapped paragraph and scrolls it into view.
              // Setting selection alone opened editing at the top
              // of the document, wherever the tap had landed.
              paneScroll.current.source = "preview";
              jumpToOffset(offset);
            }
          : undefined
      }
      className={`zet-pane h-full min-h-0 w-full min-w-0 max-w-full overflow-x-hidden overflow-y-auto bg-background px-1 pb-[38dvh] pt-6 text-foreground [&_.prose-zet>*:first-child]:mt-0 ${
        reading ? "[&_.prose-zet]:text-[19px] [&_.prose-zet]:leading-[1.8]" : ""
      } ${mode === "live" && !liveEditing ? "cursor-text" : ""}`}
      role={mode === "live" && !liveEditing ? "textbox" : undefined}
      aria-label={mode === "live" && !liveEditing ? "Tap a paragraph to edit" : undefined}
    >
      {text.trim() ? (
        <MarkdownPreview
          source={text}
          features={features}
          onWikiLink={openWiki}
          onTag={(tag) => {
            setLibraryTag(tag);
            setLibraryOpen(true);
          }}
          onToggleTask={toggleTask}
          onImageSelect={(img: ImageSelection) => {
            const candidates = findImages(text).filter((c) => c.src === img.src);
            const match = candidates.find((c) => c.line === img.line) ?? candidates[0];
            if (match) {
              setSelectedImage(match);
              lastTouchedLine.current = match.line;
            }
          }}
        />
      ) : (
        <p className="pt-16 text-center text-muted-foreground/70">
          {mode === "live" ? "Tap to start writing…" : "Nothing here yet."}
        </p>
      )}
    </div>
  );

  return (
    <main
      className="relative flex h-[100dvh] flex-col overflow-hidden bg-background text-foreground"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files ?? []);
        if (!files.length) return;
        const imageFiles = files.filter(
          (f) =>
            f.type.startsWith("image/") ||
            /\.(png|jpe?g|gif|webp|svg|avif|heic|heif)$/i.test(f.name),
        );
        if (imageFiles.length) {
          // Images insert where they land: after the block under
          // the pointer in a preview, at the caret in the editor,
          // otherwise at the end. Non-images are named, not lost.
          const under = document
            .elementFromPoint(e.clientX, e.clientY)
            ?.closest<HTMLElement>("[data-line]");
          const ta = editorRef.current;
          const target: InsertTarget =
            under?.dataset.line && mode !== "write"
              ? { kind: "afterLine", line: Number(under.dataset.line) }
              : ta && document.activeElement === ta
                ? { kind: "caret" }
                : { kind: "end" };
          void insertImageFiles(files, target);
          return;
        }
        openFile(files[0]);
        if (files.length > 1) {
          flash(
            `Opened ${files[0].name} — ${files.length - 1} more file${files.length > 2 ? "s" : ""} not opened`,
          );
        }
      }}
    >
      {/* Header — floating, quiet, auto-hides while writing. The
          space it floats in is always reserved, so text never jumps. */}
      <header
        className={`absolute inset-x-0 top-0 z-30 px-2 pt-2 zet-trans sm:pt-3 ${
          chromeVisible || menu ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        {menu && (
          <div
            className="scrim fixed inset-0 -z-10"
            onMouseDown={() => setMenu(null)}
            aria-hidden="true"
          />
        )}
        <div className="sheet mx-auto w-full max-w-[1180px] rounded-[28px] border border-border px-1.5 py-1.5">
          <div className="flex h-9 items-center gap-1.5 pl-2 sm:gap-2 sm:pl-3">
            <button
              onClick={() => setLibraryOpen((v) => !v)}
              title={`Library (${shortcutKeys("library")})`}
              aria-label="Toggle library"
              aria-expanded={libraryOpen}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full zet-trans hover:bg-muted ${
                libraryOpen ? "bg-muted text-foreground" : "text-muted-foreground"
              }`}
            >
              <LibraryIcon />
            </button>
            <button
              onClick={() => {
                setMenu(null);
                void navigate({ to: "/product" });
              }}
              className="hidden shrink-0 font-serif text-[17px] font-semibold tracking-tight zet-trans hover:text-primary min-[430px]:block"
              title="Product page"
              aria-label="Open the zettel product page"
            >
              zettel
            </button>
            <input
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              onBlur={normalizeFilename}
              spellCheck={false}
              aria-label="Note name"
              className="hidden w-28 min-w-0 truncate bg-transparent text-[13px] text-muted-foreground outline-none zet-trans placeholder:text-muted-foreground/60 focus:text-foreground lg:block"
              placeholder="untitled.md"
            />
            <div
              role="group"
              aria-label="View"
              className="mx-auto hidden items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[12px] sm:flex"
            >
              {(["write", "split", "read", "live"] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  title={
                    m === "live"
                      ? `Live — tap a paragraph to edit it in place (${shortcutKeys("cycleMode")} cycles views)`
                      : `${m[0].toUpperCase()}${m.slice(1)} view (${shortcutKeys("cycleMode")} cycles views)`
                  }
                  className={`rounded-full px-3 py-1 capitalize zet-trans ${
                    mode === m
                      ? "bg-background text-foreground shadow-soft"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            {collab.state.enabled && (
              <span
                className="hidden items-center gap-1.5 text-[11px] font-medium text-primary md:inline-flex"
                title={`Room ${collab.state.room} · ${collab.state.status} · last writer wins`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    collab.state.status === "connected" ? "bg-primary" : "bg-amber-500"
                  }`}
                />
                Room · {collab.state.peers}
              </span>
            )}
            <span
              className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground"
              title={goalPct !== null ? `${goalPct}% of your ${goalWords}-word goal` : undefined}
            >
              {selectionWords > 0
                ? `${selectionWords} selected`
                : `${stats.words} words${goalPct !== null ? ` · ${goalPct}%` : ""} · ${stats.minutes} min`}
            </span>
            {slideCount > 1 && (
              <button
                onClick={() => setWorkbenchIndex(0)}
                title="Slide workbench — one slide, its Markdown, fitting layouts"
                className="hidden h-8 shrink-0 items-center rounded-full px-3 text-[12px] font-medium text-foreground/85 zet-trans hover:bg-muted sm:inline-flex"
              >
                Slides
              </button>
            )}
            <button
              onClick={() => setPresentation(true)}
              title="Present as slides (F5)"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-foreground/85 zet-trans hover:bg-muted"
            >
              <PresentIcon /> Present
            </button>
            <IconBtn
              label="More — notes, share, view, app"
              onClick={() => setMenu((m) => (m === "more" ? null : "more"))}
            >
              <DotsIcon />
            </IconBtn>
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,.txt,.json,.html,.htm,.pdf,image/*,application/pdf,text/markdown,text/plain"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) openFile(f);
                e.currentTarget.value = "";
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 pb-0.5 pl-3 pr-1 pt-1 sm:hidden">
            <span className="min-w-0 truncate text-[11px] text-muted-foreground">
              {noteTitle(active ?? { name: filename, text })}
            </span>
            <div
              role="group"
              aria-label="View"
              className="flex shrink-0 items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[12px]"
            >
              {(["write", "split", "read", "live"] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  title={
                    m === "live"
                      ? "Live — tap a paragraph to edit it in place"
                      : `${m[0].toUpperCase()}${m.slice(1)} view`
                  }
                  className={`rounded-full px-3 py-1 capitalize zet-trans ${
                    mode === m
                      ? "bg-background text-foreground shadow-soft"
                      : "text-muted-foreground"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {menu === "more" && (
          <Popover onClose={() => setMenu(null)} alignRight wide tall>
            <div className="px-2.5 pb-0.5 pt-1">
              <input
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                onBlur={normalizeFilename}
                spellCheck={false}
                aria-label="Note name"
                className="w-full truncate bg-transparent font-serif text-[15px] font-semibold outline-none placeholder:text-muted-foreground/60"
                placeholder="untitled.md"
              />
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                {saveError
                  ? "Saving is blocked — see the banner"
                  : saved
                    ? `Saved ${timeAgo(saved)} · on this device`
                    : "Autosaves on this device"}
                {` · ${notes.length} note${notes.length === 1 ? "" : "s"}`}
              </div>
            </div>
            <Sep />
            <MenuGroup>Notes</MenuGroup>
            <MenuItem
              onClick={() => {
                createNote("untitled.md", "# Untitled\n\n");
                setMenu(null);
              }}
              hint={shortcutKeys("newNote")}
            >
              New note
            </MenuItem>
            <MenuItem
              onClick={() => {
                setQuickOpen(true);
                setMenu(null);
              }}
              hint={shortcutKeys("quickOpen")}
            >
              Quick open…
            </MenuItem>
            <MenuItem
              onClick={() => {
                fileInputRef.current?.click();
                setMenu(null);
              }}
            >
              Open file as new note…
            </MenuItem>
            <MenuItem
              onClick={() => {
                setDocPanelSection("create");
                setDocPanelOpen(true);
                setMenu(null);
              }}
            >
              Templates & history…
            </MenuItem>
            <MenuItem
              onClick={() => {
                snapshot("manual");
                setMenu(null);
              }}
              hint={shortcutKeys("snapshot")}
            >
              Snapshot now
            </MenuItem>
            <MenuItem
              onClick={() => setMenu("versions")}
              hint={versions.length ? String(versions.length) : undefined}
            >
              History…
            </MenuItem>
            <Sep />
            <MenuGroup>Share & export</MenuGroup>
            <MenuItem onClick={startCollaboration}>
              {collab.state.enabled ? "Copy room link" : "Start room (last writer wins)"}
            </MenuItem>
            {collab.state.enabled && (
              <MenuItem
                onClick={() => {
                  collab.stop();
                  setMenu(null);
                  flash("Room closed");
                }}
              >
                End room
              </MenuItem>
            )}
            <MenuItem
              onClick={() => {
                void shareLink();
                setMenu(null);
              }}
            >
              Share link…
            </MenuItem>
            <MenuItem
              onClick={() => {
                void copyMarkdown();
                setMenu(null);
              }}
            >
              Copy markdown
            </MenuItem>
            <MenuItem
              onClick={() => {
                setExportOpen(true);
                setMenu(null);
              }}
            >
              Export…
            </MenuItem>
            <Sep />
            <MenuGroup>View</MenuGroup>
            <MenuItem
              onClick={() => {
                setSearchOpen(true);
                setMenu(null);
              }}
              hint={shortcutKeys("search")}
            >
              Search & replace…
            </MenuItem>
            <MenuItem
              onClick={() => {
                setFocus(true);
              }}
              hint={shortcutKeys("focus")}
            >
              Focus
            </MenuItem>
            <MenuItem
              onClick={() => {
                setTypewriter((v) => !v);
                setMenu(null);
              }}
              hint={typewriter ? "on" : shortcutKeys("typewriter")}
            >
              Typewriter
            </MenuItem>
            <MenuItem
              onClick={() => {
                setFocusSentence((v) => !v);
                setMenu(null);
              }}
              hint={focusSentence ? "on" : "off"}
            >
              Focus by sentence
            </MenuItem>
            <MenuItem
              onClick={() => {
                setStyleCheck((v) => !v);
                setMenu(null);
              }}
              hint={styleCheck ? "on" : "off"}
            >
              Style hints
            </MenuItem>
            {mode === "split" && (
              <MenuItem
                onClick={() => {
                  setSplitSync((v) => !v);
                  setMenu(null);
                }}
                hint={splitSync ? "on" : "off"}
              >
                Preview follows editor
              </MenuItem>
            )}
            <MenuItem
              onClick={() => {
                setShowToolbar((v) => !v);
                setMenu(null);
              }}
              hint={showToolbar ? "on" : "off"}
            >
              Format bar
            </MenuItem>
            <Sep />
            <MenuGroup>App</MenuGroup>
            {slideCount > 1 && (
              <MenuItem
                onClick={() => {
                  setWorkbenchIndex(0);
                  setMenu(null);
                }}
                hint={`${slideCount} slides`}
              >
                Slide workbench…
              </MenuItem>
            )}
            <MenuItem
              onClick={() => {
                setLearn(true);
                setMenu(null);
              }}
            >
              Learn markdown…
            </MenuItem>
            <MenuItem
              onClick={() => {
                setSettingsOpen(true);
                setMenu(null);
              }}
            >
              Settings…
            </MenuItem>
            <MenuItem
              onClick={() => {
                setMenu(null);
                void navigate({ to: "/product" });
              }}
            >
              Product page…
            </MenuItem>
          </Popover>
        )}

        {menu === "versions" && (
          <Popover onClose={() => setMenu(null)} alignRight wide tall>
            <div className="flex items-center justify-between px-2.5 pb-1 pt-1">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                History
              </span>
              <button
                onClick={() => snapshot("manual")}
                className="rounded-full bg-foreground px-2 py-0.5 text-[11px] font-medium text-background"
              >
                Snapshot now
              </button>
            </div>
            {versions.length === 0 ? (
              <div className="px-2.5 py-4 text-[12px] text-muted-foreground">
                No snapshots yet. One is taken automatically every couple of minutes when a note
                changes a lot, or press {shortcutKeys("snapshot")}.
              </div>
            ) : (
              <div className="scroll-clean max-h-[60dvh] overflow-y-auto overscroll-contain">
                {versions.map((v) => (
                  <div
                    key={v.id}
                    className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[13px] text-foreground/90">
                        {v.name}{" "}
                        <span className="text-muted-foreground">· {v.label ?? "snapshot"}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {new Date(v.at).toLocaleString()} · {v.text.length} chars
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1 opacity-60 group-hover:opacity-100">
                      <button
                        onClick={() => restore(v)}
                        className="rounded-md bg-muted px-2 py-0.5 text-[11px] hover:bg-accent"
                      >
                        Restore
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm("Delete this snapshot?"))
                            setVersions((p) => p.filter((x) => x.id !== v.id));
                        }}
                        aria-label="Delete snapshot"
                        title="Delete snapshot"
                        className="rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-destructive"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Popover>
        )}
      </header>

      {saveError && (
        <div className="absolute inset-x-0 top-[4.75rem] z-40 flex justify-center px-3">
          <div className="sheet flex max-w-xl items-center gap-3 rounded-2xl border border-destructive/40 px-4 py-2.5 text-[13px] shadow-pop">
            <span className="min-w-0">{saveError}</span>
            <button
              onClick={() => void downloadBundle()}
              className="shrink-0 rounded-full bg-foreground px-3 py-1 font-medium text-background"
            >
              Export bundle
            </button>
            <button
              onClick={() => setSaveError(null)}
              aria-label="Dismiss"
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Page: library rail + one centred column. The column width
          never depends on which chrome is visible, so focus mode
          cannot squeeze the text into a rail. */}
      <div className="flex min-h-0 flex-1 gap-2 px-2 pb-16 pt-[4.75rem] sm:px-4 sm:pt-[5.25rem]">
        {libraryOpen && !focus && (
          <>
            <div
              className="scrim fixed inset-0 z-20 lg:hidden"
              onMouseDown={() => setLibraryOpen(false)}
              aria-hidden="true"
            />
            <aside
              className="sheet fixed inset-y-0 left-0 z-30 flex w-[300px] max-w-[86vw] flex-col border-r border-border pt-[4.75rem] lg:static lg:z-auto lg:w-[264px] lg:shrink-0 lg:rounded-3xl lg:border lg:pt-0"
              aria-label="Note library"
            >
              <LibraryPanel
                notes={notes}
                activeId={activeId}
                onOpen={openNote}
                onNew={() => createNote("untitled.md", "# Untitled\n\n")}
                onDelete={deleteNote}
                onJumpHeading={onOutlineJump}
                onSearchEscape={focusEditor}
                initialTag={libraryTag}
                activeHeadingLine={
                  outlinePin ??
                  outlineOf(text)
                    .filter((h) => h.line <= topLine)
                    .at(-1)?.line
                }
              />
            </aside>
          </>
        )}

        <section className="flex min-h-0 min-w-0 flex-1 justify-center">
          {mode === "write" && (
            <div className="h-full w-full min-w-0 max-w-[720px]">{editorPane}</div>
          )}
          {mode === "split" && (
            <div className="flex h-full w-full min-w-0 max-w-[1180px] flex-col gap-2 md:flex-row md:gap-0">
              <div className="min-h-0 min-w-0 flex-1 md:basis-0 md:pr-5">{editorPane}</div>
              <div className="min-h-0 min-w-0 flex-1 border-t border-border pt-2 md:basis-0 md:border-l md:border-t-0 md:pl-5 md:pt-0">
                {previewPane(false)}
              </div>
            </div>
          )}
          {mode === "read" && (
            <div className="h-full w-full min-w-0 max-w-[720px]">{previewPane(true)}</div>
          )}
          {mode === "live" && (
            <div className="flex h-full w-full max-w-[720px] flex-col">
              <div className="pointer-events-none flex h-7 shrink-0 items-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[11px] font-medium uppercase leading-none tracking-[0.14em] text-foreground/80 shadow-soft">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      liveEditing ? "bg-primary" : "bg-muted-foreground/60"
                    }`}
                  />
                  {liveEditing
                    ? "Live · editing — Esc for preview"
                    : "Live · tap a paragraph to edit"}
                </span>
              </div>
              <div
                className="min-h-0 flex-1"
                onBlur={() => {
                  if (liveConfig.autoPreview && !liveConfig.alwaysEditing && !menu) {
                    window.setTimeout(() => {
                      if (document.activeElement !== editorRef.current) setLiveEditing(false);
                    }, 120);
                  }
                }}
              >
                {liveEditing ? editorPane : previewPane(false)}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Format dock */}
      {menu === "insert" && (
        <div
          className="scrim fixed inset-0 z-20"
          onMouseDown={() => setMenu(null)}
          aria-hidden="true"
        />
      )}
      {showDock && (
        <div
          className={`absolute inset-x-0 bottom-0 z-30 flex justify-center px-2 pb-3 zet-trans ${
            chromeVisible || menu === "insert" ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <div className="sheet relative flex items-center gap-0.5 rounded-full border border-border px-1.5 py-1 text-[13px]">
            <TB title="Heading (cycles ## → ### → none)" onClick={cycleHeading}>
              H
            </TB>
            <TB title={`Bold ${shortcutKeys("bold")}`} onClick={() => wrap("**")}>
              <b>B</b>
            </TB>
            <TB title={`Italic ${shortcutKeys("italic")}`} onClick={() => wrap("*")}>
              <i>I</i>
            </TB>
            <TBSep />
            <TB title="Bulleted list" onClick={() => linePrefix("- ")}>
              •
            </TB>
            <TB title="Quote" onClick={() => linePrefix("> ")}>
              “”
            </TB>
            <TB title={`Link ${shortcutKeys("link")}`} onClick={insertLink}>
              Link
            </TB>
            <TBSep />
            <TB title="Slide break — a new slide in Present" onClick={() => insertBlock("---")}>
              Slide
            </TB>
            <button
              onMouseDown={(e) => {
                e.preventDefault();
                setMenu(menu === "insert" ? null : "insert");
              }}
              title="Insert table, image, code, math…"
              aria-haspopup="menu"
              aria-expanded={menu === "insert"}
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 zet-trans ${
                menu === "insert"
                  ? "bg-muted text-foreground"
                  : "text-foreground/80 hover:bg-muted hover:text-foreground"
              }`}
            >
              Insert <span className="text-[10px] text-muted-foreground">▾</span>
            </button>
            {menu === "insert" && (
              <div
                data-pop
                className="sheet zet-pop absolute bottom-full right-0 mb-2 max-h-[70dvh] w-[240px] overflow-y-auto scroll-clean rounded-3xl p-1.5 text-[13px] shadow-pop"
              >
                <MenuItem
                  onClick={() => {
                    linePrefix((i) => `${i + 1}. `);
                    setMenu(null);
                  }}
                >
                  Numbered list
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    linePrefix("- [ ] ");
                    setMenu(null);
                  }}
                >
                  Task list
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    pickImage();
                    setMenu(null);
                  }}
                  hint="several at once"
                >
                  Image…
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    setImageUrlDialog({});
                    setMenu(null);
                  }}
                  hint="embed or link"
                >
                  Image from URL…
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    insertBlock("| col 1 | col 2 | col 3 |\n|---|---|---|\n|   |   |   |");
                    setMenu(null);
                  }}
                >
                  Table
                </MenuItem>
                <Sep />
                <MenuItem
                  onClick={() => {
                    insertBlock("$$\n\n$$");
                    setMenu(null);
                  }}
                  hint="LaTeX"
                >
                  Math block
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    insertBlock("```ts\n\n```");
                    setMenu(null);
                  }}
                >
                  Code block
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    insertBlock("```python\nprint('hello')\n```");
                    setMenu(null);
                  }}
                  hint="runnable"
                >
                  Python
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    insertBlock("```mermaid\nflowchart LR\n  A --> B\n```");
                    setMenu(null);
                  }}
                >
                  Diagram
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    insertBlock("```chart\nApples, 12\nPears, 7\nPlums, 19\n```");
                    setMenu(null);
                  }}
                  hint="label, value"
                >
                  Chart
                </MenuItem>
                <Sep />
                <MenuItem
                  onClick={() => {
                    wrap("~~");
                    setMenu(null);
                  }}
                >
                  Strikethrough
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    wrap("`");
                    setMenu(null);
                  }}
                >
                  Inline code
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    wrap("==");
                    setMenu(null);
                  }}
                >
                  Highlight
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    insertFootnote();
                    setMenu(null);
                  }}
                >
                  Footnote
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    wrap("[[", "]]");
                    setMenu(null);
                  }}
                  hint="link a note"
                >
                  Wiki link
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    const toc = tocMarkdown(text);
                    if (toc) insertBlock(toc);
                    else flash("Add ## headings first — the contents list is built from them");
                    setMenu(null);
                  }}
                >
                  Table of contents
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    insertBlock("<!-- notes:  -->");
                    setMenu(null);
                  }}
                  hint="presenter only"
                >
                  Speaker note
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    const on = !hasTitlesDirective(text);
                    setText(withTitlesDirective(text, on));
                    setMenu(null);
                    flash(
                      on
                        ? "Titles deck on: headings are slides, paragraphs are speaker notes"
                        : "Titles deck off — slides follow --- again",
                    );
                  }}
                  hint={hasTitlesDirective(text) ? "on" : "off"}
                >
                  Titles as slides, paragraphs as notes
                </MenuItem>
                <MenuItem onClick={() => setLayoutMenuOpen((v) => !v)} hint="this slide">
                  Slide layout…
                </MenuItem>
                {layoutMenuOpen && (
                  <div className="mx-1 mb-1 grid grid-cols-2 gap-0.5 rounded-2xl bg-muted/50 p-1">
                    {(["auto", ...LAYOUT_NAMES] as const).map((name) => (
                      <button
                        key={name}
                        onClick={() => {
                          const ta = editorRef.current;
                          const upto = ta ? text.slice(0, ta.selectionStart) : text;
                          const slideIndex = splitSlides(upto, autoLayout).length - 1;
                          setText(setSlideLayout(text, Math.max(0, slideIndex), name));
                          setLayoutMenuOpen(false);
                          setMenu(null);
                          flash(
                            name === "auto"
                              ? "Slide layout: automatic"
                              : `Slide layout directive written: ${name}`,
                          );
                        }}
                        className="rounded-xl px-2 py-1 text-left text-[12px] text-foreground/80 zet-trans hover:bg-accent"
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-background/50 backdrop-blur-sm">
          <div className="sheet rounded-2xl border border-dashed border-foreground/30 px-8 py-6 text-center">
            <div className="text-base font-medium tracking-tight">Drop here</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              Images insert into this note at the cursor · documents open as a new note
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[90] flex justify-center px-3">
          <div className="sheet max-w-xl rounded-full px-4 py-1.5 text-center text-[12px] text-foreground shadow-pop">
            {toast}
          </div>
        </div>
      )}

      {focus && chromeVisible && (
        <button
          onClick={() => setFocus(false)}
          className="sheet fixed right-3 top-3 z-40 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground zet-trans hover:text-foreground"
        >
          {mode === "live" && liveEditing ? "focus on · Esc for preview" : "exit focus · Esc"}
        </button>
      )}

      {actionToast && (
        <div className="fixed inset-x-0 bottom-20 z-[90] flex justify-center px-3">
          <div className="sheet flex max-w-xl items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-[12px] text-foreground shadow-pop">
            <span className="min-w-0">{actionToast.message}</span>
            {actionToast.actionLabel && actionToast.onAction && (
              <button
                onClick={() => {
                  actionToast.onAction?.();
                  setActionToast(null);
                }}
                className="shrink-0 rounded-full bg-foreground px-3 py-1 font-medium text-background"
              >
                {actionToast.actionLabel}
              </button>
            )}
            <button
              onClick={() => setActionToast(null)}
              aria-label="Dismiss"
              className="shrink-0 rounded-full px-2 py-1 text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {(() => {
        // The image toolbar: for a clicked image in a preview, or
        // for the image whose line holds the caret while writing.
        const caretImage =
          !selectedImage &&
          (mode === "write" || mode === "split" || (mode === "live" && liveEditing))
            ? findImages(text).find(
                (c) =>
                  selection[0] >= c.start &&
                  selection[0] <= c.end &&
                  `${activeId}:${c.start}` !== suppressedCaretImage,
              )
            : undefined;
        const activeImage = selectedImage ?? caretImage;
        if (!activeImage || presentation) return null;
        return (
          <div className="fixed inset-x-0 bottom-[4.5rem] z-40 flex justify-center px-3">
            <ImageToolbar
              value={{
                alt: activeImage.alt,
                caption: activeImage.caption,
                width: activeImage.width,
                align: activeImage.align,
                ratio: activeImage.ratio,
              }}
              onChange={(next) => rewriteImage(activeImage, next)}
              onEdit={() => void editSelectedImage(activeImage)}
              onReplace={() => replaceSelectedImage(activeImage)}
              onRemove={() => removeImage(activeImage)}
              onClose={() => {
                setSelectedImage(null);
                focusEditor();
              }}
            />
          </div>
        );
      })()}

      {imageUrlDialog && (
        <ImageUrlDialog
          initialUrl={imageUrlDialog.initialUrl ?? ""}
          onCancel={() => {
            setImageUrlDialog(null);
            focusEditor();
          }}
          onEmbed={async (url) => {
            const target: InsertTarget =
              imageUrlDialog.slideIndex !== undefined
                ? { kind: "slide", index: imageUrlDialog.slideIndex }
                : defaultImageTarget();
            const result = await insertImageFromUrl(url, true, target, imageUrlDialog.replaceText);
            if (result.ok) setImageUrlDialog(null);
            return result;
          }}
          onLink={(url) => {
            const target: InsertTarget =
              imageUrlDialog.slideIndex !== undefined
                ? { kind: "slide", index: imageUrlDialog.slideIndex }
                : defaultImageTarget();
            void insertImageFromUrl(url, false, target, imageUrlDialog.replaceText);
            setImageUrlDialog(null);
          }}
        />
      )}

      {shareUrl && (
        <section
          className="scrim fixed inset-0 z-[75] flex items-start justify-center px-3 pt-[14dvh]"
          onMouseDown={() => {
            setShareUrl(null);
            if (!exportOpen) focusEditor();
          }}
        >
          <div
            className="sheet zet-rise w-full max-w-xl rounded-3xl p-4 shadow-pop"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="font-serif text-[15px] font-semibold">Share link</div>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
              This URL carries the note's full source text itself — comments and speaker notes
              included — and opens as a new note for the reader. Anyone with the link can read all
              of it.
              {shareHasNotes ? " This note contains speaker notes; they travel in the link." : ""}
              {shareHasImages
                ? " Embedded images do not travel in links — the reader sees a placeholder with its alt text."
                : ""}
              {shareHasLinked
                ? " Linked images travel as URLs and load from their server for the reader."
                : ""}
            </p>
            <input
              readOnly
              autoFocus
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Share link URL"
              className="mt-3 w-full truncate rounded-xl bg-muted/60 px-3 py-2 font-mono text-[12px] outline-none"
            />
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`${shareUrl}&view=article`);
                    flash("Article link copied — opens in read view");
                  } catch {
                    flash("Select the link and copy it manually");
                  }
                }}
                className="rounded-full bg-muted px-4 py-1.5 text-[12px] font-medium zet-trans hover:bg-accent"
              >
                Copy as article
              </button>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`${shareUrl}&view=slides`);
                    flash("Slideshow link copied — notes show as subtitles");
                  } catch {
                    flash("Select the link and copy it manually");
                  }
                }}
                className="rounded-full bg-muted px-4 py-1.5 text-[12px] font-medium zet-trans hover:bg-accent"
              >
                Copy as slideshow
              </button>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareUrl);
                    flash("Share link copied");
                  } catch {
                    flash("Select the link and copy it manually");
                  }
                }}
                className="rounded-full bg-foreground px-4 py-1.5 text-[12px] font-medium text-background zet-trans hover:opacity-90"
              >
                Copy link
              </button>
              <button
                onClick={() => {
                  setShareUrl(null);
                  if (!exportOpen) focusEditor();
                }}
                className="rounded-full bg-muted px-4 py-1.5 text-[12px] font-medium zet-trans hover:bg-accent"
              >
                Done
              </button>
            </div>
          </div>
        </section>
      )}

      {quickOpen && (
        <QuickOpen
          notes={notes}
          activeId={activeId}
          onClose={() => {
            setQuickOpen(false);
            focusEditor();
          }}
          onOpenNote={(id) => {
            openNote(id);
            setQuickOpen(false);
            focusEditor();
          }}
          onCommand={(cmd) => {
            setQuickOpen(false);
            if (cmd === "new") createNote("untitled.md", "# Untitled\n\n");
            else if (cmd === "present") setPresentation(true);
            else if (cmd === "focus") setFocus(true);
            else if (cmd === "typewriter") setTypewriter((v) => !v);
            else if (cmd === "search") setSearchOpen(true);
            else if (cmd === "export") setExportOpen(true);
            else if (cmd === "settings") setSettingsOpen(true);
            else if (cmd === "share") void shareLink();
            else if (cmd === "snapshot") snapshot("manual");
            else if (cmd === "templates") {
              setDocPanelSection("templates");
              setDocPanelOpen(true);
            }
          }}
        />
      )}

      {searchOpen && (
        <SearchPanel
          notes={notes}
          activeId={activeId}
          onClose={() => {
            setSearchOpen(false);
            focusEditor();
          }}
          onJump={(noteId, at, len) => {
            if (noteId !== activeId) openNote(noteId);
            setSearchOpen(false);
            window.setTimeout(() => jumpToOffset(at, len), 60);
          }}
          onReplaceAll={(query, replacement) => {
            const count = text.toLowerCase().split(query.toLowerCase()).length - 1;
            if (!count) {
              flash("No matches in this note");
              return;
            }
            snapshot("before replace");
            setText(text.split(query).join(replacement));
            flash(`Replaced ${count} occurrence${count === 1 ? "" : "s"} in this note`);
          }}
        />
      )}

      {presentation && (
        <PresentationMode
          source={text}
          title={noteTitle({ name: filename, text })}
          filename={`${baseName()}.md`}
          features={features}
          onClose={() => setPresentation(false)}
          autoLayout={autoLayout}
          onAddImages={(files, slideIndex) =>
            insertImageFiles(files, { kind: "slide", index: slideIndex })
          }
          onRequestImageUrl={(slideIndex) => setImageUrlDialog({ slideIndex })}
          onSetLayout={(slideIndex, layout) =>
            setText(setSlideLayout(currentText(), slideIndex, layout))
          }
          slideTheme={slideTheme}
          onSetSlideTheme={setSlideTheme}
          titlesDeck={hasTitlesDirective(text)}
          onToggleTitlesDeck={() =>
            setText(withTitlesDirective(currentText(), !hasTitlesDirective(currentText())))
          }
          subtitles={presentSubtitles}
          onEditSlide={(slideIndex) => {
            setPresentation(false);
            setWorkbenchIndex(slideIndex);
          }}
        />
      )}

      {workbenchIndex !== null && (
        <SlideWorkbench
          source={text}
          title={noteTitle({ name: filename, text })}
          features={features}
          autoLayout={autoLayout}
          initialIndex={workbenchIndex}
          onChange={setText}
          onClose={() => {
            setWorkbenchIndex(null);
            focusEditor();
          }}
          onPresent={() => {
            setWorkbenchIndex(null);
            setPresentation(true);
          }}
        />
      )}

      {learn && (
        <LearnMode
          onClose={() => {
            setLearn(false);
            focusEditor();
          }}
          onOpenGuide={openGuide}
          onInsert={(snippet) => {
            insertBlock(snippet);
            setLearn(false);
            flash("Inserted example");
          }}
          onInsertTalkStarter={(starter) => {
            // The starter is a deck of its own: without a break
            // before it, its title slide merges into the note's
            // last slide instead of starting a new one.
            const snippet =
              text.trim() && !/---\s*$/.test(text.trimEnd()) ? `---\n\n${starter}` : starter;
            const { source, at } = insertBlock(snippet);
            setLearn(false);
            setWorkbenchIndex(slideIndexAtOffset(source, at));
            flash("Talk starter inserted — shape each slide in the workbench");
          }}
        />
      )}

      {editingImage && (
        <ImageEditor
          file={editingImage}
          onCancel={() => {
            setEditingImage(null);
            setEditingImageTarget(null);
          }}
          onConfirm={async (blob, name) => {
            const target = editingImageTarget;
            setEditingImage(null);
            setEditingImageTarget(null);
            const stored = await storeImage(blob).catch(() => null);
            if (!stored) {
              flash("Image storage is full or blocked — the edit was not saved.");
              return;
            }
            if (target) {
              // Alt, caption, size and alignment survive the edit.
              const dims =
                stored.meta.width && stored.meta.height
                  ? undefined
                  : await probeImage(blob).catch(() => undefined);
              rewriteImage(target, {
                src: stored.url,
                ratio:
                  stored.meta.width && stored.meta.height
                    ? `${stored.meta.width}x${stored.meta.height}`
                    : dims
                      ? `${dims.width}x${dims.height}`
                      : target.ratio,
              });
              flash("Image edited — caption and size kept");
            } else {
              const dims =
                stored.meta.width && stored.meta.height
                  ? undefined
                  : await probeImage(blob).catch(() => undefined);
              insertImageMarkdown(
                [
                  serializeImage({
                    alt: altFromFilename(name),
                    src: stored.url,
                    ratio:
                      stored.meta.width && stored.meta.height
                        ? `${stored.meta.width}x${stored.meta.height}`
                        : dims
                          ? `${dims.width}x${dims.height}`
                          : undefined,
                  }),
                ],
                { kind: "end" },
              );
            }
          }}
        />
      )}

      {settingsOpen && (
        <SettingsPanel
          onClose={() => {
            setSettingsOpen(false);
            focusEditor();
          }}
          theme={theme}
          setTheme={setTheme}
          fontSize={fontSize}
          setFontSize={setFontSize}
          serifEditor={serifEditor}
          setSerifEditor={setSerifEditor}
          focus={focus}
          setFocus={setFocus}
          features={features}
          setFeatures={setFeatures}
          liveConfig={liveConfig}
          setLiveConfig={(c) => {
            const next = typeof c === "function" ? c(liveConfig) : c;
            setLiveConfig(next);
            if (next.alwaysEditing) setLiveEditing(true);
          }}
          userName={userName}
          setUserName={setUserName}
          collabName={collab.state.me.name}
          collabEnabled={collab.state.enabled}
          collabRoom={collab.state.room ?? null}
          collabStatus={collab.state.status}
          collabPeers={collab.state.peers}
          typewriter={typewriter}
          setTypewriter={setTypewriter}
          focusSentence={focusSentence}
          setFocusSentence={setFocusSentence}
          styleCheck={styleCheck}
          setStyleCheck={setStyleCheck}
          goalWords={goalWords}
          setGoalWords={setGoalWords}
          autoLayout={autoLayout}
          setAutoLayout={setAutoLayout}
          onCleanupImages={async () => {
            const all = await listImages().catch(() => []);
            const used = new Set(notes.flatMap((n) => imageHashesIn(n.text)));
            const orphans = all.filter((img) => !used.has(img.hash));
            return orphans;
          }}
          onDeleteImages={async (hashes: string[]) => {
            for (const hash of hashes) await deleteImage(hash).catch(() => undefined);
            flash(
              hashes.length
                ? `${hashes.length} unused image${hashes.length === 1 ? "" : "s"} deleted from this device`
                : "No unused images",
            );
          }}
        />
      )}

      {exportOpen && (
        <ExportPanel
          onClose={() => {
            setExportOpen(false);
            focusEditor();
          }}
          escapeBlocked={shareUrl !== null}
          filename={`${baseName()}.md`}
          wordCount={stats.words}
          minutes={stats.minutes}
          charCount={stats.chars}
          previewHtml={async () => inlineZettelImagesInHtml(await renderHtml())}
          downloadMd={(opts) => void downloadMd(opts)}
          downloadSlidesHtml={() => void downloadSlidesHtml()}
          printSlides={(notes) => void printSlides(notes)}
          imageReport={exportReport}
          downloadHtml={downloadHtml}
          downloadPdf={downloadPdf}
          downloadPptx={downloadPptx}
          downloadBundle={() => void downloadBundle()}
          downloadTxt={downloadTxt}
          copyMarkdown={copyMarkdown}
          copyRich={copyRich}
          shareLink={shareLink}
        />
      )}

      {docPanelOpen && (
        <DocumentPanel
          initialSection={docPanelSection}
          onClose={() => {
            setDocPanelOpen(false);
            focusEditor();
          }}
          filename={filename}
          wordCount={stats.words}
          minutes={stats.minutes}
          templates={templates()}
          versions={versions}
          onNewPage={() => {
            createNote("untitled.md", "");
            setDocPanelOpen(false);
            markWelcomed();
            flash("New note");
          }}
          onOpenSample={() => {
            createNote("zettel.md", SAMPLE);
            setDocPanelOpen(false);
            flash("Sample added as a new note");
          }}
          onOpenLearn={() => {
            setLearn(true);
            setDocPanelOpen(false);
          }}
          onOpenPresentation={() => {
            setPresentation(true);
            setDocPanelOpen(false);
          }}
          onOpenSettings={() => {
            setSettingsOpen(true);
            setDocPanelOpen(false);
          }}
          onOpenFile={() => {
            fileInputRef.current?.click();
            setDocPanelOpen(false);
          }}
          onPickImage={() => {
            pickImage();
            setDocPanelOpen(false);
          }}
          onPasteFromClipboard={async () => {
            try {
              const t = await navigator.clipboard.readText();
              if (t) {
                createNote("pasted.md", t);
                flash("Pasted as a new note");
              }
            } catch {
              flash("Clipboard blocked");
            }
            setDocPanelOpen(false);
          }}
          onOpenExport={() => {
            setExportOpen(true);
            setDocPanelOpen(false);
          }}
          onQuickMd={() => {
            void downloadMd();
            setDocPanelOpen(false);
          }}
          onQuickPdf={() => {
            void downloadPdf();
            setDocPanelOpen(false);
          }}
          onCopyMarkdown={() => {
            void copyMarkdown();
            setDocPanelOpen(false);
          }}
          onCopyRich={() => {
            void copyRich();
            setDocPanelOpen(false);
          }}
          onCopyShareLink={() => {
            void shareLink();
            setDocPanelOpen(false);
          }}
          onLoadTemplate={(t) => {
            createNote(`${t.id}.md`, t.body);
            setDocPanelOpen(false);
            flash(`${t.name} added as a new note`);
          }}
          onRestoreVersion={(v) => {
            restore(v);
            setDocPanelOpen(false);
          }}
          onDeleteVersion={(id) => setVersions((p) => p.filter((x) => x.id !== id))}
          onSnapshot={() => snapshot("manual")}
          onInsertBlock={(snippet) => {
            insertBlock(snippet);
            setDocPanelOpen(false);
            flash("Inserted");
          }}
        />
      )}
    </main>
  );
}

/* ── Quick open (⌘K): notes and commands, keyboard first ──────── */
function QuickOpen({
  notes,
  activeId,
  onClose,
  onOpenNote,
  onCommand,
}: {
  notes: Note[];
  activeId: string;
  onClose: () => void;
  onOpenNote: (id: string) => void;
  onCommand: (cmd: string) => void;
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const commands = [
    { id: "new", label: "New note", hint: shortcutKeys("newNote") },
    { id: "present", label: "Present as slides", hint: "F5" },
    { id: "focus", label: "Focus mode", hint: shortcutKeys("focus") },
    { id: "typewriter", label: "Typewriter mode", hint: shortcutKeys("typewriter") },
    { id: "search", label: "Search & replace…", hint: shortcutKeys("search") },
    { id: "share", label: "Share link…", hint: "" },
    { id: "export", label: "Export…", hint: "" },
    { id: "snapshot", label: "Snapshot now", hint: shortcutKeys("snapshot") },
    { id: "templates", label: "Templates…", hint: "" },
    { id: "settings", label: "Settings…", hint: "" },
  ];
  const query = q.trim().toLowerCase();
  // Ranked live filter: title matches first (exact, prefix, then
  // substring), then file name, then body text. The current note
  // never wins a search just by sitting first in the list — Enter
  // opens the best match, not the note already open.
  const score = (n: Note): number => {
    if (!query) return n.id === activeId ? 1 : 2;
    const title = noteTitle(n).toLowerCase();
    const name = n.name.toLowerCase();
    let s = -1;
    if (title === query) s = 100;
    else if (title.startsWith(query)) s = 80;
    else if (title.includes(query)) s = 60;
    else if (name.includes(query)) s = 40;
    else if (n.text.toLowerCase().includes(query)) s = 20;
    if (s > 0 && n.id === activeId) s -= 5;
    return s;
  };
  const noteHits = notes
    .map((n) => ({ n, s: score(n) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || b.n.updatedAt - a.n.updatedAt)
    .slice(0, 8)
    .map((x) => x.n);
  const cmdHits = commands.filter((c) => !query || c.label.toLowerCase().includes(query));
  const items: { kind: "note" | "cmd"; id: string; label: string; hint: string }[] = [
    ...noteHits.map((n) => ({
      kind: "note" as const,
      id: n.id,
      label: noteTitle(n),
      hint:
        n.id === activeId
          ? "current"
          : query && !noteTitle(n).toLowerCase().includes(query)
            ? noteSnippet(n.text).slice(0, 42)
            : n.name,
    })),
    ...cmdHits.map((c) => ({ kind: "cmd" as const, id: c.id, label: c.label, hint: c.hint })),
  ];
  const choose = (i: number) => {
    const item = items[i];
    if (!item) return;
    if (item.kind === "note") onOpenNote(item.id);
    else onCommand(item.id);
  };
  return (
    <section
      className="scrim fixed inset-0 z-[65] flex items-start justify-center px-3 pt-[10dvh]"
      onMouseDown={onClose}
    >
      <div
        className="sheet zet-rise w-full max-w-xl rounded-3xl p-3 shadow-pop"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSel((s) => Math.min(items.length - 1, s + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSel((s) => Math.max(0, s - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              choose(sel);
            } else if (e.key === "Escape") onClose();
          }}
          placeholder="Open a note or run a command…"
          aria-label="Quick open"
          className="w-full bg-transparent px-2 py-1.5 font-serif text-lg outline-none placeholder:text-muted-foreground/60"
        />
        <div className="scroll-clean mt-2 max-h-[55dvh] overflow-y-auto overscroll-contain border-t border-border/60 pt-2">
          {items.length === 0 && (
            <p className="px-2 py-3 text-[13px] text-muted-foreground">Nothing matches.</p>
          )}
          {items.map((item, i) => (
            <button
              key={`${item.kind}-${item.id}`}
              onMouseEnter={() => setSel(i)}
              onClick={() => choose(i)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left zet-trans ${
                i === sel ? "bg-muted" : ""
              }`}
            >
              <span className="min-w-0 truncate text-[14px]">
                {item.kind === "cmd" && <span className="mr-2 text-muted-foreground">›</span>}
                {item.label}
              </span>
              <span className="shrink-0 text-[11px] text-muted-foreground">{item.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Search & replace across every note ───────────────────────── */
function SearchPanel({
  notes,
  activeId,
  onClose,
  onJump,
  onReplaceAll,
}: {
  notes: Note[];
  activeId: string;
  onClose: () => void;
  onJump: (noteId: string, at: number, len: number) => void;
  onReplaceAll: (query: string, replacement: string) => void;
}) {
  const [q, setQ] = useState("");
  const [replacement, setReplacement] = useState("");
  const [sel, setSel] = useState(0);
  const hits = useMemo(() => searchNotes(notes, q, 8).slice(0, 40), [notes, q]);
  return (
    <section
      className="scrim fixed inset-0 z-[65] flex items-start justify-center px-3 pt-[10dvh]"
      onMouseDown={onClose}
    >
      <div
        className="sheet zet-rise w-full max-w-xl rounded-3xl p-4 shadow-pop"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <SearchIcon />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(hits.length - 1, s + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(0, s - 1));
              } else if (e.key === "Enter" && hits[sel])
                onJump(hits[sel].note.id, hits[sel].at, q.trim().length);
            }}
            placeholder="Search all notes…"
            aria-label="Search all notes"
            className="min-w-0 flex-1 bg-transparent font-serif text-lg outline-none placeholder:text-muted-foreground/60"
          />
          <button
            onClick={onClose}
            className="rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
          >
            Esc
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <input
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            placeholder="Replace with… (this note)"
            aria-label="Replacement"
            className="min-w-0 flex-1 rounded-xl bg-muted/50 px-3 py-1.5 text-[13px] outline-none placeholder:text-muted-foreground/60 focus:bg-muted"
          />
          <button
            onClick={() => q.trim() && onReplaceAll(q.trim(), replacement)}
            className="shrink-0 rounded-full bg-foreground px-3 py-1.5 text-[12px] font-medium text-background disabled:opacity-40"
            disabled={q.trim().length < 2}
          >
            Replace all
          </button>
        </div>
        <div className="scroll-clean mt-3 max-h-[50dvh] overflow-y-auto overscroll-contain border-t border-border/60 pt-2">
          {q.trim().length < 2 && (
            <p className="px-1 py-3 text-[13px] text-muted-foreground">
              Type at least two characters. Everything searched lives only in this browser —
              {notes.length} note{notes.length === 1 ? "" : "s"}.
            </p>
          )}
          {q.trim().length >= 2 && hits.length === 0 && (
            <p className="px-1 py-3 text-[13px] text-muted-foreground">No matches in your notes.</p>
          )}
          {hits.map((h, i) => (
            <button
              key={`${h.note.id}-${h.at}-${i}`}
              onMouseEnter={() => setSel(i)}
              onClick={() => onJump(h.note.id, h.at, q.trim().length)}
              className={`block w-full rounded-xl px-3 py-2 text-left zet-trans ${
                i === sel ? "bg-muted" : "hover:bg-muted/60"
              }`}
            >
              <span className="text-[10px] uppercase tracking-wider text-primary">
                {noteTitle(h.note)}
                {h.note.id === activeId ? " · this note" : ""}
              </span>
              <span className="block truncate font-serif text-[14px] text-foreground/90">
                …{h.ctx}…
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── small UI helpers ─────────────────────────────────────────── */
function IconBtn({
  children,
  onClick,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground zet-trans hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}

function Popover({
  children,
  onClose,
  alignRight,
  wide,
  tall,
}: {
  children: React.ReactNode;
  onClose: () => void;
  alignRight?: boolean;
  wide?: boolean;
  tall?: boolean;
}) {
  useEffect(() => {
    const h = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest("[data-pop]") && !t.closest("button")) onClose();
    };
    window.addEventListener("mousedown", h);
    return () => window.removeEventListener("mousedown", h);
  }, [onClose]);
  return (
    <div className="relative mx-auto w-full max-w-[1180px]">
      <div
        data-pop
        className={`sheet zet-pop absolute mt-1.5 ${alignRight ? "right-0" : "left-0"} ${wide ? "w-[300px] max-w-[calc(100vw-1rem)]" : "w-[220px]"} ${
          tall
            ? "scroll-clean max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain"
            : "overflow-hidden"
        } rounded-3xl p-1.5 text-[13px] shadow-pop`}
      >
        {children}
      </div>
    </div>
  );
}

function MenuItem({
  children,
  onClick,
  hint,
}: {
  children: React.ReactNode;
  onClick: () => void;
  hint?: string;
}) {
  return (
    <button
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-xl px-2.5 py-1 text-left leading-5 text-foreground/90 zet-trans hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
    >
      <span>{children}</span>
      {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
    </button>
  );
}

function Sep() {
  return <div className="my-0.5 h-px bg-border" />;
}
function MenuGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2.5 pb-0 pt-1 text-[11px] font-medium uppercase leading-4 tracking-wider text-muted-foreground">
      {children}
    </div>
  );
}
function TB({
  children,
  onClick,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      title={title}
      aria-label={title}
      className="inline-flex h-7 min-w-[30px] items-center justify-center rounded-full px-1.5 text-foreground/80 zet-trans hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:outline-none"
    >
      {children}
    </button>
  );
}
function TBSep() {
  return <span className="mx-0.5 h-5 w-px self-center bg-border" />;
}

function SearchIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}
function DotsIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="19" cy="12" r="1.4" />
    </svg>
  );
}
function PresentIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M12 16v4" />
      <path d="m8 20 4-4 4 4" />
    </svg>
  );
}
function LibraryIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </svg>
  );
}

function timeAgo(ts: number) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );
}

/* Share-link compression (#s2=). Old #s= links keep working; new
   links use whichever form is shorter. */
async function compressText(text: string): Promise<string | null> {
  if (typeof CompressionStream === "undefined") return null;
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  const buf = await new Response(stream).arrayBuffer();
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 8192) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return encodeURIComponent(btoa(bin));
}

async function decompressText(encoded: string): Promise<string> {
  const bin = atob(decodeURIComponent(encoded));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}
