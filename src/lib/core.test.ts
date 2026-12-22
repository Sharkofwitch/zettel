// Smoke tests for the pure logic the product stands on: image
// syntax (ratio/parse/serialize), slide classification, slide
// splitting with speaker notes, and chart parsing. These run with
// Bun's built-in test runner — no extra dependencies — in CI on
// every pull request.
import { describe, expect, test } from "bun:test";
import {
  findImages,
  normalizeRatio,
  parseAttrs,
  parseImageLine,
  ratioCss,
  serializeImage,
} from "./image-syntax";
import { classifySlide, layoutCandidates } from "./slide-layout";
import {
  blockClickOffset,
  clickTextOffset,
  findBlockOffset,
  replaceSlideChunk,
  setChunkLayout,
  setSlideLayout,
  slideIndexAtOffset,
  slideSourceChunks,
  splitSlides,
} from "./slides";
import { emptyHistory, recordEdit, redoEdit, undoEdit } from "./workbench-history";
import { parseChartData } from "./chart";
import { outlineOf, searchNotes, tagsOf, wikiLinksOf } from "./notes";

describe("image syntax", () => {
  test("ratio spellings normalise to the x form", () => {
    expect(normalizeRatio("1600x900")).toBe("1600x900");
    expect(normalizeRatio("3/1")).toBe("3x1");
    expect(normalizeRatio("3:1")).toBe("3x1");
    expect(normalizeRatio("2.35/1")).toBe("2.35x1");
    expect(ratioCss("3/1")).toBe("3 / 1");
  });

  test("absurd or broken ratios are ignored, never errors", () => {
    expect(normalizeRatio("100/1")).toBeUndefined();
    expect(normalizeRatio("0x900")).toBeUndefined();
    expect(normalizeRatio("banana")).toBeUndefined();
    expect(normalizeRatio(undefined)).toBeUndefined();
  });

  test("attrs parse width, align and ratio, clamped", () => {
    expect(parseAttrs("width=small align=left ratio=3/1")).toEqual({
      width: "small",
      align: "left",
      ratio: "3x1",
    });
    expect(parseAttrs("width=250%").width).toBe("100%");
    expect(parseAttrs("nonsense")).toEqual({});
  });

  test("serialize -> parse round-trips, ratio survives", () => {
    const line = serializeImage({
      alt: "Harbour at dusk",
      src: "zettel://img/abc123",
      caption: "Altenbeken, December",
      width: "small",
      align: "left",
      ratio: "3/1",
    });
    const img = parseImageLine(line);
    expect(img?.alt).toBe("Harbour at dusk");
    expect(img?.src).toBe("zettel://img/abc123");
    expect(img?.caption).toBe("Altenbeken, December");
    expect(img?.width).toBe("small");
    expect(img?.align).toBe("left");
    expect(img?.ratio).toBe("3x1");
  });

  test("balanced parentheses in destinations parse", () => {
    const img = parseImageLine("![File](https://example.org/File_(1).jpg){ratio=4/3}");
    expect(img?.src).toBe("https://example.org/File_(1).jpg");
    expect(img?.ratio).toBe("4x3");
  });

  test("images inside fenced code are code, not images", () => {
    const text = "![real](a.jpg)\n\n```\n![fake](b.jpg)\n```\n";
    expect(findImages(text).map((i) => i.alt)).toEqual(["real"]);
  });
});

describe("slide classification", () => {
  test("title slide, title-text and blank", () => {
    expect(classifySlide("# On quiet tools").layout).toBe("title");
    expect(classifySlide("## A thought\n\nOne calm paragraph that carries the slide.").layout).toBe(
      "title-text",
    );
    expect(classifySlide("").layout).toBe("blank");
  });

  test("image order decides the split side", () => {
    // The paragraph must exceed the image-full short-line limit
    // (80 chars): one image plus a heading and a short line is
    // intentionally image-full, not a split.
    const line =
      "The harbour holds the last light of the day while the boats settle and the water turns quiet.";
    const textFirst = `## Harbour\n\n${line}\n\n![Harbour](h.jpg)`;
    const imageFirst = `![Harbour](h.jpg)\n\n## Harbour\n\n${line}`;
    expect(classifySlide(textFirst).layout).toBe("split-right");
    expect(classifySlide(imageFirst).layout).toBe("split-left");
  });

  test("one image with a heading is image-full", () => {
    expect(classifySlide("![Harbour](h.jpg)\n\n# Harbour").layout).toBe("image-full");
  });

  test("speaker notes never reach the slide body", () => {
    const slide = classifySlide("## Harbour\n\nVisible.\n\n<!-- notes: secret cue -->");
    expect(slide.notes).toContain("secret cue");
    expect(slide.body).not.toContain("secret cue");
  });

  test("directive wins, unknown directive warns and falls back", () => {
    const forced = classifySlide("<!-- layout: stack -->\n# Title");
    expect(forced.layout).toBe("stack");
    const unknown = classifySlide("<!-- layout: banana -->\n# Title");
    expect(unknown.warnings.join(" ")).toContain("banana");
  });
});

describe("slide splitting", () => {
  test("--- separates slides, notes stay with their slide", () => {
    const slides = splitSlides("# One\n\n<!-- notes: first cue -->\n\n---\n\n## Two\n\nBody.");
    expect(slides).toHaveLength(2);
    expect(slides[0].notes).toContain("first cue");
    expect(slides[0].body).not.toContain("first cue");
    expect(slides[1].title).toBe("Two");
  });

  test("--- inside a code fence is not a break", () => {
    const slides = splitSlides("# Code\n\n```\n---\n```\n\nStill one slide.");
    expect(slides).toHaveLength(1);
  });

  test("titles deck: headings become slides, paragraphs become notes", () => {
    const slides = splitSlides(
      "<!-- slides: titles -->\n# Opening\n\nSay this first.\n\n## Second\n\nAnd this.",
    );
    expect(slides).toHaveLength(2);
    expect(slides[0].title).toBe("Opening");
    expect(slides[0].notes).toContain("Say this first.");
    expect(slides[0].body).not.toContain("Say this first.");
  });
});

describe("charts and notes", () => {
  test("chart rows parse with a header", () => {
    const chart = parseChartData("Month, Value\nJan, 3\nFeb, 5");
    expect(chart?.rows).toEqual([
      { label: "Jan", value: 3 },
      { label: "Feb", value: 5 },
    ]);
    expect(parseChartData("just words")).toBeNull();
  });

  test("outline, tags, wiki links and search", () => {
    const text = "# Harbour\n\nSee [[Field notes]] #photo\n\n## Light\n";
    expect(outlineOf(text).map((h) => h.title)).toEqual(["Harbour", "Light"]);
    expect(tagsOf(text)).toContain("photo");
    expect(wikiLinksOf(text)).toEqual(["Field notes"]);
    const hits = searchNotes(
      [{ id: "1", name: "a.md", text, createdAt: 0, updatedAt: 0 }],
      "harbour",
    );
    expect(hits.length).toBeGreaterThan(0);
  });
});

describe("slide source chunks", () => {
  test("breaks: replacing one chunk leaves the rest byte-identical", () => {
    const source = "# One\n\nFirst.\n\n---\n\n## Two\n\n<!-- notes: cue -->\n\n---\n\n## Three\n";
    const chunks = slideSourceChunks(source);
    expect(chunks.map((c) => c.mode)).toEqual(["breaks", "breaks", "breaks"]);
    expect(chunks[1].raw).toContain("<!-- notes: cue -->");
    const next = replaceSlideChunk(source, 1, "## Two, edited\n\nNew body.\n\n");
    expect(next.startsWith("# One\n\nFirst.\n\n---\n")).toBe(true);
    expect(next.endsWith("---\n\n## Three\n")).toBe(true);
    expect(splitSlides(next)[1].title).toBe("Two, edited");
    // Roundtrip: putting the original raw back restores the source.
    expect(replaceSlideChunk(next, 1, chunks[1].raw)).toBe(source);
  });

  test("explicit blank slide between breaks keeps its chunk", () => {
    const source = "# One\n\n---\n\n---\n\n## Three\n";
    const chunks = slideSourceChunks(source);
    expect(chunks).toHaveLength(3);
    expect(splitSlides(source)).toHaveLength(3);
  });

  test("headings fallback chunks follow H1/H2", () => {
    const source = "# One\n\nAlpha.\n\n## Two\n\nBeta.\n";
    const chunks = slideSourceChunks(source);
    expect(chunks.map((c) => c.mode)).toEqual(["headings", "headings"]);
    const next = replaceSlideChunk(source, 0, "# One, edited\n\nAlpha.\n\n");
    expect(next.endsWith("## Two\n\nBeta.\n")).toBe(true);
    expect(replaceSlideChunk(next, 0, chunks[0].raw)).toBe(source);
  });

  test("titles deck chunks keep paragraphs with their heading", () => {
    const source =
      "<!-- slides: titles -->\n# Opening\n\nSay this first.\n\n- Evidence\n\n## Second\n\nAnd this.\n";
    const chunks = slideSourceChunks(source);
    expect(chunks.map((c) => c.mode)).toEqual(["titles", "titles"]);
    expect(chunks[0].raw).toContain("Say this first.");
    expect(chunks[0].separatorBefore).toContain("slides: titles");
    const next = replaceSlideChunk(source, 1, "## Second, edited\n\nAnd this.\n");
    expect(next.startsWith("<!-- slides: titles -->\n# Opening")).toBe(true);
    expect(splitSlides(next)[1].title).toBe("Second, edited");
    expect(replaceSlideChunk(next, 1, chunks[1].raw)).toBe(source);
  });

  // Regression: exercised validation lost slides 3-4 by appending
  // to slide 2's Markdown. The chunk's trailing blank line is
  // editable text; consuming it glued the last line onto the ---
  // separator (no break, or a setext underline) and merged the
  // following slides. Every edit shape must keep all other
  // slides byte-identical.
  test("paste/append/select-all edits never merge or delete other slides", () => {
    const source =
      "# One\n\nFirst.\n\n---\n\n## Two\n\n- alpha\n- beta\n\n---\n\n## Three\n\nThird.\n\n---\n\n## Four\n\nFourth.\n";
    const before = slideSourceChunks(source);
    const others = (next: string) => {
      const chunks = slideSourceChunks(next);
      expect(chunks).toHaveLength(4);
      expect(chunks[0].raw).toBe(before[0].raw);
      expect(chunks[2].raw).toBe(before[2].raw);
      expect(chunks[3].raw).toBe(before[3].raw);
      expect(splitSlides(next).map((s) => s.title)).toEqual([
        "One",
        expect.any(String),
        "Three",
        "Four",
      ]);
    };
    // Paste-style multi-char append at the very end of the chunk
    // (after its trailing blank line): the appended line sat
    // directly above --- and turned it into a setext underline.
    others(replaceSlideChunk(source, 1, before[1].raw + "Pasted sentence here."));
    // Append without the trailing blank line at all.
    others(replaceSlideChunk(source, 1, before[1].raw.trimEnd() + " more words"));
    // Select-all replace, no trailing newline: glued to ---.
    const replaced = replaceSlideChunk(source, 1, "## Two, rewritten\n\n- only point");
    others(replaced);
    // …and a further append after that replace.
    const chunkAfter = slideSourceChunks(replaced)[1];
    others(replaceSlideChunk(replaced, 1, chunkAfter.raw + "Appended again."));
    // Paste that itself contains a break: one more slide, the
    // rest still byte-identical.
    const pasted = replaceSlideChunk(
      source,
      1,
      before[1].raw + "Extra.\n\n---\n\n## Inserted\n\nNew.\n",
    );
    const pastedChunks = slideSourceChunks(pasted);
    expect(pastedChunks).toHaveLength(5);
    expect(pastedChunks[3].raw).toBe(before[2].raw);
    expect(pastedChunks[4].raw).toBe(before[3].raw);
    // Headings fallback: replacing chunk 1 must not glue the
    // next heading onto its last line.
    const headings = "# One\n\nAlpha.\n\n## Two\n\nBeta.\n\n## Three\n\nGamma.\n";
    const hNext = replaceSlideChunk(headings, 1, "## Two, edited\n\nBeta, edited.");
    expect(slideSourceChunks(hNext)).toHaveLength(3);
    expect(hNext.endsWith("## Three\n\nGamma.\n")).toBe(true);
    // Titles deck: same guard before the next heading.
    const titles = "<!-- slides: titles -->\n# Opening\n\nSay it.\n\n## Second\n\nAnd this.\n";
    const tNext = replaceSlideChunk(titles, 0, "# Opening\n\nSay it louder.");
    expect(slideSourceChunks(tNext)).toHaveLength(2);
    expect(tNext.endsWith("## Second\n\nAnd this.\n")).toBe(true);
  });

  // Regression: appending a bullet after a select-all replace
  // stored "-Delta appended point" — the space after the dash was
  // eaten when the draft synced against a trimmed chunk variant.
  // Typing char by char (including the trailing-space moment)
  // must preserve exact user text; only the separator guard may
  // add blank lines after the chunk.
  test("char-by-char typing preserves the space after a bullet dash", () => {
    let source =
      "# One\n\nFirst.\n\n---\n\n## Two\n\n- alpha\n- beta\n\n---\n\n## Three\n\nThird.\n";
    const target = "## Two, rewritten\n\n- only point\n- Delta appended point";
    let draft = "";
    for (const ch of target) {
      draft += ch;
      source = replaceSlideChunk(source, 1, draft);
      const chunk = slideSourceChunks(source)[1];
      // The stored chunk is the exact typed text plus at most
      // the separator guard's blank lines.
      expect(chunk.raw.startsWith(draft)).toBe(true);
    }
    expect(source).toContain("- Delta appended point");
    expect(source).not.toContain("-Delta");
    expect(slideSourceChunks(source)).toHaveLength(3);
  });

  // Regression: caret at the end of the last existing line,
  // Enter, then a bullet typed char by char. The newline and the
  // space after the dash were eaten in the device browser,
  // gluing "- Gamma point three-Delta appended point" onto one
  // line. The chunk replacement itself must preserve both at
  // every keystroke; the textarea is uncontrolled and Enter /
  // Space insert deterministically, so nothing echoes back.
  test("Enter at end of last line then bullet keeps newline and dash space", () => {
    let source =
      "# Title\n\nSub\n\n---\n\n## Key points\n\n- Alpha point one\n- Beta point two\n- Gamma point three\n\n---\n\n## Next\n\nBody.\n";
    let draft = slideSourceChunks(source)[1].raw;
    let caret = draft.indexOf("- Gamma point three") + "- Gamma point three".length;
    for (const ch of "\n- Delta appended point") {
      draft = draft.slice(0, caret) + ch + draft.slice(caret);
      caret++;
      source = replaceSlideChunk(source, 1, draft);
      const chunk = slideSourceChunks(source)[1];
    }
    expect(draft).toContain("- Gamma point three\n- Delta appended point");
    expect(source).toContain("- Gamma point three\n- Delta appended point");
    expect(source).not.toContain("three-Delta");
    expect(source).not.toContain("-Delta");
    expect(slideSourceChunks(source)).toHaveLength(3);
    expect(slideSourceChunks(source)[2].raw).toContain("## Next");
  });

  test("slideIndexAtOffset finds the first inserted starter slide", () => {
    const note = "# Existing\n\nOld.\n\n---\n\n## Also old\n\nOlder.\n";
    const starter = "---\n\n# Talk title\n\nName\n\n---\n\n## Problem\n";
    const source = note + "\n\n" + starter + "\n";
    expect(slideIndexAtOffset(source, note.length + 2)).toBe(2);
    expect(slideIndexAtOffset(source, 0)).toBe(0);
  });

  test("findBlockOffset maps rendered text back to raw offsets", () => {
    const raw =
      "## Harbour\n\n- alpha point\n- beta   point\n\nA [link](https://example.com) here.\n";
    expect(raw.slice(findBlockOffset(raw, "beta point"))).toStartWith("beta");
    expect(raw.slice(findBlockOffset(raw, "Harbour"))).toStartWith("Harbour");
    expect(findBlockOffset(raw, "not present at all")).toBe(-1);
    // Title slide: clicking the subtitle lands on the subtitle's
    // own Markdown line, not at the title block's start.
    const title =
      "# Test Talk Gamma\n\nA subtitle for the title slide\n\n<!-- note: welcome everyone -->\n\n";
    const at = findBlockOffset(title, "A subtitle for the title slide");
    expect(title.slice(at)).toStartWith("A subtitle for the title slide");
    expect(at).toBeGreaterThan(title.indexOf("\n\n"));
  });

  // The workbench click handler's first choice is the clicked
  // text node (caretRangeFromPoint). A subtitle node's text must
  // map to the subtitle line even though the title comes first in
  // the raw chunk; a title node maps to the title line.
  test("clickTextOffset maps the clicked node, not the first block", () => {
    const title =
      "# Test Talk Delta\n\nA subtitle for the title slide\n\n<!-- note: welcome everyone -->\n\n";
    const sub = clickTextOffset(title, "A subtitle for the title slide", 0);
    expect(title.slice(sub)).toStartWith("A subtitle for the title slide");
    const subMid = clickTextOffset(title, "A subtitle for the title slide", 2);
    expect(title.slice(subMid)).toStartWith("subtitle for the title slide");
    const head = clickTextOffset(title, "Test Talk Delta", 0);
    expect(title.slice(head)).toStartWith("Test Talk Delta");
    expect(clickTextOffset(title, "not on this slide", 0)).toBe(-1);
  });

  // Deterministic simulation of the actual workbench handlers:
  // the textarea is uncontrolled — its DOM value is the typed
  // text, onChange commits replaceSlideChunk(source, index,
  // value), the parent stores the emitted source verbatim
  // (setText identity), and nothing echoes back into the
  // textarea. Enter and Space insert through the keydown
  // handler. Typing Enter + a bullet char by char at the end of
  // the last line must keep both lines, at every keystroke.
  test("workbench handler simulation keeps Enter + bullet lines", () => {
    let source =
      "# Test Talk Delta\n\nA subtitle for the title slide\n\n---\n\n## Key points\n\n- Alpha point one\n- Beta point two\n- Gamma point three\n\n---\n\n## Next\n\nBody.\n";
    const index = 1;
    // Uncontrolled DOM value, initialised from the chunk once.
    let domValue = slideSourceChunks(source)[index].raw;
    let caret = domValue.indexOf("- Gamma point three") + "- Gamma point three".length;
    for (const ch of "\n- Delta appended point") {
      domValue = domValue.slice(0, caret) + ch + domValue.slice(caret);
      caret++;
      source = replaceSlideChunk(source, index, domValue);
      // The stored chunk starts with the exact typed text; only
      // the separator guard may add blank lines after it.
      expect(slideSourceChunks(source)[index].raw.startsWith(domValue)).toBe(true);
    }
    expect(domValue).toContain("- Gamma point three\n- Delta appended point");
    expect(source).toContain("- Gamma point three\n- Delta appended point");
    expect(source).not.toContain("three-Delta");
    expect(slideSourceChunks(source)).toHaveLength(3);
    expect(slideSourceChunks(source)[2].raw).toContain("## Next");
  });

  // The workbench click handler trusts the hit-tested block
  // element; the clicked text node only refines the offset when
  // it belongs to that block. A caret range pointing at the
  // title must not move a subtitle click into the title line.
  test("blockClickOffset trusts the block, not a stray caret node", () => {
    const title =
      "# Test Talk Epsilon\n\nA subtitle for the title slide\n\n<!-- note: welcome everyone -->\n\n";
    const sub = blockClickOffset(title, "A subtitle for the title slide", null, null);
    expect(title.slice(sub)).toStartWith("A subtitle for the title slide");
    // Stray node from the title block: ignored, subtitle line wins.
    const stray = blockClickOffset(title, "A subtitle for the title slide", "Test Talk Epsilon", 8);
    expect(title.slice(stray)).toStartWith("A subtitle for the title slide");
    // Node inside the subtitle refines the offset within the line.
    const refined = blockClickOffset(
      title,
      "A subtitle for the title slide",
      "A subtitle for the title slide",
      2,
    );
    expect(title.slice(refined)).toStartWith("subtitle for the title slide");
    const head = blockClickOffset(title, "Test Talk Epsilon", "Test Talk Epsilon", 0);
    expect(title.slice(head)).toStartWith("Test Talk Epsilon");
    expect(blockClickOffset(title, "not on this slide", null, null)).toBe(-1);
  });

  test("layout directive writes, replaces and removes cleanly", () => {
    const source = "## Harbour\n\nText.\n\n---\n\n## Two\n\nMore.\n";
    const forced = setSlideLayout(source, 0, "stack");
    expect(forced).toContain("<!-- layout: stack -->");
    expect(splitSlides(forced)[0].classified.layout).toBe("stack");
    const replaced = setSlideLayout(forced, 0, "title-text");
    expect(replaced.match(/layout:/g)).toHaveLength(1);
    const auto = setSlideLayout(replaced, 0, "auto");
    expect(auto).not.toContain("layout:");
    expect(auto).toContain("## Harbour");
    // Titles deck: directive lands under the heading.
    const titles = "<!-- slides: titles -->\n# Opening\n\nSay it.\n";
    const withLayout = setSlideLayout(titles, 0, "title");
    expect(withLayout).toContain("# Opening\n<!-- layout: title -->");
    expect(setChunkLayout(withLayout, "titles", "auto")).not.toContain("layout:");
  });
});

describe("layout candidates", () => {
  const possible = (raw: string) =>
    layoutCandidates(raw)
      .filter((c) => c.possible)
      .map((c) => c.layout);

  test("text slide: title-text and stack fit, image layouts explain why not", () => {
    const raw = "## Harbour\n\nOne calm paragraph that carries the slide.";
    expect(possible(raw)).toContain("title-text");
    expect(possible(raw)).toContain("stack");
    const split = layoutCandidates(raw).find((c) => c.layout === "split-left");
    expect(split?.possible).toBe(false);
    expect(split?.reason).toContain("image");
  });

  test("image slide: both split mirrors and image-full fit", () => {
    const line =
      "The harbour holds the last light of the day while the boats settle and the water turns quiet.";
    const raw = `## Harbour\n\n${line}\n\n![Harbour](h.jpg)`;
    expect(possible(raw)).toContain("split-left");
    expect(possible(raw)).toContain("split-right");
    expect(possible(raw)).toContain("image-full");
  });

  test("list, table, code and quote candidates", () => {
    expect(possible("## Points\n\n- One\n- Two\n- Three")).toContain("list");
    expect(possible("## Data\n\n| A | B |\n| --- | --- |\n| 1 | 2 |")).toContain("table");
    expect(possible("## Data\n\n| A | B |\n| --- | --- |\n| 1 | 2 |")).toContain("chart");
    expect(possible("## Code\n\n```ts\nconst x = 1;\n```")).toContain("code");
    expect(possible("> The best slide is the one nobody had to format.")).toContain("quote");
  });

  test("empty slide is blank only", () => {
    expect(possible("")).toEqual(["blank"]);
    expect(possible("<!-- notes: pause -->")).toEqual(["blank"]);
  });

  test("long slide carries a too-long warning", () => {
    const items = Array.from({ length: 16 }, (_, i) => `- Point ${i + 1} with some words`).join(
      "\n",
    );
    const list = layoutCandidates(`## Many\n\n${items}`).find((c) => c.layout === "list");
    expect(list?.classified.long).toBe(true);
    expect(list?.warnings.join(" ")).toMatch(/long/i);
    // Not offered as "fitting": the picker must not contradict
    // its own too-long warning.
    expect(list?.possible).toBe(false);
    expect(list?.reason).toMatch(/too long/i);
  });
});

describe("workbench history", () => {
  test("typing bursts coalesce, discrete edits always record", () => {
    let h = emptyHistory;
    h = recordEdit(h, "v0", "type:1", 1000);
    h = recordEdit(h, "v1", "type:1", 1200);
    h = recordEdit(h, "v2", "type:1", 1500);
    expect(h.past).toEqual(["v0"]);
    // A layout directive after the burst is its own step.
    h = recordEdit(h, "v3", null, 1600);
    expect(h.past).toEqual(["v0", "v3"]);
    // A later burst is a new step again.
    h = recordEdit(h, "v4", "type:1", 5000);
    expect(h.past).toEqual(["v0", "v3", "v4"]);
  });

  test("undo/redo round-trip and new edits clear redo", () => {
    let h = recordEdit(emptyHistory, "before", null, 0);
    const undone = undoEdit(h, "after");
    expect(undone?.source).toBe("before");
    h = undone!.history;
    const redone = redoEdit(h, "before");
    expect(redone?.source).toBe("after");
    h = recordEdit(undone!.history, "before", null, 10);
    expect(h.future).toEqual([]);
    expect(undoEdit(emptyHistory, "x")).toBeNull();
    expect(redoEdit(emptyHistory, "x")).toBeNull();
  });
});
