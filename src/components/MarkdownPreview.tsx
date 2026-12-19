import { createContext, memo, useContext, useMemo, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkBreaks from "remark-breaks";
import remarkEmoji from "remark-emoji";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";

import { CodeBlock } from "./CodeBlock";
import { ZettelImage } from "./ZettelImage";
import { parseAttrs, widthCss, type ImageAlign } from "@/lib/image-syntax";

export type ImageSelection = {
  src: string;
  alt: string;
  caption?: string;
  width?: string;
  align?: ImageAlign;
  ratio?: string;
  /** 1-based source line of the image. */
  line?: number;
};

export type MdFeatures = {
  gfm: boolean;
  math: boolean;
  breaks: boolean;
  emoji: boolean;
  slugs: boolean;
  autolink: boolean;
  runnable: boolean;
  /** Kept for stored-settings compatibility. Raw HTML is always
   *  shown as text now: a shared link must never run script in the
   *  reader's browser, so there is no switch that re-enables it. */
  html: boolean;
  highlight: boolean;
  mermaid: boolean;
};

export const DEFAULT_FEATURES: MdFeatures = {
  gfm: true,
  math: true,
  breaks: true,
  emoji: true,
  slugs: true,
  autolink: true,
  runnable: true,
  html: false,
  highlight: true,
  mermaid: true,
};

// Only safe schemes survive. javascript:, vbscript:, file: and every
// unknown scheme are dropped; zettel:// images and data: images stay.
function urlTransform(url: string): string {
  if (!url) return url;
  if (/^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/)/i.test(url)) return url;
  if (/^(data:image\/|blob:|zettel:)/i.test(url)) return url;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) return url; // relative path
  return "";
}

/** Speaker notes and other HTML comments never render. They are
 *  blanked character for character (newlines kept) so data-line
 *  positions still match the source for outline and split sync.
 *  Comments inside code fences are code and stay. */
function stripComments(source: string): string {
  const parts = source.split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$))/g);
  return parts
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .split(/(`[^`\n]*`)/g)
            .map((seg, j) =>
              j % 2 === 1
                ? seg
                : seg.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " ")),
            )
            .join(""),
    )
    .join("");
}

/** An empty task ("- [ ]" with nothing after it) is not a GFM
 *  task list item and rendered literally as "• [ ]". Give it a
 *  non-breaking space of content so it renders as a checkbox.
 *  Code fences stay untouched. */
function padEmptyTasks(source: string): string {
  const parts = source.split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$))/g);
  return parts
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part.replace(/^(\s*[-*+]\s+\[[ xX]\])[ \t]*$/gm, "$1\u00a0"),
    )
    .join("");
}

/** [[Wiki links]] and #tags become ordinary links with private
 *  schemes the link renderer turns into in-app navigation. Code
 *  fences and inline code are left alone. */
function linkifySource(source: string): string {
  // A tag repeated in the body renders once: the second chip is
  // noise, not information. First occurrence stays, repeats drop.
  const seenTags = new Set<string>();
  const parts = source.split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$))/g);
  return parts
    .map((part, i) => {
      if (i % 2 === 1) return part;
      return part
        .split(/(`[^`\n]*`)/g)
        .map((seg, j) => {
          if (j % 2 === 1) return seg;
          return seg
            .replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_m, target, label) =>
              `[${label || target}](#wiki:${encodeURIComponent(String(target).trim())})`,
            )
            .replace(/(?<![\w#\[(/])#([A-Za-z][\w/-]*)/g, (_m, tag) => {
              const key = String(tag).toLowerCase();
              if (seenTags.has(key)) return "";
              seenTags.add(key);
              return `[#${tag}](#tag:${encodeURIComponent(tag)})`;
            });
        })
        .join("");
    })
    .join("");
}

/** ==highlight== as a real <mark>, via a tiny remark transform. */
function remarkMark() {
  return (tree: any) => {
    const walk = (node: any) => {
      if (!node || !Array.isArray(node.children)) return;
      if (node.type === "code" || node.type === "inlineCode") return;
      const out: any[] = [];
      for (const child of node.children) {
        if (child.type === "text" && child.value.includes("==")) {
          const pieces = child.value.split(/==([^=\n]+)==/g);
          pieces.forEach((piece: string, i: number) => {
            if (!piece) return;
            if (i % 2 === 1) {
              out.push({
                type: "emphasis",
                data: { hName: "mark" },
                children: [{ type: "text", value: piece }],
              });
            } else {
              out.push({ type: "text", value: piece });
            }
          });
        } else {
          walk(child);
          out.push(child);
        }
      }
      node.children = out;
    };
    walk(tree);
  };
}

/** ![alt](src "caption"){width=60% align=left} — the attribute
 *  block is a text node right after the image; fold it onto the
 *  image and remove it from the flow. Unknown attributes are
 *  dropped quietly, exactly as the syntax promises. */
function remarkImageAttrs() {
  return (tree: any) => {
    const walk = (node: any) => {
      if (!node || !Array.isArray(node.children)) return;
      if (node.type === "code" || node.type === "inlineCode") return;
      const out: any[] = [];
      for (const child of node.children) {
        const prev = out[out.length - 1];
        if (
          child.type === "text" &&
          prev?.type === "image" &&
          /^\{[^}\n]*\}/.test(child.value)
        ) {
          const m = child.value.match(/^\{([^}\n]*)\}/);
          const attrs = parseAttrs(m?.[1]);
          prev.data = prev.data ?? {};
          prev.data.hProperties = {
            ...(prev.data.hProperties ?? {}),
            ...(attrs.width ? { "data-zet-width": attrs.width } : {}),
            ...(attrs.align ? { "data-zet-align": attrs.align } : {}),
            ...(attrs.ratio ? { "data-zet-ratio": attrs.ratio } : {}),
          };
          const rest = child.value.slice(m?.[0].length ?? 0);
          if (rest) out.push({ type: "text", value: rest });
          continue;
        }
        walk(child);
        out.push(child);
      }
      node.children = out;
    };
    walk(tree);
  };
}

function readPreNode(node: any): { lang?: string; code: string } {
  const codeNode = node?.children?.find((c: any) => c?.tagName === "code");
  if (!codeNode) return { code: "" };
  const classes: string[] = codeNode.properties?.className ?? [];
  const lang = classes.find((c) => c.startsWith("language-"))?.slice("language-".length);
  const collect = (n: any): string => {
    if (!n) return "";
    if (n.type === "text") return n.value ?? "";
    if (Array.isArray(n.children)) return n.children.map(collect).join("");
    return "";
  };
  return { lang, code: collect(codeNode) };
}

function InlineCode({ children, className }: any) {
  return (
    <code
      className={`whitespace-nowrap rounded-md border border-border/60 bg-muted/70 px-1.5 py-[1px] font-mono text-[0.88em] text-foreground/90 ${className ?? ""}`}
    >
      {children}
    </code>
  );
}

type PreviewCallbacks = {
  onWikiLink?: (title: string) => void;
  onTag?: (tag: string) => void;
  onToggleTask?: (index: number) => void;
  onImageSelect?: (img: ImageSelection) => void;
  features: MdFeatures;
};

// Callbacks travel through context + a ref, never through the
// components map. The map below is created once for the life of
// the app: react-markdown uses these functions as element types,
// so a fresh map per render (the old code) remounted the entire
// preview tree on every keystroke — every image re-resolved,
// re-decoded and flashed its placeholder. That was the flicker.
const CallbacksContext = createContext<{ current: PreviewCallbacks }>({
  current: { features: DEFAULT_FEATURES },
});

const lineOf = (node: any) => node?.position?.start?.line as number | undefined;

function makeBlock(Tag: string) {
  return function Block(props: any) {
    const { node, ...rest } = props;
    const El = Tag as any;
    return <El data-line={lineOf(node)} {...rest} />;
  };
}

function Paragraph(props: any) {
  const kids = (Array.isArray(props.children) ? props.children : [props.children]).filter(
    (c: any) => c !== null && c !== undefined && c !== "",
  );
  const only = kids.length === 1 ? kids[0] : null;
  const imgProps = only?.props;
  if (imgProps && typeof imgProps.src === "string" && imgProps.title) {
    const width = imgProps["data-zet-width"] as string | undefined;
    const align = (imgProps["data-zet-align"] as ImageAlign | undefined) ?? "center";
    return (
      <figure
        data-line={lineOf(props.node)}
        className="zet-figure"
        style={{
          width: widthCss(width),
          marginInline: align === "center" ? "auto" : align === "right" ? "auto 0" : "0 auto",
          textAlign: align,
        }}
      >
        {only}
        <figcaption>{imgProps.title}</figcaption>
      </figure>
    );
  }
  if (imgProps && typeof imgProps.src === "string" && imgProps["data-zet-width"]) {
    const align = (imgProps["data-zet-align"] as ImageAlign | undefined) ?? "center";
    return (
      <p
        data-line={lineOf(props.node)}
        className="zet-figure"
        style={{
          width: widthCss(imgProps["data-zet-width"]),
          marginInline: align === "center" ? "auto" : align === "right" ? "auto 0" : "0 auto",
        }}
      >
        {only}
      </p>
    );
  }
  return <p data-line={lineOf(props.node)}>{props.children}</p>;
}

function PreviewTable(props: any) {
  return (
    <div className="zet-table-wrap" data-line={lineOf(props.node)}>
      <table>{props.children}</table>
    </div>
  );
}

// Task index is document order. It is counted during the single
// render pass through a module-level counter reset by
// MarkdownPreview before ReactMarkdown renders — deterministic
// because rendering is synchronous and single-threaded.
let taskCounter = -1;

function PreviewInput(props: any) {
  const cb = useContext(CallbacksContext);
  if (props.type === "checkbox") {
    taskCounter++;
    const idx = taskCounter;
    const onToggleTask = cb.current.onToggleTask;
    return (
      <input
        type="checkbox"
        checked={Boolean(props.checked)}
        disabled={!onToggleTask}
        onChange={() => cb.current.onToggleTask?.(idx)}
        className="mr-1.5 align-middle accent-[var(--primary)]"
        aria-label="Toggle task"
      />
    );
  }
  return <input {...props} />;
}

function PreviewLink(props: any) {
  const cb = useContext(CallbacksContext);
  const href: string = props.href ?? "";
  if (href.startsWith("#wiki:")) {
    const title = decodeURIComponent(href.slice(6));
    return (
      <a
        href={href}
        className="zet-wiki"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          cb.current.onWikiLink?.(title);
        }}
      >
        {props.children}
      </a>
    );
  }
  if (href.startsWith("#tag:")) {
    const tag = decodeURIComponent(href.slice(5));
    return (
      <a
        href={href}
        className="zet-tag"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          cb.current.onTag?.(tag);
        }}
      >
        {props.children}
      </a>
    );
  }
  const external = /^https?:/i.test(href);
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      onClick={(e) => e.stopPropagation()}
    >
      {props.children}
    </a>
  );
}

function PreviewPre(props: any) {
  const cb = useContext(CallbacksContext);
  const { lang, code } = readPreNode(props.node);
  const features = cb.current.features;
  return (
    <div data-line={lineOf(props.node)}>
      <CodeBlock
        className={lang ? `language-${lang}` : undefined}
        runnable={features.runnable}
        mermaidEnabled={features.mermaid}
        highlight={features.highlight}
      >
        {code}
      </CodeBlock>
    </div>
  );
}

function PreviewImage(props: any) {
  const cb = useContext(CallbacksContext);
  const { node, title, ...rest } = props;
  const width = props["data-zet-width"] as string | undefined;
  const align = props["data-zet-align"] as ImageAlign | undefined;
  const ratio = props["data-zet-ratio"] as string | undefined;
  const style: React.CSSProperties = {
    ...(rest.style ?? {}),
    ...(width
      ? {
          width: widthCss(width),
          maxWidth: "100%",
          height: "auto",
          display: "block",
          marginInline: align === "right" ? "auto 0" : align === "left" ? "0 auto" : "auto",
        }
      : {}),
  };
  const onImageSelect = cb.current.onImageSelect;
  const clickable: any = onImageSelect
    ? {
        onClick: (e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          cb.current.onImageSelect?.({
            src: String(props.src ?? ""),
            alt: String(props.alt ?? ""),
            caption: title || undefined,
            width,
            align,
            ratio,
            line: lineOf(node),
          });
        },
        className: "zet-img-selectable",
        title: "Image — click for size, caption and more",
      }
    : {};
  const imgProps = {
    ...rest,
    title: clickable.title,
    style,
    "data-line": lineOf(node),
    "data-zet-ratio": ratio,
    ...clickable,
  };
  return <ZettelImage {...imgProps} />;
}

// Created once. Stable identity = no remounts, ever.
const COMPONENTS: any = {
  code: InlineCode,
  p: Paragraph,
  h1: makeBlock("h1"),
  h2: makeBlock("h2"),
  h3: makeBlock("h3"),
  h4: makeBlock("h4"),
  h5: makeBlock("h5"),
  h6: makeBlock("h6"),
  li: makeBlock("li"),
  blockquote: makeBlock("blockquote"),
  table: PreviewTable,
  input: PreviewInput,
  a: PreviewLink,
  pre: PreviewPre,
  img: PreviewImage,
};

export const MarkdownPreview = memo(function MarkdownPreview({
  source,
  features = DEFAULT_FEATURES,
  onWikiLink,
  onTag,
  onToggleTask,
  onImageSelect,
}: {
  source: string;
  features?: MdFeatures;
  onWikiLink?: (title: string) => void;
  onTag?: (tag: string) => void;
  onToggleTask?: (index: number) => void;
  onImageSelect?: (img: ImageSelection) => void;
}) {
  const callbacks = useRef<PreviewCallbacks>({ features });
  callbacks.current = { onWikiLink, onTag, onToggleTask, onImageSelect, features };

  const remarkPlugins: any[] = useMemo(() => {
    const plugins: any[] = [remarkMark, remarkImageAttrs];
    if (features.gfm) plugins.push(remarkGfm);
    if (features.math) plugins.push(remarkMath);
    if (features.breaks) plugins.push(remarkBreaks);
    if (features.emoji) plugins.push(remarkEmoji);
    return plugins;
  }, [features.gfm, features.math, features.breaks, features.emoji]);

  const rehypePlugins: any[] = useMemo(() => {
    const plugins: any[] = [];
    if (features.math)
      plugins.push([
        rehypeKatex,
        {
          strict: false,
          output: "html",
          trust: false,
          macros: { "\\RR": "\\mathbb{R}", "\\NN": "\\mathbb{N}", "\\ZZ": "\\mathbb{Z}" },
        },
      ]);
    if (features.slugs) plugins.push(rehypeSlug);
    if (features.autolink) plugins.push([rehypeAutolinkHeadings, { behavior: "wrap" }]);
    return plugins;
  }, [features.math, features.slugs, features.autolink]);

  const prepared = useMemo(
    () => linkifySource(padEmptyTasks(stripComments(source.replace(/column/g, "")))),
    [source],
  );

  taskCounter = -1;
  return (
    <div className="prose-zet">
      <CallbacksContext.Provider value={callbacks}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
          remarkRehypeOptions={{ allowDangerousHtml: false }}
          urlTransform={urlTransform}
          components={COMPONENTS}
        >
          {prepared}
        </ReactMarkdown>
      </CallbacksContext.Provider>
    </div>
  );
});
