import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkBreaks from "remark-breaks";
import remarkEmoji from "remark-emoji";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeRaw from "rehype-raw";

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
  html: true,
  highlight: true,
  mermaid: true,
};

// Preserve zettel:// (and data:, blob:) — react-markdown v10 drops unknown schemes.
function urlTransform(url: string): string {
  if (!url) return url;
  if (/^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/)/i.test(url)) return url;
  if (/^(data:|blob:|zettel:)/i.test(url)) return url;
  return url;
}

// Pull the raw language + source text from the hast `pre` node so the fix
// works even though our `code` override replaces the React element type.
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
}: {
  source: string;
  features?: MdFeatures;
}) {
  const remarkPlugins: any[] = [];
  if (features.gfm) remarkPlugins.push(remarkGfm);
  if (features.math) remarkPlugins.push(remarkMath);
  if (features.breaks) remarkPlugins.push(remarkBreaks);
  if (features.emoji) remarkPlugins.push(remarkEmoji);

  const rehypePlugins: any[] = [];
  if (features.html) rehypePlugins.push(rehypeRaw);
  if (features.math)
    rehypePlugins.push([
      rehypeKatex,
      { strict: false, output: "html", trust: true, macros: { "\\RR": "\\mathbb{R}", "\\NN": "\\mathbb{N}", "\\ZZ": "\\mathbb{Z}" } },
    ]);
  // Highlighting is performed inside CodeBlock (preserves runnable + copy behavior).
  if (features.slugs) rehypePlugins.push(rehypeSlug);
  if (features.autolink) rehypePlugins.push([rehypeAutolinkHeadings, { behavior: "wrap" }]);

  return (
    <div className="prose-zet">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        remarkRehypeOptions={{ allowDangerousHtml: features.html }}
        urlTransform={urlTransform}
        components={{
          code: InlineCode as any,
          pre: ((props: any) => {
            const { lang, code } = readPreNode(props.node);
            return (
              <CodeBlock
                className={lang ? `language-${lang}` : undefined}
                runnable={features.runnable}
                mermaidEnabled={features.mermaid}
                highlight={features.highlight}
              >
                {code}
              </CodeBlock>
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
        {source}
      </ReactMarkdown>
    </div>
  );
}
