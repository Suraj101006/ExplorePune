'use client';

import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';

interface ChatMarkdownProps {
  content: string;
}

export default function ChatMarkdown({ content }: ChatMarkdownProps) {
  if (!content) return null;

  // Strip hidden UI markers ([[place:slug]], <chips>...</chips>, and partial trailing markers while streaming)
  const stripped = content
    .replace(/\[\[place:[a-z0-9-]*\]\]?/gi, '')
    .replace(/<chips>[\s\S]*?(<\/chips>|$)/gi, '')
    .trim();

  // Auto-link bare /places/<slug> paths that aren't already inside markdown link syntax
  const normalized = stripped.replace(
    /(^|[\s(])(\/places\/[a-z0-9-]+)(?=$|[\s.,!?:;)])/gi,
    (_match, prefix, slugPath) => {
      const label = slugPath.replace('/places/', '').replace(/-/g, ' ');
      return `${prefix}[${label}](${slugPath})`;
    }
  );

  return (
    <div className="chat-markdown">
      <ReactMarkdown
        rehypePlugins={[rehypeSanitize]}
        components={{
          a: ({ href, children }) => {
            const url = typeof href === 'string' ? href : '';
            const isInternal = url.startsWith('/');
            if (isInternal) {
              return (
                <Link href={url} className="chat-md-link">
                  {children}
                </Link>
              );
            }
            if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('tel:')) {
              return (
                <a
                  href={url}
                  target={url.startsWith('tel:') ? undefined : '_blank'}
                  rel={url.startsWith('tel:') ? undefined : 'noopener noreferrer'}
                  className="chat-md-link"
                >
                  {children}
                </a>
              );
            }
            return <span>{children}</span>;
          },
          table: ({ children }) => (
            <div className="chat-md-table-wrap">
              <table className="chat-md-table">{children}</table>
            </div>
          ),
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
