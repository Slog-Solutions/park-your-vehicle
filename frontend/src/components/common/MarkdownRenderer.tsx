import React, { ReactNode } from 'react';

interface MarkdownRendererProps {
  content: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Parses raw AI response text and formats Markdown emphasis:
 * - Text inside `**text**` and `*text*` is converted to UPPERCASE and rendered as bold (`<strong>`).
 * - Literal asterisks are removed for valid emphasis tokens.
 * - Handles multiple emphasis tokens on a single line.
 * - Preserves lists, paragraphs, URLs, code blocks, and line breaks without HTML injection vulnerabilities.
 */
export function formatAiMarkdown(rawText: string): ReactNode {
  if (!rawText) return null;

  const lines = rawText.split('\n');

  return lines.map((line, lineIndex) => {
    // Regular expression to identify:
    // 1. Markdown link: \[([^\]]+)\]\((https?:\/\/[^\s)]+)\)
    // 2. Bare URL: (https?:\/\/[^\s<]+)
    // 3. Inline code: `([^`]+)`
    // 4. Double asterisks: \*\*([^*\n]+?)\*\*
    // 5. Single asterisks: \*([^*\n]+?)\*
    const tokenRegex =
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)|`([^`]+)`|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*/g;

    const parts: ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = tokenRegex.exec(line)) !== null) {
      // Text before matched token
      if (match.index > lastIndex) {
        parts.push(line.slice(lastIndex, match.index));
      }

      if (match[1] && match[2]) {
        // [label](url) Markdown link
        const label = match[1];
        const url = match[2];
        parts.push(
          <a
            key={`mdlink-${lineIndex}-${match.index}`}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#E01E42] underline font-semibold hover:opacity-80"
          >
            {label}
          </a>
        );
      } else if (match[3]) {
        // Bare URL
        const url = match[3];
        parts.push(
          <a
            key={`url-${lineIndex}-${match.index}`}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#E01E42] underline font-semibold hover:opacity-80 break-all"
          >
            {url}
          </a>
        );
      } else if (match[4]) {
        // Inline code
        parts.push(
          <code
            key={`code-${lineIndex}-${match.index}`}
            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono text-[11px]"
          >
            {match[4]}
          </code>
        );
      } else if (match[5]) {
        // Double asterisks: **text** -> UPPERCASE and BOLD without asterisks
        const content = match[5].toUpperCase();
        parts.push(
          <strong
            key={`bold2-${lineIndex}-${match.index}`}
            className="font-extrabold"
          >
            {content}
          </strong>
        );
      } else if (match[6]) {
        // Single asterisks: *text* -> UPPERCASE and BOLD without asterisks
        const content = match[6].toUpperCase();
        parts.push(
          <strong
            key={`bold1-${lineIndex}-${match.index}`}
            className="font-extrabold"
          >
            {content}
          </strong>
        );
      }

      lastIndex = tokenRegex.lastIndex;
    }

    if (lastIndex < line.length) {
      parts.push(line.slice(lastIndex));
    }

    return (
      <React.Fragment key={`l-${lineIndex}`}>
        {parts}
        {lineIndex < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  className = '',
  style,
}) => {
  return (
    <div
      className={`leading-relaxed break-words [overflow-wrap:anywhere] ${className}`}
      style={{
        fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif',
        ...style,
      }}
    >
      {formatAiMarkdown(content)}
    </div>
  );
};

export default MarkdownRenderer;
