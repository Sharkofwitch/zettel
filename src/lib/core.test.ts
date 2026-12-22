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
import { classifySlide } from "./slide-layout";
import { splitSlides } from "./slides";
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
