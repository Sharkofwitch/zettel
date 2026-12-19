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
    <code className={`whitespace-nowrap rounded-md border border-border/60 bg-muted/70 px-1.5 py-[1px] font-mono text-[0.88em] text-foreground/90 ${className ?? ""}`}>
      {children}
    </code>
  );
}

export function MarkdownPreview({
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
  /** Index of the task in document order. */
  onToggleTask?: (index: number) => void;
  /** Clicking an image selects it (the image toolbar's entry). */
  onImageSelect?: (img: ImageSelection) => void;
}) {
  const remarkPlugins: any[] = [remarkMark, remarkImageAttrs];
  if (features.gfm) remarkPlugins.push(remarkGfm);
  if (features.math) remarkPlugins.push(remarkMath);
  if (features.breaks) remarkPlugins.push(remarkBreaks);
  if (features.emoji) remarkPlugins.push(remarkEmoji);

  const rehypePlugins: any[] = [];
  // No rehype-raw: raw HTML in a note is displayed as text, never
  // executed. Speaker-note comments are stripped before parsing
  // (stripComments), so they appear in no rendered output or export.
  if (features.math)
    rehypePlugins.push([
      rehypeKatex,
      {
        strict: false,
        output: "html",
        trust: false,
        macros: { "\\RR": "\\mathbb{R}", "\\NN": "\\mathbb{N}", "\\ZZ": "\\mathbb{Z}" },
      },
    ]);
  if (features.slugs) rehypePlugins.push(rehypeSlug);
  if (features.autolink) rehypePlugins.push([rehypeAutolinkHeadings, { behavior: "wrap" }]);

  let taskIndex = -1;
  const lineOf = (node: any) => node?.position?.start?.line as number | undefined;
  const block = (Tag: string) =>
    function Block(props: any) {
      const { node, ...rest } = props;
      const El = Tag as any;
      return <El data-line={lineOf(node)} {...rest} />;
    };

  return (
    <div className="prose-zet">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        remarkRehypeOptions={{ allowDangerousHtml: false }}
        urlTransform={urlTransform}
        components={{
          code: InlineCode as any,
          p: ((props: any) => {
            // An image alone in its paragraph with a caption is a
            // figure; the caption is visible text, the alt stays
            // the screen-reader description — never both at once.
            const kids = (Array.isArray(props.children) ? props.children : [props.children])
              .filter((c: any) => c !== null && c !== undefined && c !== "");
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
            // A lone image without caption still honours its
            // width/alignment as a block.
            if (imgProps && typeof imgProps.src === "string" && imgProps["data-zet-width"]) {
              const align = (imgProps["data-zet-align"] as ImageAlign | undefined) ?? "center";
              return (
                <p
                  data-line={lineOf(props.node)}
                  className="zet-figure"
                  style={{
                    width: widthCss(imgProps["data-zet-width"]),
                    marginInline:
                      align === "center" ? "auto" : align === "right" ? "auto 0" : "0 auto",
                  }}
                >
                  {only}
                </p>
              );
            }
            return <p data-line={lineOf(props.node)}>{props.children}</p>;
          }) as any,
          h1: block("h1") as any,
          h2: block("h2") as any,
          h3: block("h3") as any,
          h4: block("h4") as any,
          h5: block("h5") as any,
          h6: block("h6") as any,
          li: block("li") as any,
          blockquote: block("blockquote") as any,
          table: ((props: any) => (
            <div className="zet-table-wrap" data-line={lineOf(props.node)}>
              <table>{props.children}</table>
            </div>
          )) as any,
          input: ((props: any) => {
            if (props.type === "checkbox") {
              taskIndex++;
              const idx = taskIndex;
              return (
                <input
                  type="checkbox"
                  checked={Boolean(props.checked)}
                  disabled={!onToggleTask}
                  onChange={() => onToggleTask?.(idx)}
                  className="mr-1.5 align-middle accent-[var(--primary)]"
                  aria-label="Toggle task"
                />
              );
            }
            return <input {...props} />;
          }) as any,
          a: ((props: any) => {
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
                    onWikiLink?.(title);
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
                    onTag?.(tag);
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
          }) as any,
          pre: ((props: any) => {
            const { lang, code } = readPreNode(props.node);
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
          }) as any,
          img: ((props: any) => {
            const { node, title, ...rest } = props;
            const width = props["data-zet-width"] as string | undefined;
            const align = props["data-zet-align"] as ImageAlign | undefined;
            const style: React.CSSProperties = {
              ...(rest.style ?? {}),
              ...(width
                ? {
                    width: widthCss(width),
                    maxWidth: "100%",
                    height: "auto",
                    display: "block",
                    marginInline:
                      align === "right" ? "auto 0" : align === "left" ? "0 auto" : "auto",
                  }
                : {}),
            };
            const clickable: any = onImageSelect
              ? {
                  onClick: (e: React.MouseEvent) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onImageSelect({
                      src: String(props.src ?? ""),
                      alt: String(props.alt ?? ""),
                      caption: title || undefined,
                      width,
                      align,
                      line: lineOf(node),
                    });
                  },
                  className: "zet-img-selectable",
                  title: "Image — click for size, caption and more",
                }
              : {};
            const imgProps = {
              ...rest,
              // The caption renders as <figcaption> (figure case) or
              // not at all inline; it must not double as a tooltip
              // next to the alt text. Clickable images get the
              // toolbar hint instead.
              title: clickable.title,
              style,
              "data-line": lineOf(node),
              ...clickable,
            };
            // Every image through ZettelImage, so a broken linked
            // image is a named placeholder, not a broken icon.
            return <ZettelImage {...imgProps} />;
          }) as any,
        }}
      >
        {linkifySource(
          padEmptyTasks(stripComments(source.replace(/\u0001column\u0001/g, ""))),
        )}
      </ReactMarkdown>
    </div>
  );
}
