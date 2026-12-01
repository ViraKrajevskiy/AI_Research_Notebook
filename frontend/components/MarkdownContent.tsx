"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

const components: Components = {
  p: ({ children }) => <span className="markdown-paragraph">{children}</span>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>,
  table: ({ children }) => <div className="markdown-table-wrap"><table>{children}</table></div>,
};

export default function MarkdownContent({ text, inline = false }: { text: string; inline?: boolean }) {
  return (
    <div className={inline ? "markdown-content markdown-inline" : "markdown-content"}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{text}</ReactMarkdown>
    </div>
  );
}
