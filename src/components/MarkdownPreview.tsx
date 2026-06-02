import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkBreaks from "remark-breaks";
import remarkEmoji from "remark-emoji";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeRaw from "rehype-raw";
import rehypeHighlight from "rehype-highlight";
import { Children, isValidElement } from "react";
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

// react-markdown v10 dropped the `inline` prop. Inline vs block is decided by
// whether the <code> sits inside a <pre>. We override `pre` to render the
// CodeBlock and `code` to always render as inline.
function InlineCode({ children, className }: any) {
  return (
    <code className={`rounded-md border border-border/60 bg-muted/70 px-1.5 py-[1px] font-mono text-[0.88em] text-foreground/90 ${className ?? ""}`}>
      {children}
    </code>
  );
}

function extractCodeChild(children: any): { code: any; className?: string } {
  const arr = Children.toArray(children);
  for (const c of arr) {
    if (isValidElement(c) && (c.type as any) === "code") {
      const props = (c as any).props ?? {};
      return { code: props.children, className: props.className };
    }
  }
  return { code: children };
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
  if (features.highlight) rehypePlugins.push([rehypeHighlight, { detect: true, ignoreMissing: true }]);
  if (features.slugs) rehypePlugins.push(rehypeSlug);
  if (features.autolink) rehypePlugins.push([rehypeAutolinkHeadings, { behavior: "wrap" }]);

  return (
    <div className="prose-zet">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        remarkRehypeOptions={{ allowDangerousHtml: features.html }}
        components={{
          code: InlineCode as any,
          pre: ((props: any) => {
            const { code, className } = extractCodeChild(props.children);
            return (
              <CodeBlock className={className} runnable={features.runnable} mermaidEnabled={features.mermaid}>
                {code}
              </CodeBlock>
            );
          }) as any,
          img: ((props: any) => {
            // zettel://img/<hash> → resolved via IndexedDB blob store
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
