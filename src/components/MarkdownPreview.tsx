import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { CodeBlock } from "./CodeBlock";

export function MarkdownPreview({ source }: { source: string }) {
  return (
    <div className="prose-zet">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          code: CodeBlock as any,
        }}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
