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
import { isZettelImageUrl } from "@/lib/image-store";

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
        : part.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " ")),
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
}: {
  source: string;
  features?: MdFeatures;
  onWikiLink?: (title: string) => void;
  onTag?: (tag: string) => void;
  /** Index of the task in document order. */
  onToggleTask?: (index: number) => void;
}) {
  const remarkPlugins: any[] = [remarkMark];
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
          p: block("p") as any,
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
            if (typeof props.src === "string" && isZettelImageUrl(props.src)) {
              return <ZettelImage {...props} />;
            }
            // eslint-disable-next-line jsx-a11y/alt-text
            return <img loading="lazy" {...props} />;
          }) as any,
        }}
      >
        {linkifySource(padEmptyTasks(stripComments(source)))}
      </ReactMarkdown>
    </div>
  );
}
