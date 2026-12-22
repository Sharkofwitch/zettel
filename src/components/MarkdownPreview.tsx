import {
  createContext,
  createElement,
  isValidElement,
  memo,
  useContext,
  useMemo,
  useRef,
  type CSSProperties,
  type JSX,
  type MouseEventHandler,
} from "react";
import ReactMarkdown, { type Components, type ExtraProps, type Options } from "react-markdown";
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
import { DEFAULT_FEATURES, type MdFeatures } from "@/lib/md-features";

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
              j % 2 === 1 ? seg : seg.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " ")),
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
      i % 2 === 1 ? part : part.replace(/^(\s*[-*+]\s+\[[ xX]\])[ \t]*$/gm, "$1\u00a0"),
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
            .replace(
              /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g,
              (_m, target, label) =>
                `[${label || target}](#wiki:${encodeURIComponent(String(target).trim())})`,
            )
            .replace(/(?<![\w#[(/])#([A-Za-z][\w/-]*)/g, (_m, tag) => {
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

/** The slice of an mdast node these transforms touch. `data.hName`
 *  and `data.hProperties` are the mdast-util-to-hast contract: they
 *  rename the emitted element and add attributes to it. */
type MdNode = {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, string>;
  };
};

/** ==highlight== as a real <mark>, via a tiny remark transform. */
function remarkMark() {
  return (tree: MdNode) => {
    const walk = (node: MdNode) => {
      if (!node || !Array.isArray(node.children)) return;
      if (node.type === "code" || node.type === "inlineCode") return;
      const out: MdNode[] = [];
      for (const child of node.children) {
        if (
          child.type === "text" &&
          typeof child.value === "string" &&
          child.value.includes("==")
        ) {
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
  return (tree: MdNode) => {
    const walk = (node: MdNode) => {
      if (!node || !Array.isArray(node.children)) return;
      if (node.type === "code" || node.type === "inlineCode") return;
      const out: MdNode[] = [];
      for (const child of node.children) {
        const prev = out[out.length - 1];
        if (
          child.type === "text" &&
          typeof child.value === "string" &&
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

/** Props react-markdown hands a component for `Tag`: the element's
 *  own attributes plus the hast node it came from. */
type MdProps<Tag extends keyof JSX.IntrinsicElements> = JSX.IntrinsicElements[Tag] & ExtraProps;

type PluginList = NonNullable<Options["remarkPlugins"]>;

type HastElement = NonNullable<ExtraProps["node"]>;
type HastNode = HastElement["children"][number];

function readPreNode(node: ExtraProps["node"]): { lang?: string; code: string } {
  const codeNode = node?.children.find(
    (c): c is HastElement => c.type === "element" && c.tagName === "code",
  );
  if (!codeNode) return { code: "" };
  const rawClasses = codeNode.properties.className;
  const classes = Array.isArray(rawClasses)
    ? rawClasses.filter((c): c is string => typeof c === "string")
    : [];
  const lang = classes.find((c) => c.startsWith("language-"))?.slice("language-".length);
  const collect = (n: HastNode): string => {
    if (n.type === "text") return n.value;
    if (n.type === "element") return n.children.map(collect).join("");
    return "";
  };
  return { lang, code: collect(codeNode) };
}

function InlineCode({ children, className }: MdProps<"code">) {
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

const lineOf = (node: ExtraProps["node"]) => node?.position?.start.line;

type BlockTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "li" | "blockquote";

function makeBlock(Tag: BlockTag) {
  return function Block(props: MdProps<BlockTag>) {
    const { node, ...rest } = props;
    return createElement(Tag, { "data-line": lineOf(node), ...rest });
  };
}

/** The props Paragraph reads off a lone image child (the element
 *  PreviewImage will render, before it runs). */
type LoneImageProps = {
  src?: string;
  title?: string;
  "data-zet-width"?: string;
  "data-zet-align"?: ImageAlign;
};

function Paragraph(props: MdProps<"p">) {
  const kids = (Array.isArray(props.children) ? props.children : [props.children]).filter(
    (c) => c !== null && c !== undefined && c !== "",
  );
  const only = kids.length === 1 ? kids[0] : null;
  const imgProps = isValidElement<LoneImageProps>(only) ? only.props : undefined;
  if (imgProps && typeof imgProps.src === "string" && imgProps.title) {
    const width = imgProps["data-zet-width"];
    const align = imgProps["data-zet-align"] ?? "center";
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
    const align = imgProps["data-zet-align"] ?? "center";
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

function PreviewTable(props: MdProps<"table">) {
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

function PreviewInput(props: MdProps<"input">) {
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
  const { node: _node, ...rest } = props;
  return <input {...rest} />;
}

function PreviewLink(props: MdProps<"a">) {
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

function PreviewPre(props: MdProps<"pre">) {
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

function PreviewImage(
  props: MdProps<"img"> & {
    "data-zet-width"?: string;
    "data-zet-align"?: ImageAlign;
    "data-zet-ratio"?: string;
  },
) {
  const cb = useContext(CallbacksContext);
  const { node, title, ...rest } = props;
  const width = props["data-zet-width"];
  const align = props["data-zet-align"];
  const ratio = props["data-zet-ratio"];
  const style: CSSProperties = {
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
  const clickable: {
    onClick?: MouseEventHandler<HTMLImageElement>;
    className?: string;
    title?: string;
  } = onImageSelect
    ? {
        onClick: (e) => {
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
const COMPONENTS: Components = {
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

  const remarkPlugins: PluginList = useMemo(() => {
    const plugins: PluginList = [remarkMark, remarkImageAttrs];
    if (features.gfm) plugins.push(remarkGfm);
    if (features.math) plugins.push(remarkMath);
    if (features.breaks) plugins.push(remarkBreaks);
    if (features.emoji) plugins.push(remarkEmoji);
    return plugins;
  }, [features.gfm, features.math, features.breaks, features.emoji]);

  const rehypePlugins: PluginList = useMemo(() => {
    const plugins: PluginList = [];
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
    () => linkifySource(padEmptyTasks(stripComments(source.split("\u0001column\u0001").join("")))),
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
