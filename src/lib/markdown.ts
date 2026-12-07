// A small, safe Markdown subset for admin-written text:
// paragraphs, line breaks, **bold**, *italic*, [links](https://…), "- " lists, "## " headings.
// All HTML is escaped first, so nothing typed in the admin can inject scripts.

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function safeHref(href: string) {
  const h = href.trim();
  if (/^(https?:|mailto:|tel:|\/|#)/i.test(h)) return h;
  return '#';
}

function inline(s: string) {
  let out = esc(s);
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, text, href) => {
    const url = safeHref(href.replace(/&amp;/g, '&'));
    const ext = /^https?:/i.test(url);
    return `<a href="${esc(url)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  return out;
}

export function renderMarkdown(md: string) {
  const blocks = (md || '').replace(/\r\n/g, '\n').split(/\n{2,}/);
  return blocks
    .map((b) => {
      const lines = b.split('\n');
      if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*]\s+/, ''))}</li>`).join('')}</ul>`;
      }
      const h = b.match(/^(#{2,3})\s+(.*)$/);
      if (h) return h[1].length === 2 ? `<h3>${inline(h[2])}</h3>` : `<h4>${inline(h[2])}</h4>`;
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    })
    .join('');
}
