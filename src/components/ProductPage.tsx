import { useEffect, useRef, useState, type ReactNode } from "react";

// The product page, at its own route (/product) so it can be shared
// and indexed. It is a product film, not a try-it page: trying
// belongs in the app. One persistent sheet on a pinned stage
// rotates, fans out and refolds through ten scenes while the
// reader scrolls — simulated typing, a simulated presentation,
// export planes, and markdown's simplicity shown in the motion
// itself ("a heading is one #", "a slide is ---").
//
// Native document scroll drives a smoothed progress value; the
// stage never hijacks wheel or touch, so the page keeps working
// with trackpads, Safari's collapsing chrome and assistive tech.
// Every scene rests (hold moments) before it moves on, one hero
// element stands in front per scene, companions stay smaller,
// labelled and separated. Reduced-motion readers get the same
// scenes standing still, scene by scene.
//
// Storage keys (zet.tel:*), share links (#s=, #room=) and the note
// model are untouched: this page only reads the theme key and
// writes the welcomed flag, exactly as before.

const BUILD = "2026-12-22-r7-scene03";

type Caption = {
  kick: string;
  title: ReactNode;
  body: ReactNode;
  reassure?: string;
  ctas?: boolean;
};

const CAPTIONS: Caption[] = [
  {
    kick: "zettel · in your browser",
    title: (
      <>
        One text.
        <br />
        <em>Every form.</em>
      </>
    ),
    body: "Write what you want to say. zettel turns it into a document, a presentation or a shareable article — no text boxes, no account.",
    reassure: "Free · no account · your notes stay on this device",
  },
  {
    kick: "Markdown is simple",
    title: (
      <>
        One character
        <br />
        is enough<em>.</em>
      </>
    ),
    body: (
      <>
        A heading is a <b>#</b>. A list is a <b>-</b>. A slide is three dashes. You write words; the
        form follows.
      </>
    ),
  },
  {
    kick: "Write · Read · Edit",
    title: (
      <>
        Calm,
        <br />
        in four <em>views.</em>
      </>
    ),
    body: "Write, Split, Read and Edit are layers of the same sheet. Focus lights one paragraph; the typewriter line holds the middle.",
  },
  {
    kick: "Library",
    title: (
      <>
        Notes that
        <br />
        <em>find</em> each other.
      </>
    ),
    body: "Links, tags and backlinks connect your thoughts. Search finds the sentence, not just the title.",
  },
  {
    kick: "Present",
    title: (
      <>
        Your script
        <br />
        becomes the <em>stage.</em>
      </>
    ),
    body: "Headings become slides, paragraphs stay your notes — as subtitles only you can see, with timer, laser and ink.",
  },
  {
    kick: "In the same text",
    title: (
      <>
        Formulas. Diagrams.
        <br />
        <em>Code. Data.</em>
      </>
    ),
    body: "Mathematics, diagrams, code and tables live in the same note and appear in the document as they do on the slide.",
  },
  {
    kick: "Learn Markdown",
    title: (
      <>
        Learn by
        <br />
        <em>making</em> something.
      </>
    ),
    body: "Complete guides for the app and examples for real purposes — lecture, essay, talk, exam. No syntax desert.",
  },
  {
    kick: "Share & export",
    title: (
      <>
        Leave in
        <br />
        every <em>format.</em>
      </>
    ),
    body: "As an article or slideshow by link, as PDF, HTML, Markdown, presentation or backup bundle — with an honest note on what travels, and what does not.",
  },
  {
    kick: "Private from the start",
    title: (
      <>
        Your words
        <br />
        stay <em>yours.</em>
      </>
    ),
    body: "Everything lives locally in your browser. Only what you explicitly share is shared.",
  },
  {
    kick: "Ready?",
    title: (
      <>
        Begin with
        <br />
        one <em>sentence.</em>
      </>
    ),
    body: "No account, no installation. Open zettel and write the first sentence — the rest follows.",
    ctas: true,
  },
];

const MODES = [
  {
    label: "Write",
    head: "One paragraph, lit.",
    body: (
      <>
        <span className="pf-faded pf-long">The previous thought steps back.</span>
        <span className="pf-faded pf-short">Earlier thoughts step back.</span>
        <br />
        <span className="pf-lit">This sentence carries everything right now.</span> The rest waits
        <span className="pf-long"> patiently at the edge.</span>
        <span className="pf-short">.</span>
        <br />
        <span className="pf-faded pf-long">And the next one comes when it is its turn.</span>
        <span className="pf-faded pf-short">The next one waits.</span>
      </>
    ),
  },
  {
    label: "Split",
    head: "Source and form, side by side.",
    body: "You write on the left, the document forms on the right — in sync line by line, without jumping.",
  },
  {
    label: "Read",
    head: "Only the text.",
    body: "Like a printed sheet: generous margins, quiet typography, nothing in between.",
  },
  {
    label: "Edit",
    head: "Type into the finished sheet.",
    body: "The rendered page stays editable — one click into the paragraph is enough.",
  },
];

const ORBITS = [
  {
    title: "On quiet tools",
    body: "A page should hold a thought the way a plate holds a photograph.",
    tags: ["#essay", "#tools"],
    hit: false,
  },
  {
    title: "Field notes",
    body: "“Shadows as engraving” — a hit in full-text search, not just the title.",
    tags: ["#photo", "#walk"],
    hit: true,
  },
  {
    title: "Reading list",
    body: "Essays on attention, a history of the notebook, one link back home.",
    tags: ["#reading"],
    hit: false,
  },
  {
    title: "Talk — one text",
    body: "Write the document. Present the document. Notes stay yours.",
    tags: ["#talk", "#slides"],
    hit: false,
  },
];

const LEARNS = [
  {
    title: "Lecture",
    body: "Definitions, questions, tasks — outlined by headings.",
    mini: "## Estimation\n- [ ] Practise the proof",
  },
  {
    title: "Essay",
    body: "Thesis, evidence, footnotes — from plan to readable draft.",
    mini: "> A quote\nFootnote [^1]",
  },
  {
    title: "Talk",
    body: "Write the script, slides appear, notes stay yours.",
    mini: "## Slide\n--- next",
  },
  {
    title: "Research",
    body: "Abstract, tables, formulas, captioned figures.",
    mini: "$E = mc^2$\n| Value | … |",
  },
  {
    title: "Meeting",
    body: "Agenda, decisions, actions as a shareable checklist.",
    mini: "- [ ] Who · by when",
  },
  {
    title: "Poem",
    body: "Line breaks and stanzas, set with care.",
    mini: "Line by line,\nstanza by stanza.",
  },
  {
    title: "Portfolio",
    body: "Link projects, caption images, export as HTML.",
    mini: "[[Project]]\n![Image](…)",
  },
  {
    title: "Exam prep",
    body: "Question and answer, formula sheet, printable page.",
    mini: "## Question\nAnswer below",
  },
];

const EXPORTS = [
  {
    fmt: "PDF",
    body: "Set like a sheet, with speaker notes if you want them.",
    caveat: "Print & hand-in",
    dark: false,
  },
  {
    fmt: "HTML",
    body: "One file, readable anywhere, images embedded.",
    caveat: "Web & archive",
    dark: false,
  },
  {
    fmt: ".md",
    body: "Your text stays your text. For good.",
    caveat: "Open format",
    dark: false,
  },
  {
    fmt: "PPTX",
    body: "Slides for the people who need slides.",
    caveat: "Notes travel along",
    dark: false,
  },
  {
    fmt: "Link",
    body: "Article or slideshow — one link, two readings.",
    caveat: "Images stay local, said honestly",
    dark: true,
  },
  {
    fmt: "Bundle",
    body: "Notes, images and settings as one backup.",
    caveat: "Restorable",
    dark: false,
  },
];

const SLIDES = [
  {
    kick: "Slide 1 of 3",
    title: "Light over the fields",
    items: ["Shadows as engraving", "The geometry of paths"],
    sub: "“The morning begins quietly …”",
    time: "04:12",
  },
  {
    kick: "Slide 2 of 3",
    title: "The line remains",
    items: ["What the light does", "It orders, without pushing"],
    sub: "“What remains is the line.”",
    time: "03:47",
  },
  {
    kick: "Slide 3 of 3",
    title: "Silence as form",
    items: ["Show less", "Say more"],
    sub: "“And then: add nothing more.”",
    time: "03:05",
  },
];

const CHIPS = [
  {
    scene: 0.92,
    left: "38.5%",
    top: "19%",
    body: (
      <>
        A heading is one <b>#</b>
      </>
    ),
  },
  {
    scene: 1.18,
    left: "37.5%",
    top: "74%",
    body: (
      <>
        A slide is <b>---</b>
      </>
    ),
  },
  {
    scene: 4,
    left: "40%",
    top: "16%",
    body: (
      <>
        Paragraphs become <b>notes</b>
      </>
    ),
  },
  {
    scene: 3,
    left: "38%",
    top: "30%",
    body: (
      <>
        Links are <b>[[words]]</b>
      </>
    ),
  },
];

function markWelcomed() {
  try {
    localStorage.setItem("zet.tel:welcomed", "1");
  } catch {
    /* private mode: the editor still opens, it may just greet again */
  }
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const seg = (v: number, a: number, b: number) => clamp((v - a) / (b - a), 0, 1);
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const bell = (s: number, c: number, w: number) => clamp(1 - Math.abs(s - c) / w, 0, 1);
const smoothBell = (s: number, c: number, w: number) => {
  const t = bell(s, c, w);
  return t * t * (3 - 2 * t);
};

/** World keyframes per scene: [y, rotateX, rotateY, rotateZ, scale] */
const KEYS: [number, number, number, number, number][] = [
  [90, 14, -11, -1.6, 0.92],
  [0, 4, -5, -0.4, 1.0],
  [0, 7, 8, 0.7, 0.94],
  [0, 5, -10, -0.8, 0.92],
  [0, 0, 0, 0, 1.03],
  [0, 8, 9, 0.8, 0.93],
  [0, 9, -7, -1, 0.91],
  [0, 7, 8, 0.6, 0.93],
  [-34, 3, -3, 0, 0.94],
  [44, 12, -9, -1.4, 0.94],
];

function keyAt(s: number) {
  const i = clamp(Math.floor(s), 0, 8);
  const t = ease(clamp(s - i, 0, 1));
  return KEYS[i].map((a, k) => lerp(a, KEYS[i + 1][k], t));
}

/** Hold moments: each scene rests, then moves, then rests again. */
function holdShape(s: number) {
  if (s >= 9) return 9;
  const i = clamp(Math.floor(s), 0, 8);
  const f = clamp(s - i, 0, 1);
  let m = clamp((f - 0.22) / 0.56, 0, 1);
  m = m * m * (3 - 2 * m);
  return i + m;
}

const CSS = `
.pf-root{
  --pf-paper:#f6efe1; --pf-paper2:#efe4cf; --pf-sheet:#fffaf0; --pf-ink:#1c1914;
  --pf-body:#574d3d; --pf-muted:#766b59; --pf-faint:#a99a7f; --pf-gold:#a87f24;
  --pf-gold2:#c9a24a; --pf-line:#ddd0b6; --pf-dark:#171410; --pf-cream:#f3ead8;
  --pf-glass:rgba(255,250,240,.78); --pf-glass-line:rgba(168,127,36,.45);
  --pf-serif:Georgia,"Times New Roman",serif;
  --pf-sans:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;
  --pf-mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;
  background:var(--pf-paper); color:var(--pf-ink); font-family:var(--pf-sans);
}
.dark .pf-root{
  --pf-paper:#171410; --pf-paper2:#100d0a; --pf-ink:#f3ead8; --pf-body:#cbbd9d;
  --pf-muted:#9d8f71; --pf-faint:#6d6046; --pf-line:#453a2a;
  --pf-glass:rgba(23,20,16,.78); --pf-glass-line:rgba(201,162,74,.5);
}
.pf-root button{font:inherit;cursor:pointer}
.pf-root button:focus-visible,.pf-root a:focus-visible{outline:2px solid var(--pf-gold);outline-offset:3px;border-radius:6px}
.pf-track{position:relative;height:1150svh}
.pf-pin{position:sticky;top:0;height:100svh;height:100dvh;overflow:hidden;isolation:isolate}
.pf-bg{position:absolute;inset:0}
.pf-bg-paper{background:radial-gradient(120% 90% at 78% 18%,var(--pf-sheet) 0%,var(--pf-paper) 46%,var(--pf-paper2) 100%)}
.dark .pf-bg-paper{background:radial-gradient(120% 90% at 78% 18%,#2b241b 0%,var(--pf-paper) 52%,var(--pf-paper2) 100%)}
.pf-bg-beige{background:radial-gradient(110% 90% at 24% 80%,#f4ead4 0%,#eadfc6 55%,#e2d2b2 100%);opacity:0}
.dark .pf-bg-beige{background:radial-gradient(110% 90% at 24% 80%,#2e2719 0%,#241e14 55%,#1a150e 100%)}
.pf-bg-dark{background:radial-gradient(100% 90% at 70% 30%,#2b241b 0%,#171410 58%,#100d0a 100%);opacity:0}
.pf-grain{position:absolute;inset:0;opacity:.35;pointer-events:none;
  background-image:radial-gradient(rgba(90,72,38,.055) 1px,transparent 1px);background-size:5px 5px}
.pf-hairline{position:absolute;left:6vw;right:6vw;top:96px;height:1px;opacity:.55;pointer-events:none;
  background:linear-gradient(90deg,transparent,var(--pf-gold2),transparent)}
.pf-nav{position:absolute;top:22px;left:50%;transform:translateX(-50%);z-index:60;
  display:flex;align-items:center;gap:26px;padding:10px 12px 10px 22px;border-radius:999px;
  background:var(--pf-glass);border:1px solid var(--pf-glass-line);
  backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
  box-shadow:0 18px 44px rgba(74,58,28,.10);white-space:nowrap}
.pf-nav .pf-mark{font-family:var(--pf-serif);font-size:21px;font-weight:700;letter-spacing:-.01em}
.pf-nav .pf-mark i{color:var(--pf-gold);font-style:italic}
.pf-nav button.pf-link{background:none;border:0;color:var(--pf-ink);font-size:14px;padding:0}
.pf-nav button.pf-link:hover{color:var(--pf-gold)}
.pf-nav .pf-cta{background:#1c1914;color:#f3ead8;border:0;border-radius:999px;padding:9px 18px;font-size:14px;text-decoration:none}
.pf-nav .pf-cta:hover{background:#000}
.dark .pf-nav .pf-cta{background:#f3ead8;color:#1c1914}
.pf-nav .pf-theme{background:none;border:0;color:var(--pf-muted);font-size:15px;padding:4px 6px;line-height:1}
.pf-nav .pf-theme:hover{color:var(--pf-gold)}
.pf-captions{position:absolute;z-index:40;left:5vw;top:50%;transform:translateY(-52%);width:min(400px,33vw);pointer-events:none}
.pf-caption{position:absolute;left:0;top:50%;transform:translateY(-50%);opacity:0;width:100%}
.pf-caption[data-cap="0"]{opacity:1}
.pf-caption .pf-no{font-family:var(--pf-serif);font-style:italic;color:var(--pf-gold);font-size:22px}
.pf-caption .pf-kick{font-family:var(--pf-mono);font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--pf-muted);margin:10px 0 14px}
.pf-caption h1,.pf-caption h2{font-family:var(--pf-serif);font-weight:600;letter-spacing:-.02em;line-height:.98;margin:0;color:var(--pf-ink)}
.pf-caption h1{font-size:clamp(52px,6.2vw,96px)}
.pf-caption h2{font-size:clamp(40px,4.6vw,72px)}
.pf-caption h1 em,.pf-caption h2 em{color:var(--pf-gold)}
.pf-caption p{font-size:18px;line-height:1.55;color:var(--pf-body);margin:22px 0 0;max-width:360px}
.pf-caption .pf-reassure{font-family:var(--pf-mono);font-size:12px;letter-spacing:.04em;color:var(--pf-muted);margin-top:26px}
.pf-caption .pf-ctas{margin-top:30px;display:flex;gap:12px;pointer-events:auto;flex-wrap:wrap}
.pf-btn{display:inline-block;border-radius:999px;padding:14px 26px;font-size:15px;text-decoration:none;border:1px solid var(--pf-ink);color:var(--pf-ink)}
.pf-btn.pf-solid{background:#1c1914;color:#f3ead8;border-color:#1c1914}
.dark .pf-btn.pf-solid{background:#f3ead8;color:#1c1914;border-color:#f3ead8}
.pf-btn:hover{border-color:var(--pf-gold);color:var(--pf-gold)}
.pf-on-dark .pf-caption p{color:#cbbd9d}
.pf-on-dark .pf-caption h1,.pf-on-dark .pf-caption h2{color:#f3ead8}
.pf-on-dark .pf-caption .pf-kick,.pf-on-dark .pf-caption .pf-reassure{color:#9d8f71}
.pf-stage{position:absolute;inset:0;z-index:20;perspective:1600px;perspective-origin:64% 46%}
.pf-world{position:absolute;left:69%;top:54%;width:min(720px,54vw);height:min(520px,68vh);
  transform:translate(-50%,-50%);transform-style:preserve-3d;will-change:transform}
.pf-plane{position:absolute;inset:0;border-radius:18px;transform-style:preserve-3d;will-change:transform,opacity;backface-visibility:hidden}
.pf-sheet{background:linear-gradient(160deg,#fffdf7,#fffaf0 55%,#f7efdc);color:#1c1914;
  border:1px solid #e3d5b8;box-shadow:0 60px 120px rgba(74,58,28,.22),0 14px 34px rgba(74,58,28,.14)}
.pf-topbar{position:absolute;top:0;left:0;right:0;height:54px;display:flex;align-items:center;gap:14px;
  padding:0 18px;border-bottom:1px solid #eadfc8;font-size:13px;z-index:5}
.pf-topbar .pf-lib{width:30px;height:30px;border:1px solid #ddd0b6;border-radius:9px;display:grid;place-items:center;color:#766b59;background:#fffdf7}
.pf-topbar .pf-title{font-weight:600}
.pf-topbar .pf-saved{color:#a99a7f;font-size:12px}
.pf-seg{margin-left:auto;display:flex;background:#f1e7d2;border:1px solid #e0d0ac;border-radius:999px;padding:3px}
.pf-seg span{padding:5px 13px;border-radius:999px;color:#766b59;font-size:12.5px}
.pf-seg span.pf-on{background:#1c1914;color:#f3ead8}
.pf-topbar .pf-act{border:1px solid #ddd0b6;background:#fffdf7;border-radius:999px;padding:6px 14px;font-size:12.5px}
.pf-topbar .pf-act.pf-primary{background:#1c1914;color:#f3ead8;border-color:#1c1914}
.pf-topbar .pf-act.pf-gold{color:#a87f24;border-color:rgba(168,127,36,.55)}
.pf-editor-body{position:absolute;inset:54px 0 0 0;display:grid;grid-template-columns:1.08fr .92fr}
.pf-src{padding:34px 36px;font-family:var(--pf-mono);font-size:15.5px;line-height:1.95;color:#3c352a;overflow:hidden}
.pf-src .pf-ln{white-space:nowrap;overflow:hidden}
.pf-src .pf-mk{color:#a87f24;font-weight:700}
.pf-src .pf-hd{font-family:var(--pf-serif);font-size:25px;font-weight:700;color:#1c1914;line-height:1.25}
.pf-src .pf-dim{color:#b7a888}
.pf-src .pf-link{color:#a87f24;border-bottom:1px dotted #c9a24a}
.pf-caret{display:inline-block;width:2px;height:1.05em;background:#a87f24;vertical-align:-.16em;margin-left:2px;animation:pf-blink 1.05s steps(1) infinite}
@keyframes pf-blink{50%{opacity:0}}
.pf-out{border-left:1px solid #eadfc8;background:linear-gradient(170deg,#211c15,#171410);color:#f3ead8;
  padding:30px;overflow:hidden;position:relative}
.pf-out .pf-lab{font-family:var(--pf-mono);font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:#9d8f71;margin-bottom:18px}
.pf-thumb{background:linear-gradient(155deg,#fffaf0,#f3ead8);color:#1c1914;border-radius:12px;
  padding:20px 22px;margin-bottom:14px;box-shadow:0 24px 48px rgba(0,0,0,.35)}
.pf-thumb h3{font-family:var(--pf-serif);font-size:24px;margin:0 0 8px;line-height:1.12}
.pf-thumb p,.pf-thumb li{font-size:13.5px;line-height:1.5;color:#574d3d}
.pf-thumb ul{margin:6px 0 0;padding-left:18px}
.pf-thumb .pf-note{margin-top:12px;font-size:12px;color:#a87f24;font-family:var(--pf-mono)}
.pf-thumb.pf-small{padding:14px 18px}.pf-thumb.pf-small h3{font-size:17px}
.pf-plane-label{position:absolute;top:-36px;left:18px;z-index:8;display:inline-flex;align-items:center;gap:8px;
  font-family:var(--pf-mono);font-size:10.5px;letter-spacing:.15em;text-transform:uppercase;color:#1c1914;
  background:rgba(255,250,240,.96);border:1px solid rgba(168,127,36,.55);border-radius:999px;padding:6px 12px;
  box-shadow:0 12px 28px rgba(74,58,28,.14);white-space:nowrap}
.pf-plane-label::before{content:"";width:7px;height:7px;border-radius:50%;background:#a87f24}
.pf-plane-label.pf-dark{background:rgba(23,20,16,.9);color:#f3ead8;border-color:rgba(201,162,74,.6)}
.pf-chip{position:absolute;z-index:35;font-family:var(--pf-mono);font-size:12px;color:#1c1914;
  background:rgba(255,250,240,.92);border:1px solid rgba(168,127,36,.5);border-radius:999px;
  padding:8px 14px;box-shadow:0 16px 36px rgba(74,58,28,.16);opacity:0;white-space:nowrap;will-change:transform,opacity}
.pf-chip b{color:#a87f24;font-weight:700}
.pf-chip::before{content:"";position:absolute;right:-40px;top:50%;width:40px;height:1px;background:#c9a24a;opacity:.8}
.pf-chip::after{content:"";position:absolute;right:-46px;top:calc(50% - 3px);width:7px;height:7px;border-radius:50%;background:#a87f24}
.pf-palette{position:absolute;z-index:30;width:272px;border-radius:16px;padding:16px 18px;color:#1c1914;
  background:rgba(255,253,247,.94);border:1px solid #e0d0ac;box-shadow:0 44px 90px rgba(74,58,28,.24);opacity:0;will-change:transform,opacity}
.pf-palette h4{margin:0 0 4px;font-family:var(--pf-serif);font-size:18px}
.pf-palette .pf-sub{font-size:12px;color:#766b59;margin-bottom:12px}
.pf-palette .pf-grp{font-family:var(--pf-mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#a87f24;margin:12px 0 6px}
.pf-palette .pf-row{display:flex;justify-content:space-between;padding:6px 8px;border-radius:8px;font-size:13.5px}
.pf-palette .pf-row span:last-child{font-family:var(--pf-mono);color:#a99a7f;font-size:12px}
.pf-mode-layer{position:absolute;left:50%;top:50%;width:292px;height:392px;margin:-196px 0 0 -146px;border-radius:18px;padding:42px 30px;opacity:0;will-change:transform,opacity}
.pf-mode-layer .pf-mlab{font-family:var(--pf-mono);font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#a87f24;margin-bottom:16px}
.pf-mode-layer h3{font-family:var(--pf-serif);font-size:29px;margin:0 0 14px;line-height:1.1}
.pf-mode-layer p{font-size:15px;line-height:1.65;color:#574d3d}
.pf-lit{background:rgba(201,162,74,.20);box-shadow:inset 0 -2px 0 rgba(168,127,36,.65);
  border-radius:3px;padding:0 .12em;color:#1c1914;
  -webkit-box-decoration-break:clone;box-decoration-break:clone}
.pf-short{display:none}
.pf-faded{opacity:.28}
.pf-orbit-card .pf-plane-label,.pf-learn-card .pf-plane-label,.pf-export-plane .pf-plane-label,.pf-form-layer .pf-plane-label,.pf-mode-layer .pf-plane-label,.pf-palette .pf-plane-label{top:10px;left:14px}
.pf-orbit-card{position:absolute;width:214px;border-radius:14px;padding:18px 20px;opacity:0;will-change:transform,opacity;z-index:24}
.pf-orbit-card h4{font-family:var(--pf-serif);font-size:19px;margin:0 0 6px;line-height:1.2}
.pf-orbit-card p{font-size:12.5px;line-height:1.5;color:#766b59;margin:0}
.pf-orbit-card .pf-tags{margin-top:10px;display:flex;gap:6px;flex-wrap:wrap}
.pf-orbit-card .pf-tags span{font-family:var(--pf-mono);font-size:10.5px;color:#a87f24;border:1px solid rgba(168,127,36,.45);border-radius:999px;padding:2px 8px}
.pf-orbit-card.pf-hit{outline:2px solid #c9a24a;outline-offset:3px}
.pf-linkline{position:absolute;height:1px;background:linear-gradient(90deg,transparent,#c9a24a,transparent);opacity:0;transform-origin:left center;z-index:22}
.pf-present{position:absolute;inset:-2% -4%;border-radius:22px;opacity:0;will-change:transform,opacity;
  background:radial-gradient(90% 90% at 50% 30%,#2b241b,#171410 70%);color:#f3ead8;
  box-shadow:0 80px 160px rgba(0,0,0,.45);overflow:hidden}
.pf-present .pf-slide{position:absolute;left:7%;right:27%;top:13%;bottom:27%;background:linear-gradient(155deg,#fffaf0,#f3ead8);
  color:#1c1914;border-radius:16px;padding:44px 48px;box-shadow:0 50px 100px rgba(0,0,0,.5)}
.pf-present .pf-slide .pf-kick{font-family:var(--pf-mono);font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#a87f24}
.pf-present .pf-slide h3{font-family:var(--pf-serif);font-size:clamp(30px,3.4vw,50px);line-height:1.04;margin:14px 0 16px}
.pf-present .pf-slide li{font-size:17px;line-height:1.65;color:#574d3d}
.pf-present .pf-rail{position:absolute;right:4.5%;top:14%;width:15%;display:grid;gap:12px}
.pf-present .pf-rail div{aspect-ratio:16/10;border-radius:9px;background:#f3ead8;opacity:.35;padding:10px;font-family:var(--pf-serif);font-size:12px;color:#1c1914}
.pf-present .pf-rail div.pf-on{opacity:1;outline:2px solid #c9a24a}
.pf-present .pf-subtitle{position:absolute;left:40%;bottom:8%;transform:translateX(-50%);background:rgba(0,0,0,.72);
  color:#fff;border-radius:999px;padding:11px 24px;font-size:16px;white-space:nowrap;border:1px solid rgba(255,255,255,.14)}
.pf-present .pf-timer{position:absolute;left:5%;bottom:8.5%;font-family:var(--pf-mono);font-size:14px;color:#cbbd9d}
.pf-present .pf-laser{position:absolute;width:13px;height:13px;border-radius:50%;background:#e5484d;
  box-shadow:0 0 0 6px rgba(229,72,77,.25),0 0 26px rgba(229,72,77,.9);z-index:6}
.pf-present svg.pf-ink{position:absolute;inset:0;width:100%;height:100%;z-index:5;pointer-events:none}
.pf-present svg.pf-ink path{fill:none;stroke:#c9a24a;stroke-width:3.5;stroke-linecap:round}
.pf-form-layer{position:absolute;width:304px;min-height:196px;border-radius:16px;padding:50px 24px 22px;opacity:0;will-change:transform,opacity;z-index:26}
.pf-form-layer .pf-flab{font-family:var(--pf-mono);font-size:10.5px;letter-spacing:.15em;text-transform:uppercase;color:#a87f24;margin-bottom:12px}
.pf-form-layer .pf-math{font-family:var(--pf-serif);font-size:27px;text-align:center;padding:8px 0}
.pf-form-layer code{font-family:var(--pf-mono);font-size:13px;line-height:1.8;display:block;white-space:pre;color:#3c352a}
.pf-form-layer code .pf-k{color:#a87f24;font-weight:700}
.pf-bars{display:flex;align-items:flex-end;gap:12px;height:92px;padding-top:8px}
.pf-bars i{flex:1;background:linear-gradient(180deg,#c9a24a,#8a6a1e);border-radius:6px 6px 2px 2px;display:block}
.pf-form-layer table{width:100%;border-collapse:collapse;font-size:13px}
.pf-form-layer td{border-top:1px solid #ddd0b6;padding:6px 2px;color:#574d3d}
.pf-form-layer td:last-child{text-align:right;font-family:var(--pf-mono);color:#1c1914}
.pf-learn-card{position:absolute;width:154px;height:272px;border-radius:16px;padding:44px 16px 16px;opacity:0;will-change:transform,opacity;z-index:25;display:flex;flex-direction:column}
.pf-learn-card .pf-no{font-family:var(--pf-serif);font-style:italic;color:#a87f24;font-size:17px}
.pf-learn-card h4{font-family:var(--pf-serif);font-size:20px;line-height:1.12;margin:10px 0 8px}
.pf-learn-card p{font-size:12.5px;line-height:1.55;color:#766b59;margin:0}
.pf-learn-card .pf-mini{margin-top:auto;font-family:var(--pf-mono);font-size:11px;line-height:1.75;color:#574d3d;
  border-top:1px solid #ddd0b6;padding-top:10px;white-space:pre-line}
.pf-export-plane{position:absolute;width:162px;height:248px;border-radius:14px;padding:50px 20px 20px;opacity:0;will-change:transform,opacity;z-index:25;display:flex;flex-direction:column}
.pf-export-plane .pf-fmt{font-family:var(--pf-serif);font-size:31px;font-weight:700}
.pf-export-plane .pf-fmt i{color:#a87f24;font-style:italic}
.pf-export-plane p{font-size:12.5px;line-height:1.55;color:#766b59}
.pf-export-plane .pf-caveat{margin-top:auto;font-family:var(--pf-mono);font-size:10.5px;line-height:1.6;color:#a99a7f;border-top:1px solid #ddd0b6;padding-top:9px}
.pf-export-plane.pf-dark-plane{background:linear-gradient(160deg,#2b241b,#171410);color:#f3ead8;border:1px solid #453a2a}
.pf-export-plane.pf-dark-plane p{color:#cbbd9d}
.pf-export-plane.pf-dark-plane .pf-caveat{color:#9d8f71;border-color:#453a2a}
.pf-counters{position:absolute;left:50%;bottom:-118px;transform:translateX(-50%);display:flex;gap:72px;opacity:0;z-index:30;text-align:center;will-change:opacity,transform}
.pf-counters div b{font-family:var(--pf-serif);font-size:58px;color:var(--pf-gold);display:block;line-height:1}
.pf-counters div span{font-family:var(--pf-mono);font-size:11px;letter-spacing:.13em;text-transform:uppercase;color:var(--pf-muted)}
.pf-lockglow{position:absolute;left:50%;top:-72px;transform:translate(-50%,-50%);width:120px;height:120px;border-radius:50%;
  border:1px solid rgba(168,127,36,.6);display:grid;place-items:center;font-size:38px;color:var(--pf-gold);
  background:radial-gradient(circle,rgba(201,162,74,.20),transparent 68%);opacity:0;z-index:28}
.pf-scrubber{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:65;display:flex;align-items:center;gap:10px;
  background:var(--pf-glass);border:1px solid var(--pf-glass-line);border-radius:999px;padding:8px 12px;
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 18px 44px rgba(74,58,28,.12)}
.pf-scrubber button{width:34px;height:34px;border-radius:50%;border:1px solid var(--pf-glass-line);background:var(--pf-sheet);color:#1c1914;font-size:17px;line-height:1}
.pf-scrubber button:hover{color:var(--pf-gold);border-color:var(--pf-gold)}
.pf-scrubber input[type=range]{width:min(300px,34vw);accent-color:var(--pf-gold);cursor:pointer}
.pf-scrubber .pf-scene-label{font-family:var(--pf-mono);font-size:11px;letter-spacing:.08em;color:var(--pf-muted);min-width:74px;text-align:center}
.pf-on-dark .pf-scrubber{background:rgba(23,20,16,.72);border-color:rgba(201,162,74,.5)}
.pf-on-dark .pf-scrubber .pf-scene-label{color:#cbbd9d}
.pf-index{position:absolute;left:28px;bottom:26px;z-index:60;display:flex;align-items:center;gap:6px}
.pf-index button{width:26px;height:26px;border-radius:50%;border:1px solid transparent;background:transparent;
  font-family:var(--pf-mono);font-size:10px;color:var(--pf-faint);padding:0;transition:all .3s}
.pf-index button.pf-on{color:var(--pf-ink);border-color:var(--pf-gold);background:var(--pf-glass)}
.pf-index .pf-bar{width:110px;height:1px;background:rgba(168,127,36,.3);margin-left:10px;position:relative}
.pf-index .pf-bar b{position:absolute;left:0;top:0;height:1px;background:var(--pf-gold);width:0%}
.pf-scroll-hint{position:absolute;left:50%;bottom:86px;transform:translateX(-50%);z-index:55;
  font-family:var(--pf-mono);font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:var(--pf-muted);
  display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none}
.pf-scroll-hint i{width:1px;height:38px;background:linear-gradient(var(--pf-gold),transparent);display:block;animation:pf-drip 2.2s ease-in-out infinite}
@keyframes pf-drip{0%{transform:scaleY(.3);transform-origin:top}55%{transform:scaleY(1)}100%{transform:scaleY(.3);transform-origin:top}}
.pf-footer{position:relative;z-index:5;background:var(--pf-paper);border-top:1px solid var(--pf-line);
  padding:54px 6vw 64px;display:flex;justify-content:space-between;gap:30px;flex-wrap:wrap;color:var(--pf-muted);font-size:14px}
.pf-footer .pf-mark{font-family:var(--pf-serif);font-size:26px;color:var(--pf-ink);font-weight:700}
.pf-footer a{color:var(--pf-ink);text-decoration:none;margin-right:20px}
.pf-footer a:hover{color:var(--pf-gold)}
.pf-footer .pf-build{font-family:var(--pf-mono);font-size:11px;color:var(--pf-faint)}
@media (max-width:900px){
  .pf-nav{gap:16px;padding-left:16px;top:14px;max-width:94vw;overflow:hidden}
  .pf-nav button.pf-link:not(.pf-keep){display:none}
  .pf-captions{left:6vw;right:6vw;width:auto;top:11%;transform:none;z-index:45}
  .pf-caption{top:0;transform:none}
  .pf-caption h1{font-size:47px}.pf-caption h2{font-size:38px}
  .pf-caption p{font-size:15.5px;max-width:520px;margin-top:12px}
  .pf-world{left:50%;top:68%;width:96vw;height:44dvh}
  .pf-stage{perspective-origin:50% 60%}
  .pf-src{padding:22px 20px;font-size:13px}.pf-out{padding:20px}
  .pf-seg span{padding:5px 8px}.pf-topbar .pf-act{display:none}.pf-topbar .pf-act.pf-primary{display:block}
  .pf-index{left:50%;transform:translateX(-50%);bottom:76px;gap:2px}.pf-index .pf-bar{display:none}
  .pf-index button{width:22px;height:22px;font-size:9px}
  .pf-scrubber{bottom:14px;padding:7px 9px;max-width:96vw}
  .pf-scrubber input[type=range]{width:38vw}
  .pf-scrubber .pf-scene-label{display:none}
  .pf-chip[data-chip="2"],.pf-chip[data-chip="3"]{display:none}
  .pf-scroll-hint{bottom:112px}
  .pf-counters{gap:28px;bottom:-76px}.pf-counters div b{font-size:40px}
  .pf-present .pf-slide{left:5%;right:5%;padding:28px}.pf-present .pf-rail{display:none}
  .pf-present .pf-subtitle{font-size:13.5px;max-width:92vw;white-space:normal;text-align:center}
}

@media (max-width:640px){
  .pf-nav{top:10px;gap:12px;padding:8px 8px 8px 16px;max-width:96vw}
  .pf-nav .pf-mark{font-size:19px}
  .pf-nav button.pf-link{font-size:13px}
  .pf-nav .pf-cta{padding:8px 14px;font-size:13px}
  .pf-hairline{display:none}
  .pf-captions{left:20px;right:20px;top:60px}
  .pf-caption .pf-no{display:inline-block;font-size:16px;margin-right:10px}
  .pf-caption .pf-kick{display:inline-block;margin:0 0 8px;font-size:10px}
  .pf-caption h1,.pf-caption h2{font-size:31px;line-height:1}
  .pf-caption p{font-size:13px;line-height:1.45;margin-top:10px;max-width:360px}
  .pf-caption .pf-reassure{font-size:10.5px;margin-top:7px}
  .pf-caption .pf-ctas{margin-top:11px;gap:8px}
  .pf-btn{padding:9px 17px;font-size:14px}
  .pf-world{left:50%;top:calc(248px + (100dvh - 360px)/2);width:calc(100vw - 24px);
    height:calc(100dvh - 360px);min-height:312px;max-height:440px}
  .pf-plane-label{display:none!important}
  .pf-chip{display:none}
  .pf-topbar{height:48px;padding:0 12px;gap:10px}
  .pf-topbar .pf-saved,.pf-seg,.pf-topbar .pf-act{display:none}
  .pf-topbar .pf-act.pf-primary{display:block;margin-left:auto}
  .pf-editor-body{inset:48px 0 0;grid-template-columns:1fr;grid-template-rows:minmax(0,1.15fr) minmax(0,.85fr)}
  .pf-src{padding:16px 18px 8px;font-size:12.5px;line-height:1.7}
  .pf-src .pf-hd{font-size:20px}
  .pf-src .pf-ln:nth-child(5),.pf-src .pf-ln:nth-child(6){display:none}
  .pf-out{border-left:0;border-top:1px solid #eadfc8;padding:14px;display:grid;
    grid-template-columns:1fr 1fr;gap:10px;align-content:start}
  .pf-out .pf-lab{display:none}
  .pf-thumb{margin:0;padding:12px 14px;border-radius:10px}
  .pf-thumb h3{font-size:16px;margin-bottom:5px}
  .pf-thumb p,.pf-thumb li{font-size:11.5px;line-height:1.4}
  .pf-thumb ul{padding-left:15px;margin-top:4px}
  .pf-thumb .pf-note{font-size:10px;margin-top:7px}
  .pf-thumb.pf-small{padding:12px 14px}.pf-thumb.pf-small h3{font-size:15px}
  .pf-long{display:none}
  .pf-short{display:inline}
  .pf-caption{padding-left:3px}
  .pf-mode-layer{width:calc(50% - 11px);margin:0;padding:14px}
  .pf-mode-layer[data-mode="0"],.pf-mode-layer[data-mode="1"]{height:calc((100% - 60px)*.55)}
  .pf-mode-layer[data-mode="2"],.pf-mode-layer[data-mode="3"]{height:calc((100% - 60px)*.45 - 10px)}
  .pf-mode-layer .pf-mlab{font-size:10px;margin-bottom:6px}
  .pf-mode-layer h3{font-size:17px;margin-bottom:6px}
  .pf-mode-layer p{font-size:11px;line-height:1.42;margin:0}
  .pf-palette{width:calc(100% - 24px);height:48px;padding:8px 16px;display:flex;align-items:center;gap:12px}
  .pf-palette h4{font-size:17px;margin:0;white-space:nowrap}
  .pf-palette .pf-sub{margin:0;font-size:11.5px;line-height:1.35}
  .pf-palette .pf-grp,.pf-palette .pf-row{display:none}
  .pf-orbit-card{width:calc(50% - 11px);height:calc(50% - 5px);padding:16px}
  .pf-orbit-card h4{font-size:18px;margin-bottom:6px}
  .pf-orbit-card p{font-size:12px;line-height:1.45}
  .pf-orbit-card .pf-tags{margin-top:8px}
  .pf-present{inset:0;border-radius:18px}
  .pf-present .pf-slide{left:14px;right:14px;top:42px;bottom:112px;padding:22px}
  .pf-present .pf-slide h3{font-size:30px;margin:10px 0 12px}
  .pf-present .pf-slide li{font-size:15px;line-height:1.55}
  .pf-present .pf-subtitle{left:50%;bottom:52px;width:calc(100% - 28px);max-width:340px;
    padding:9px 16px;font-size:13.5px;line-height:1.35}
  .pf-present .pf-timer{left:16px;bottom:16px;font-size:13px}
  .pf-form-layer{width:calc(100% - 24px);height:calc((100% - 20px)/3);min-height:0;padding:16px 20px}
  .pf-form-layer .pf-flab{margin-bottom:6px}
  .pf-form-layer .pf-math{font-size:23px;padding:2px 0}
  .pf-form-layer code{font-size:12px;line-height:1.65}
  .pf-bars{height:42px;padding-top:2px;gap:9px}
  .pf-form-layer table{font-size:11.5px}.pf-form-layer td{padding:3px 2px}
  .pf-learn-card{width:calc(50% - 11px);height:calc((100% - 18px)/4);padding:12px 14px}
  .pf-learn-card .pf-no{position:absolute;top:10px;right:12px;font-size:14px}
  .pf-learn-card h4{font-size:17px;margin:0 30px 5px 0}
  .pf-learn-card p{font-size:11px;line-height:1.4}
  .pf-learn-card .pf-mini{display:none}
  .pf-export-plane{width:calc(50% - 11px);height:calc((100% - 20px)/3);padding:14px 16px}
  .pf-export-plane .pf-fmt{font-size:25px;line-height:1}
  .pf-export-plane p{font-size:11.5px;line-height:1.4;margin:7px 0 0}
  .pf-export-plane .pf-caveat{font-size:9.5px;line-height:1.4;padding-top:6px}
  .pf-counters{bottom:2px;gap:26px;width:calc(100% - 24px);padding:10px 8px;border-radius:16px;
    background:var(--pf-glass);border:1px solid var(--pf-glass-line);
    backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
  .pf-counters div b{font-size:34px}
  .pf-counters div span{font-size:9px}
  .pf-lockglow{left:auto;right:12px;top:12px;width:54px;height:54px;font-size:24px;transform:none!important}
  .pf-index{bottom:76px}
  .pf-scrubber{bottom:12px}
  .pf-scroll-hint{left:auto;right:12px;bottom:82px;transform:none;font-size:9px;letter-spacing:.12em}
  .pf-scroll-hint i{display:none}
}
@media (max-width:640px) and (max-height:700px){
  .pf-captions{top:56px}
  .pf-caption h1,.pf-caption h2{font-size:27px}
  .pf-caption p{font-size:12px;line-height:1.4;margin-top:7px}
  .pf-caption .pf-reassure{display:none}
  .pf-caption .pf-ctas{margin-top:9px}.pf-btn{padding:8px 15px;font-size:13px}
  .pf-world{top:calc(208px + (100dvh - 320px)/2);height:calc(100dvh - 320px);min-height:300px}
  .pf-src{padding-top:12px;font-size:12px;line-height:1.6}
  .pf-src .pf-ln:nth-child(2){display:none}
  .pf-out{padding:10px}.pf-thumb{padding:10px 12px}.pf-thumb .pf-note{display:none}
  .pf-mode-layer{padding:11px}.pf-mode-layer h3{font-size:15.5px}
  .pf-mode-layer .pf-mlab{margin-bottom:5px}
  .pf-mode-layer p{font-size:10.5px;line-height:1.38}
  .pf-orbit-card{padding:13px}.pf-orbit-card h4{font-size:16px}.pf-orbit-card p{font-size:11px}
  .pf-present .pf-slide{top:36px;bottom:104px;padding:18px}
  .pf-present .pf-slide h3{font-size:26px}.pf-present .pf-slide li{font-size:14px}
  .pf-form-layer{padding:12px 18px}.pf-bars{height:34px}.pf-form-layer table{display:none}
  .pf-learn-card{padding:10px 12px}.pf-learn-card h4{font-size:16px}
  .pf-export-plane{padding:11px 14px}.pf-export-plane .pf-fmt{font-size:22px}
  .pf-export-plane p{font-size:10.5px}
  .pf-counters div b{font-size:29px}
}
@media (prefers-reduced-motion:reduce){
  .pf-caret,.pf-scroll-hint i{animation:none}
}
`;

export function ProductPage() {
  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [dark, setDark] = useState(false);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("zet.tel:theme");
      if (!saved || saved === "auto") {
        document.documentElement.classList.toggle(
          "dark",
          window.matchMedia("(prefers-color-scheme: dark)").matches,
        );
      }
    } catch {
      /* private mode: keep whatever init applied */
    }
    document.documentElement.dataset.zetBuild = BUILD;
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("zet.tel:theme", next ? "dark" : "light");
    } catch {
      /* the toggle still applies for this visit */
    }
  };

  const gotoScene = (n: number) => {
    const track = trackRef.current;
    if (!track) return;
    const travel = Math.max(1, track.offsetHeight - window.innerHeight);
    const top = track.getBoundingClientRect().top + window.scrollY;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({
      top: top + (clamp(n, 0, 9) / 9) * travel,
      behavior: reduced ? "auto" : "smooth",
    });
  };

  // The copy promises a library; ⌘K travels to that scene, as before.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        gotoScene(3);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const track = trackRef.current;
    if (!root || !track) return;
    const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);
    const qa = <T extends HTMLElement>(sel: string) => [...root.querySelectorAll<T>(sel)];
    const pin = q("[data-pf-pin]");
    const world = q("[data-pf-world]");
    const sheet = q("[data-pf-sheet]");
    const sheetLabel = q("[data-pf-sheet-label]");
    const captions = qa("[data-cap]");
    const chips = qa("[data-chip]");
    const palette = q("[data-pf-palette]");
    const modes = qa("[data-mode]");
    const orbits = qa("[data-orbit]");
    const links = qa("[data-link]");
    const present = q("[data-pf-present]");
    const forms = qa("[data-form]");
    const learns = qa("[data-learn]");
    const exports_ = qa("[data-export]");
    const lines = qa("[data-type]");
    const segSpans = qa("[data-seg]");
    const bgBeige = q("[data-pf-bg-beige]");
    const bgDark = q("[data-pf-bg-dark]");
    const counters = q("[data-pf-counters]");
    const lock = q("[data-pf-lock]");
    const hint = q("[data-pf-hint]");
    const barFill = q("[data-pf-bar]");
    const scrub = q<HTMLInputElement>("[data-pf-scrub]");
    const thumb1 = q("[data-pf-thumb1]");
    const thumb2 = q("[data-pf-thumb2]");
    const slideKick = q("[data-pf-slide-kick]");
    const slideTitle = q("[data-pf-slide-title]");
    const slideList = q("[data-pf-slide-list]");
    const subtitle = q("[data-pf-subtitle]");
    const timer = q("[data-pf-timer]");
    const laser = q("[data-pf-laser]");
    const rail = qa("[data-rail]");
    const ink = root.querySelector<SVGPathElement>("[data-pf-ink]");
    if (!pin || !world || !sheet || !present) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let inkLen = 0;
    try {
      if (ink) {
        inkLen = ink.getTotalLength();
        ink.style.strokeDasharray = String(inkLen);
        ink.style.strokeDashoffset = String(inkLen);
      }
    } catch {
      /* ink simply stays drawn */
    }

    const place = (
      el: HTMLElement,
      x: number,
      y: number,
      z: number,
      rx: number,
      ry: number,
      rz: number,
      scale: number,
      opacity: number,
    ) => {
      el.style.transform =
        `translate(-50%,-50%) translate3d(${x}px,${y}px,${z}px) ` +
        `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${scale})`;
      el.style.opacity = String(opacity);
      el.style.visibility = opacity <= 0.01 ? "hidden" : "visible";
    };

    const render = (p: number) => {
      const rawS = p * 9;
      const s = reduced ? Math.round(rawS) : holdShape(rawS);
      const w = pin.clientWidth;
      const narrow = w <= 640;
      const worldW = world.clientWidth;
      const worldH = world.clientHeight;
      const gridX = (worldW - 22) / 4 + 5;
      // Fan spreads shrink with the stage so companions stay
      // labelled and separated instead of leaving the frame.
      // Narrow portrait gets its own grid choreography below
      // instead of a shrunken desktop fan.
      const spread = w < 700 ? 0.4 : w < 1050 ? 0.68 : 1;
      const darkAmt = smoothBell(s, 4, 1.05);
      if (bgDark) bgDark.style.opacity = String(darkAmt);
      if (bgBeige)
        bgBeige.style.opacity = String(
          Math.max(smoothBell(s, 3, 1.1), smoothBell(s, 6, 1.1)) * (1 - darkAmt),
        );
      pin.classList.toggle("pf-on-dark", darkAmt > 0.45);
      if (hint) hint.style.opacity = String(clamp(1 - s * 2.2, 0, 1));
      if (barFill) barFill.style.width = `${p * 100}%`;
      if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(p * 1000));
      const act = Math.round(clamp(rawS, 0, 9));
      if (act !== activeRef.current) {
        activeRef.current = act;
        setActive(act);
      }

      captions.forEach((c, i) => {
        const o = smoothBell(s, i, 0.58);
        c.style.opacity = String(o);
        c.style.transform =
          w <= 900 ? `translateY(${(i - s) * 34}px)` : `translateY(calc(-50% + ${(i - s) * 46}px))`;
        c.style.visibility = o <= 0.01 ? "hidden" : "visible";
        c.style.pointerEvents = o > 0.6 ? "auto" : "none";
      });

      const k = keyAt(clamp(s, 0, 9));
      const stageScale = w <= 700 ? 0.8 : w <= 1050 ? 0.88 : 1;
      world.style.transform = narrow
        ? `translate(-50%,-50%) rotateX(${k[1] * 0.32}deg) ` +
          `rotateY(${k[2] * 0.32}deg) rotateZ(${k[3] * 0.45}deg) scale(0.99)`
        : `translate(-50%,-50%) translateY(${k[0]}px) rotateX(${k[1]}deg) ` +
          `rotateY(${k[2]}deg) rotateZ(${k[3]}deg) scale(${k[4] * stageScale})`;

      const privO = smoothBell(s, 8, 0.66);
      let sheetO = Math.max(
        smoothBell(s, 0, 0.72),
        smoothBell(s, 1, 0.72),
        smoothBell(s, 8, 0.72),
        smoothBell(s, 9, 0.72),
      );
      if (!narrow) {
        sheetO = Math.max(sheetO, smoothBell(s, 3, 0.66) * 0.96);
        sheetO = Math.max(sheetO, smoothBell(s, 2, 0.62) * 0.22);
        sheetO = Math.max(sheetO, smoothBell(s, 5, 0.62) * 0.16);
      }
      sheet.style.opacity = String(sheetO);
      sheet.style.visibility = sheetO <= 0.01 ? "hidden" : "visible";
      const libShrink = smoothBell(s, 3, 0.7);
      const sheetSpread = smoothBell(s, 2, 0.65);
      sheet.style.filter = narrow
        ? "none"
        : `blur(${sheetSpread * 2.2 + smoothBell(s, 5, 0.65) * 2.6}px)`;
      sheet.style.transform = narrow
        ? `translateY(${-44 * privO}px) scale(${1 - 0.22 * privO})`
        : `translateZ(${-150 * sheetSpread - 90 * libShrink}px) ` +
          `rotateY(${-5 * sheetSpread}deg) scale(${1 - 0.1 * sheetSpread - 0.34 * libShrink})`;
      if (sheetLabel)
        sheetLabel.textContent =
          s > 7.5
            ? "Your sheet · local"
            : s > 2.5 && s < 3.6
              ? "Library · centre"
              : "Editor · Markdown";

      // Simulated typing: lines arrive, slides grow beside them.
      const typeP = seg(rawS, 0.35, 1.55);
      lines.forEach((ln, i) => {
        const lp = seg(typeP, i / lines.length, (i + 1) / lines.length);
        ln.style.opacity = String(0.12 + 0.88 * lp);
        ln.style.clipPath = `inset(0 ${(1 - ease(lp)) * 100}% 0 0)`;
        ln.style.transform = `translateX(${(1 - lp) * -8}px)`;
      });
      if (thumb1)
        thumb1.style.transform = `scale(${0.94 + 0.06 * seg(s, 0.7, 1.3)}) rotateY(${-6 * (1 - seg(s, 0.7, 1.3))}deg)`;
      if (thumb2) {
        const t2 = seg(s, 1.05, 1.55);
        thumb2.style.opacity = String(t2);
        thumb2.style.transform = `translateY(${(1 - t2) * 26}px) rotateX(${(1 - t2) * 14}deg)`;
      }

      chips.forEach((ch, i) => {
        const o = smoothBell(s, CHIPS[i].scene, 0.42);
        ch.style.opacity = String(o);
        ch.style.transform = `translateY(${(1 - o) * 18}px) rotate(${(i % 2 ? 1 : -1) * (1 - o) * 3}deg)`;
        ch.style.visibility = o <= 0.01 ? "hidden" : "visible";
      });

      if (palette) {
        palette.style.left = "50%";
        palette.style.top = "50%";
        if (narrow) {
          place(palette, 0, worldH / 2 - 24, 80, 0, 0, 0, 1, smoothBell(s, 2, 0.55));
        } else {
          place(palette, 402 * spread, 196, 150, -4, -14, 1, 0.72, smoothBell(s, 2, 0.55));
        }
      }

      const modeX = [-392, -168, 56, 280];
      const modeY = [-58, 42, -38, 58];
      modes.forEach((m, i) => {
        const o = smoothBell(s, 2, 0.64);
        const enter = seg(s, 1.42 + i * 0.07, 1.78 + i * 0.07) * (1 - seg(s, 2.45, 2.85));
        if (narrow) {
          // WRITE/SPLIT carry more copy than READ/EDIT, so the top
          // row is taller; heights mirror the mobile CSS exactly.
          const topH = (worldH - 60) * 0.55;
          const botH = (worldH - 60) * 0.45 - 10;
          const gx = (i % 2 === 0 ? -gridX : gridX) * o;
          const gy = i < 2 ? -worldH / 2 + topH / 2 : -worldH / 2 + topH + 10 + botH / 2;
          m.style.left = "50%";
          m.style.top = "50%";
          m.style.transform =
            `translate(-50%,-50%) translate3d(${gx}px,${gy + (1 - enter) * 36}px,${(i === 1 ? 50 : 16) * o}px) ` +
            `rotateY(${(i % 2 === 0 ? 3 : -3) * o}deg) rotateX(${-2 * o}deg)`;
        } else {
          m.style.transform =
            `translate3d(${modeX[i] * spread * o}px,${modeY[i] * o + (1 - enter) * 70}px,${(i === 1 ? 90 : 20) * o}px) ` +
            `rotateY(${(i - 1.5) * 7 * o}deg) rotateX(${-3 * o}deg) scale(${i === 1 ? 0.98 : 0.88})`;
        }
        const mo = Math.min(o, enter) * (i === 1 ? 1 : 0.92);
        m.style.opacity = String(mo);
        m.style.visibility = mo <= 0.01 ? "hidden" : "visible";
      });
      let segIdx = s < 1.7 ? 0 : s < 2.15 ? 1 : s < 2.55 ? 2 : 3;
      if (s > 3.2) segIdx = 0;
      segSpans.forEach((sp, i) => sp.classList.toggle("pf-on", i === segIdx));

      const orbO = smoothBell(s, 3, 0.66);
      orbits.forEach((card, i) => {
        const ang = (i / orbits.length) * Math.PI * 2 + s * 0.28 - 0.6;
        card.style.left = "50%";
        card.style.top = "50%";
        if (narrow) {
          const cardH = (worldH - 10) / 2;
          place(
            card,
            (i % 2 === 0 ? -gridX : gridX) * orbO,
            (Math.floor(i / 2) === 0 ? -(cardH / 2 + 5) : cardH / 2 + 5) * orbO,
            i === 1 ? 50 : 16,
            -2,
            i % 2 === 0 ? 3 : -3,
            0,
            1,
            orbO,
          );
        } else {
          place(
            card,
            Math.cos(ang) * 428 * spread * orbO,
            Math.sin(ang) * 238 * orbO,
            Math.sin(ang) * 90,
            -5,
            Math.cos(ang) * -15,
            Math.sin(ang) * 3,
            0.88,
            orbO,
          );
        }
      });
      links.forEach((ln, i) => {
        const ang = (i / links.length) * Math.PI * 2 + s * 0.28 - 0.6;
        ln.style.left = "50%";
        ln.style.top = "50%";
        ln.style.width = `${428 * spread}px`;
        ln.style.transform = `rotate(${(ang * 180) / Math.PI}deg) scaleX(${orbO})`;
        ln.style.opacity = String(narrow ? 0 : orbO * 0.34);
      });

      const presO = smoothBell(s, 4, 0.68);
      present.style.opacity = String(presO);
      present.style.visibility = presO <= 0.01 ? "hidden" : "visible";
      present.style.transform = narrow
        ? `rotateX(${(1 - presO) * 7}deg) scale(${0.97 + 0.03 * presO})`
        : `translateZ(${120 * presO}px) rotateX(${(1 - presO) * 16}deg) scale(${0.9 + 0.1 * presO})`;
      const slideIdx = clamp(Math.floor(seg(rawS, 3.6, 4.6) * 3), 0, 2);
      const sd = SLIDES[slideIdx];
      if (slideTitle && slideTitle.textContent !== sd.title) {
        if (slideKick) slideKick.textContent = sd.kick;
        slideTitle.textContent = sd.title;
        if (slideList) slideList.innerHTML = sd.items.map((t) => `<li>${t}</li>`).join("");
        if (subtitle) subtitle.textContent = sd.sub;
        if (timer) timer.textContent = sd.time;
        rail.forEach((r, i) => r.classList.toggle("pf-on", i === slideIdx));
      }
      if (laser) {
        const laserP = seg(rawS, 3.65, 4.55);
        laser.style.left = `${18 + laserP * 44}%`;
        laser.style.top = `${58 - Math.sin(laserP * Math.PI) * 26}%`;
        laser.style.opacity = String(presO);
      }
      if (ink && inkLen) ink.style.strokeDashoffset = String(inkLen * (1 - seg(rawS, 3.95, 4.6)));

      const formO = smoothBell(s, 5, 0.66);
      const formX = [-378, 0, 378];
      const formY = [52, -92, 52];
      forms.forEach((f, i) => {
        const fan = i - 1;
        const enter = seg(s, 4.42 + i * 0.08, 4.78 + i * 0.08) * (1 - seg(s, 5.45, 5.85));
        f.style.left = "50%";
        f.style.top = "50%";
        if (narrow) {
          const spacing = (worldH - 20) / 3 + 10;
          place(
            f,
            0,
            (i - 1) * spacing + (1 - enter) * 36,
            (i === 1 ? 50 : 16) * formO,
            -2,
            fan * 3,
            0,
            1,
            Math.min(formO, enter),
          );
        } else {
          place(
            f,
            formX[i] * spread * formO,
            formY[i] * formO + (1 - enter) * 80,
            (i === 1 ? 110 : 30) * formO,
            -6,
            fan * 14,
            fan * 2,
            i === 1 ? 1 : 0.94,
            Math.min(formO, enter),
          );
        }
      });

      const learnO = smoothBell(s, 6, 0.66);
      learns.forEach((card, i) => {
        const t = i / (learns.length - 1) - 0.5;
        const enter = seg(s, 5.38 + i * 0.04, 5.72 + i * 0.04) * (1 - seg(s, 6.45, 6.85));
        card.style.left = "50%";
        card.style.top = "50%";
        if (narrow) {
          const spacing = (worldH - 18) / 4 + 6;
          place(
            card,
            (i % 2 === 0 ? -gridX : gridX) * learnO,
            (Math.floor(i / 2) - 1.5) * spacing + (1 - enter) * 30,
            24,
            -2,
            i % 2 === 0 ? 3 : -3,
            0,
            1,
            Math.min(learnO, enter),
          );
        } else {
          place(
            card,
            t * 1024 * spread * learnO,
            (Math.abs(t) * 72 - 14) * learnO + (1 - enter) * 80,
            (46 - Math.abs(t) * 56) * learnO,
            -6,
            t * 20,
            t * 4,
            1 - Math.abs(t) * 0.14,
            Math.min(learnO, enter),
          );
        }
        card.querySelectorAll<HTMLElement>("p,.pf-mini").forEach((el) => {
          el.style.opacity = narrow || Math.abs(t) < 0.24 ? "1" : "0.5";
        });
      });

      const expO = smoothBell(s, 7, 0.66);
      exports_.forEach((pl, i) => {
        const t = i / (exports_.length - 1) - 0.5;
        const fly = seg(s, 6.3 + i * 0.04, 6.64 + i * 0.04) * (1 - seg(s, 7.5, 7.9));
        pl.style.left = "50%";
        pl.style.top = "50%";
        if (narrow) {
          const spacing = (worldH - 20) / 3 + 10;
          place(
            pl,
            (i % 2 === 0 ? -gridX : gridX) * ease(fly),
            (Math.floor(i / 2) - 1) * spacing + (1 - fly) * 30,
            24,
            -2,
            i % 2 === 0 ? 3 : -3,
            0,
            1,
            Math.min(expO, fly),
          );
        } else {
          place(
            pl,
            t * 986 * spread * ease(fly),
            (-Math.cos(t * Math.PI) * 58 + 30) * ease(fly),
            (46 - Math.abs(t) * 52) * ease(fly),
            -6,
            t * 18,
            t * 3,
            0.96,
            Math.min(expO, fly),
          );
        }
      });

      if (counters) {
        counters.style.opacity = String(privO);
        counters.style.transform = `translateX(-50%) translateY(${(1 - privO) * 24}px)`;
      }
      if (lock) {
        lock.style.opacity = String(privO);
        lock.style.transform = `translate(-50%,-50%) scale(${0.8 + 0.2 * privO}) rotateY(${(1 - privO) * 70}deg)`;
      }
    };

    let displayP = 0;
    let raf = 0;
    let running = false;
    const targetP = () => {
      const rect = track.getBoundingClientRect();
      const travel = Math.max(1, rect.height - window.innerHeight);
      return clamp(-rect.top / travel, 0, 1);
    };
    const loop = () => {
      const t = targetP();
      if (reduced) displayP = t;
      else {
        displayP += (t - displayP) * 0.062;
        if (Math.abs(t - displayP) < 0.0004) displayP = t;
      }
      render(displayP);
      if (displayP !== t) {
        raf = requestAnimationFrame(loop);
      } else {
        running = false;
        raf = 0;
      }
    };
    const kick = () => {
      if (!running) {
        running = true;
        raf = requestAnimationFrame(loop);
      }
    };
    const settle = () => {
      displayP = targetP();
      render(displayP);
      kick();
    };
    settle();
    requestAnimationFrame(() => requestAnimationFrame(settle));
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("scrollend", settle);
    window.addEventListener("pageshow", settle);
    window.addEventListener("resize", kick);
    window.visualViewport?.addEventListener("resize", kick);
    return () => {
      window.removeEventListener("scroll", kick);
      window.removeEventListener("scrollend", settle);
      window.removeEventListener("pageshow", settle);
      window.removeEventListener("resize", kick);
      window.visualViewport?.removeEventListener("resize", kick);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const onScrub = (value: number) => {
    const track = trackRef.current;
    if (!track) return;
    const travel = Math.max(1, track.offsetHeight - window.innerHeight);
    const top = track.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (value / 1000) * travel, behavior: "auto" });
  };

  return (
    <main ref={rootRef} className="pf-root">
      <style>{CSS}</style>
      <div ref={trackRef} className="pf-track">
        <div className="pf-pin" data-pf-pin>
          <div className="pf-bg pf-bg-paper" />
          <div className="pf-bg pf-bg-beige" data-pf-bg-beige />
          <div className="pf-bg pf-bg-dark" data-pf-bg-dark />
          <div className="pf-grain" />
          <div className="pf-hairline" />

          <nav className="pf-nav" aria-label="Product page">
            <span className="pf-mark">
              zettel<i>.</i>
            </span>
            <button type="button" className="pf-link" onClick={() => gotoScene(2)}>
              Write
            </button>
            <button type="button" className="pf-link" onClick={() => gotoScene(4)}>
              Present
            </button>
            <button type="button" className="pf-link pf-keep" onClick={() => gotoScene(6)}>
              Learn
            </button>
            <button
              type="button"
              className="pf-theme"
              onClick={toggleTheme}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              title={dark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {dark ? (
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </svg>
              ) : (
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />
                </svg>
              )}
            </button>
            <a className="pf-cta" href="/?intent=new" onClick={markWelcomed}>
              Start writing
            </a>
          </nav>

          <div className="pf-captions">
            {CAPTIONS.map((c, i) => (
              <section className="pf-caption" data-cap={i} key={c.kick}>
                <div className="pf-no" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <div className="pf-kick">{c.kick}</div>
                {i === 0 ? <h1>{c.title}</h1> : <h2>{c.title}</h2>}
                <p>{c.body}</p>
                {c.reassure && <div className="pf-reassure">{c.reassure}</div>}
                {c.ctas && (
                  <div className="pf-ctas">
                    <a className="pf-btn pf-solid" href="/?intent=new" onClick={markWelcomed}>
                      Start writing
                    </a>
                    <a className="pf-btn" href="/?intent=learn" onClick={markWelcomed}>
                      Learn Markdown
                    </a>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* The stage is a film: inert, aria-hidden, captions carry
              the meaning. Trying belongs in the app. */}
          <div className="pf-stage" aria-hidden="true">
            <div className="pf-world" data-pf-world>
              <div className="pf-plane pf-sheet" data-pf-sheet>
                <span className="pf-plane-label" data-pf-sheet-label>
                  Editor · Markdown
                </span>
                <div className="pf-topbar">
                  <span className="pf-lib">▦</span>
                  <span className="pf-title">field-notes.md</span>
                  <span className="pf-saved">saved locally</span>
                  <span className="pf-seg">
                    {["Write", "Split", "Read", "Edit"].map((m, i) => (
                      <span key={m} data-seg={i} className={i === 0 ? "pf-on" : ""}>
                        {m}
                      </span>
                    ))}
                  </span>
                  <span className="pf-act pf-gold">Learn</span>
                  <span className="pf-act">Share</span>
                  <span className="pf-act pf-primary">Present</span>
                </div>
                <div className="pf-editor-body">
                  <div className="pf-src">
                    <div className="pf-ln pf-hd" data-type>
                      <span className="pf-mk">#</span> Light over the fields
                    </div>
                    <div className="pf-ln" data-type>
                      The morning begins quietly.
                    </div>
                    <div className="pf-ln" data-type>
                      <span className="pf-mk">-</span> Shadows as engraving
                    </div>
                    <div className="pf-ln" data-type>
                      <span className="pf-mk">-</span> The geometry of paths
                    </div>
                    <div className="pf-ln" data-type>
                      <span className="pf-mk">&gt;</span> What remains is the line.
                    </div>
                    <div className="pf-ln" data-type>
                      See <span className="pf-link">[[Quiet tools]]</span> and{" "}
                      <span className="pf-mk">$</span>e<sup>−x²</sup>
                      <span className="pf-mk">$</span>
                    </div>
                    <div className="pf-ln pf-dim" data-type>
                      <span className="pf-mk">---</span>
                    </div>
                    <div className="pf-ln pf-hd" data-type>
                      <span className="pf-mk">##</span> What the light does
                    </div>
                    <div className="pf-ln" data-type>
                      It orders, without pushing.
                      <span className="pf-caret" />
                    </div>
                  </div>
                  <div className="pf-out">
                    <span
                      className="pf-plane-label pf-dark"
                      style={{ top: "auto", bottom: 12, left: "auto", right: 16 }}
                    >
                      Preview · Slides
                    </span>
                    <div className="pf-lab">Slides · live from the text</div>
                    <div className="pf-thumb" data-pf-thumb1>
                      <h3>Light over the fields</h3>
                      <ul>
                        <li>Shadows as engraving</li>
                        <li>The geometry of paths</li>
                      </ul>
                      <div className="pf-note">Note: begin slowly</div>
                    </div>
                    <div className="pf-thumb pf-small" data-pf-thumb2>
                      <h3>What the light does</h3>
                      <p>It orders, without pushing.</p>
                    </div>
                  </div>
                </div>
              </div>

              {MODES.map((m, i) => (
                <div className="pf-plane pf-sheet pf-mode-layer" data-mode={i} key={m.label}>
                  <span className="pf-plane-label">{m.label}</span>
                  <div className="pf-mlab">{m.label}</div>
                  <h3>{m.head}</h3>
                  <p>{m.body}</p>
                </div>
              ))}

              <div className="pf-palette" data-pf-palette>
                <span className="pf-plane-label">Insert</span>
                <h4>Insert</h4>
                <div className="pf-sub">Grouped, searchable, with shortcuts</div>
                <div className="pf-grp">Structure</div>
                <div className="pf-row">
                  <span>Heading</span>
                  <span>#</span>
                </div>
                <div className="pf-row">
                  <span>List &amp; tasks</span>
                  <span>- [ ]</span>
                </div>
                <div className="pf-grp">Media</div>
                <div className="pf-row">
                  <span>Image</span>
                  <span>![ ]</span>
                </div>
                <div className="pf-grp">Math &amp; diagrams</div>
                <div className="pf-row">
                  <span>Formula</span>
                  <span>$…$</span>
                </div>
                <div className="pf-grp">Slides &amp; notes</div>
                <div className="pf-row">
                  <span>Slide break</span>
                  <span>---</span>
                </div>
              </div>

              {[0, 1, 2, 3].map((i) => (
                <div className="pf-linkline" data-link={i} key={i} />
              ))}
              {ORBITS.map((o, i) => (
                <article
                  className={`pf-orbit-card pf-sheet${o.hit ? " pf-hit" : ""}`}
                  data-orbit={i}
                  key={o.title}
                >
                  <span className="pf-plane-label">Library · Note</span>
                  <h4>{o.title}</h4>
                  <p>{o.body}</p>
                  <div className="pf-tags">
                    {o.tags.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                </article>
              ))}

              <div className="pf-present" data-pf-present>
                <span className="pf-plane-label pf-dark" style={{ top: 16, left: 18 }}>
                  Present
                </span>
                <span
                  className="pf-plane-label pf-dark"
                  style={{ top: 16, left: "auto", right: 18 }}
                >
                  Slides
                </span>
                <svg className="pf-ink" viewBox="0 0 1000 620" preserveAspectRatio="none">
                  <path data-pf-ink d="M180,430 C330,360 430,470 560,390 S760,300 840,350" />
                </svg>
                <div className="pf-slide">
                  <div className="pf-kick" data-pf-slide-kick>
                    {SLIDES[0].kick}
                  </div>
                  <h3 data-pf-slide-title>{SLIDES[0].title}</h3>
                  <ul data-pf-slide-list>
                    {SLIDES[0].items.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
                <div className="pf-rail">
                  {["Light", "Line", "Silence"].map((t, i) => (
                    <div key={t} data-rail={i} className={i === 0 ? "pf-on" : ""}>
                      {t}
                    </div>
                  ))}
                </div>
                <div className="pf-timer" data-pf-timer>
                  {SLIDES[0].time}
                </div>
                <div className="pf-subtitle" data-pf-subtitle>
                  {SLIDES[0].sub}
                </div>
                <div className="pf-laser" data-pf-laser />
              </div>

              <div className="pf-form-layer pf-sheet" data-form={0}>
                <span className="pf-plane-label">Math</span>
                <div className="pf-flab">Mathematics</div>
                <div className="pf-math">
                  ∫ e<sup>−x²</sup> dx = √π
                </div>
                <p
                  style={{
                    textAlign: "center",
                    color: "#766b59",
                    fontSize: 13,
                    margin: "4px 0 0",
                  }}
                >
                  set like print, from one line
                </p>
              </div>
              <div className="pf-form-layer pf-sheet" data-form={1}>
                <span className="pf-plane-label">Code</span>
                <div className="pf-flab">Code</div>
                <code>
                  <span className="pf-k">def</span> light(shadow):{"\n    "}
                  <span className="pf-k">return</span> line(shadow)
                </code>
              </div>
              <div className="pf-form-layer pf-sheet" data-form={2}>
                <span className="pf-plane-label">Table · Chart</span>
                <div className="pf-flab">A table becomes a chart</div>
                <div className="pf-bars">
                  {[38, 64, 52, 88, 72].map((h) => (
                    <i key={h} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <table>
                  <tbody>
                    <tr>
                      <td>December</td>
                      <td>0.88</td>
                    </tr>
                    <tr>
                      <td>January</td>
                      <td>0.72</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {LEARNS.map((l, i) => (
                <article className="pf-learn-card pf-sheet" data-learn={i} key={l.title}>
                  <span className="pf-plane-label">Learn</span>
                  <div className="pf-no">{String(i + 1).padStart(2, "0")}</div>
                  <h4>{l.title}</h4>
                  <p>{l.body}</p>
                  <div className="pf-mini">{l.mini}</div>
                </article>
              ))}

              {EXPORTS.map((x, i) => (
                <article
                  className={`pf-export-plane ${x.dark ? "pf-dark-plane" : "pf-sheet"}`}
                  data-export={i}
                  key={x.fmt}
                >
                  <span className="pf-plane-label">Export · {x.fmt}</span>
                  <div className="pf-fmt">
                    {x.fmt}
                    <i>.</i>
                  </div>
                  <p>{x.body}</p>
                  <div className="pf-caveat">{x.caveat}</div>
                </article>
              ))}

              <div className="pf-lockglow" data-pf-lock>
                ⌂
              </div>
              <div className="pf-counters" data-pf-counters>
                <div>
                  <b>0</b>
                  <span>accounts</span>
                </div>
                <div>
                  <b>0</b>
                  <span>tracking</span>
                </div>
                <div>
                  <b>100%</b>
                  <span>on your device</span>
                </div>
              </div>
            </div>

            {CHIPS.map((ch, i) => (
              <div className="pf-chip" data-chip={i} key={i} style={{ left: ch.left, top: ch.top }}>
                {ch.body}
              </div>
            ))}
          </div>

          <div className="pf-scroll-hint" data-pf-hint aria-hidden="true">
            Scroll
            <i />
          </div>

          <div className="pf-index" aria-label="Scenes">
            {CAPTIONS.map((c, i) => (
              <button
                key={c.kick}
                type="button"
                className={i === active ? "pf-on" : ""}
                aria-label={`Scene ${i + 1}: ${c.kick}`}
                aria-current={i === active ? "true" : undefined}
                onClick={() => gotoScene(i)}
              >
                {String(i + 1).padStart(2, "0")}
              </button>
            ))}
            <span className="pf-bar" aria-hidden="true">
              <b data-pf-bar />
            </span>
          </div>

          <div className="pf-scrubber" aria-label="Scene controls">
            <button
              type="button"
              aria-label="Previous scene"
              onClick={() => gotoScene(activeRef.current - 1)}
            >
              ‹
            </button>
            <input
              type="range"
              min={0}
              max={1000}
              step={1}
              defaultValue={0}
              data-pf-scrub
              aria-label="Progress through the product film"
              onInput={(e) => onScrub(Number((e.target as HTMLInputElement).value))}
            />
            <span className="pf-scene-label" aria-hidden="true">
              {String(active + 1).padStart(2, "0")} / 10
            </span>
            <button
              type="button"
              aria-label="Next scene"
              onClick={() => gotoScene(activeRef.current + 1)}
            >
              ›
            </button>
          </div>
        </div>
      </div>

      <footer className="pf-footer">
        <div>
          <div className="pf-mark">zettel.</div>
          <p>Write, present, publish — in your browser, without an account.</p>
        </div>
        <div>
          <a href="/?intent=new" onClick={markWelcomed}>
            Start writing
          </a>
          <a href="/?intent=learn" onClick={markWelcomed}>
            Learn Markdown
          </a>
          <a href="/">Open the app</a>
        </div>
        <div className="pf-build">build · {BUILD}</div>
      </footer>
    </main>
  );
}
