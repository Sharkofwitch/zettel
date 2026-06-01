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
import { CodeBlock } from "./CodeBlock";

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
          code: ((props: any) => (
            <CodeBlock {...props} runnable={features.runnable} mermaidEnabled={features.mermaid} />
          )) as any,
        }}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
