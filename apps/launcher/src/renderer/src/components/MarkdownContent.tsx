import { createElement, Fragment, useMemo, type ReactNode } from 'react';
import { marked, type Token, type Tokens } from 'marked';

const SAFE_EXTERNAL_URL = /^https?:\/\//i;
const HTML_COMMENT = /^<!--[\s\S]*?-->$/;

function isSafeExternalUrl(href: string | undefined): href is string {
  return typeof href === 'string' && SAFE_EXTERNAL_URL.test(href.trim());
}

function renderInline(tokens: readonly Token[], keyPrefix: string): ReactNode {
  return tokens.map((token, index) => renderInlineToken(token, `${keyPrefix}-${index}`));
}

function renderInlineToken(token: Token, key: string): ReactNode {
  switch (token.type) {
    case 'text': {
      const textToken = token as Tokens.Text;
      if (textToken.tokens?.length) return <Fragment key={key}>{renderInline(textToken.tokens, key)}</Fragment>;
      return <Fragment key={key}>{textToken.text}</Fragment>;
    }
    case 'escape':
      return <Fragment key={key}>{(token as Tokens.Escape).text}</Fragment>;
    case 'strong':
      return <strong key={key}>{renderInline((token as Tokens.Strong).tokens, key)}</strong>;
    case 'em':
      return <em key={key}>{renderInline((token as Tokens.Em).tokens, key)}</em>;
    case 'del':
      return <del key={key}>{renderInline((token as Tokens.Del).tokens, key)}</del>;
    case 'codespan':
      return <code key={key}>{(token as Tokens.Codespan).text}</code>;
    case 'br':
      return <br key={key} />;
    case 'link': {
      const link = token as Tokens.Link;
      const content = link.tokens.length ? renderInline(link.tokens, key) : link.text;
      if (!isSafeExternalUrl(link.href)) return <Fragment key={key}>{content}</Fragment>;
      return (
        <a key={key} href={link.href} title={link.title ?? undefined} target="_blank" rel="noreferrer">
          {content}
        </a>
      );
    }
    case 'image':
      return <Fragment key={key}>{(token as Tokens.Image).text}</Fragment>;
    case 'html': {
      const raw = (token as Tokens.HTML).text.trim();
      if (!raw || HTML_COMMENT.test(raw)) return null;
      return <Fragment key={key}>{raw}</Fragment>;
    }
    default:
      return 'raw' in token && typeof token.raw === 'string' ? <Fragment key={key}>{token.raw}</Fragment> : null;
  }
}

function renderTable(table: Tokens.Table, key: string): ReactNode {
  return (
    <div key={key} className="markdown-table-wrap">
      <table>
        <thead>
          <tr>
            {table.header.map((cell, column) => (
              <th key={`${key}-h-${column}`} style={cell.align ? { textAlign: cell.align } : undefined}>
                {renderInline(cell.tokens, `${key}-h-${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={`${key}-r-${rowIndex}`}>
              {row.map((cell, column) => (
                <td key={`${key}-r-${rowIndex}-${column}`} style={cell.align ? { textAlign: cell.align } : undefined}>
                  {renderInline(cell.tokens, `${key}-r-${rowIndex}-${column}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderListItem(item: Tokens.ListItem, key: string): ReactNode {
  return (
    <li key={key}>
      {item.task && <input type="checkbox" checked={Boolean(item.checked)} disabled readOnly className="markdown-task" />}
      {renderBlocks(item.tokens, key)}
    </li>
  );
}

function renderBlock(token: Token, key: string): ReactNode {
  switch (token.type) {
    case 'space':
    case 'def':
    case 'checkbox':
      return null;
    case 'heading': {
      const heading = token as Tokens.Heading;
      const level = Math.min(6, Math.max(1, heading.depth));
      return createElement(`h${level}`, { key }, renderInline(heading.tokens, key));
    }
    case 'paragraph':
      return <p key={key}>{renderInline((token as Tokens.Paragraph).tokens, key)}</p>;
    case 'text': {
      const textToken = token as Tokens.Text;
      if (textToken.tokens?.length) return <Fragment key={key}>{renderInline(textToken.tokens, key)}</Fragment>;
      return <Fragment key={key}>{textToken.text}</Fragment>;
    }
    case 'blockquote':
      return <blockquote key={key}>{renderBlocks((token as Tokens.Blockquote).tokens, key)}</blockquote>;
    case 'list': {
      const list = token as Tokens.List;
      const items = list.items.map((item, index) => renderListItem(item, `${key}-i-${index}`));
      if (list.ordered) {
        return <ol key={key} start={typeof list.start === 'number' && list.start !== 1 ? list.start : undefined}>{items}</ol>;
      }
      return <ul key={key}>{items}</ul>;
    }
    case 'code':
      return (
        <pre key={key}>
          <code>{(token as Tokens.Code).text}</code>
        </pre>
      );
    case 'hr':
      return <hr key={key} />;
    case 'table':
      return renderTable(token as Tokens.Table, key);
    case 'html': {
      const raw = (token as Tokens.HTML).text.trim();
      if (!raw || HTML_COMMENT.test(raw)) return null;
      return <p key={key}>{raw}</p>;
    }
    default:
      return 'raw' in token && typeof token.raw === 'string' && token.raw.trim()
        ? <p key={key}>{token.raw}</p>
        : null;
  }
}

function renderBlocks(tokens: readonly Token[], keyPrefix: string): ReactNode {
  return tokens.map((token, index) => renderBlock(token, `${keyPrefix}-${index}`));
}

/** Safe React renderer for GFM Markdown without injecting raw HTML. */
export function MarkdownContent({ markdown }: { readonly markdown: string }) {
  const tokens = useMemo(() => marked.lexer(markdown, { gfm: true, breaks: false }), [markdown]);
  return <div className="markdown-body">{renderBlocks(tokens, 'md')}</div>;
}
