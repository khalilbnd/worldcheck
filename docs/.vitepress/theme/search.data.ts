// Build-time search index: one record per page and one per h2/h3 section.
// It is built from the rendered HTML, so section anchors are exactly the ids
// VitePress gives the headings, and code stays searchable (identifiers, flags,
// error codes). The theme imports this module only when search is first used.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContentLoader } from 'vitepress';
import { sidebar } from '../sidebar';
import type { SearchRecord } from './types';

declare const data: SearchRecord[];
export { data };

const MAX_TEXT = 3000;
const HEADING = /<h([1-3])\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g;
const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ZeroWidthSpace: '',
};

function decode(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, name: string) => {
    if (name.startsWith('#')) {
      const code =
        name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code === 0x200b ? '' : String.fromCodePoint(code);
    }
    return ENTITIES[name] ?? entity;
  });
}

function toText(html: string): string {
  return decode(
    html
      .replace(/<a class="header-anchor"[\s\S]*?<\/a>/g, '')
      .replace(/<span class="lang">[\s\S]*?<\/span>/g, ' ')
      .replace(/<button[\s\S]*?<\/button>/g, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/** Plain text of Markdown pulled in with <!--@include: path{from,}-->. */
function includedText(src: string, pageFile: string): string {
  const out: string[] = [];
  for (const m of src.matchAll(/<!--\s*@include:\s*([^\s{]+)(?:\{(\d*),(\d*)\})?\s*-->/g)) {
    const [, path = '', from, to] = m;
    try {
      const lines = readFileSync(resolve(dirname(pageFile), path), 'utf8').split(/\r?\n/);
      const start = from ? Number(from) - 1 : 0;
      const end = to ? Number(to) : lines.length;
      out.push(
        lines
          .slice(start, end)
          .join(' ')
          .replace(/[#*_`>|[\]()]/g, ' '),
      );
    } catch {
      // A missing include fails the site build itself; nothing to add here.
    }
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

const groupByLink = new Map<string, string>();
for (const group of sidebar) {
  for (const item of group.items) groupByLink.set(item.link, group.text);
}

/** The docs folder (this file is in docs/.vitepress/theme). */
const srcDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default createContentLoader('**/*.md', {
  render: true,
  includeSrc: true,
  transform(pages): SearchRecord[] {
    const records: SearchRecord[] = [];
    for (const page of pages) {
      const url = page.url.replace(/\/(README|index)$/, '/');
      const group = groupByLink.get(url);
      // Only pages in the navigation are searchable (not the home page or drafts).
      if (group === undefined || page.html === undefined) continue;

      const html = page.html;
      let title = typeof page.frontmatter['title'] === 'string' ? page.frontmatter['title'] : '';
      let heading: { id: string; text: string } | null = null;
      let last = 0;
      const sections: { heading: { id: string; text: string } | null; text: string }[] = [];

      for (const m of html.matchAll(HEADING)) {
        const [whole, level, id = '', inner = ''] = m;
        sections.push({ heading, text: toText(html.slice(last, m.index)) });
        last = m.index + whole.length;
        if (level === '1') {
          if (title === '') title = toText(inner);
          heading = null;
        } else {
          heading = { id, text: toText(inner) };
        }
      }
      sections.push({ heading, text: toText(html.slice(last)) });

      const pageFile = resolve(srcDir, `.${url.endsWith('/') ? `${url}index` : url}.md`);
      const extra =
        page.src?.includes('@include:') === true ? includedText(page.src, pageFile) : '';

      // Text before the first h2 (and any included file) belongs to the page record.
      const intro = sections
        .filter((s) => s.heading === null)
        .map((s) => s.text)
        .concat(extra)
        .join(' ')
        .trim();
      records.push({ title, heading: null, url, group, text: intro.slice(0, MAX_TEXT) });

      for (const section of sections) {
        if (section.heading === null) continue;
        records.push({
          title,
          heading: section.heading.text,
          url: `${url}#${section.heading.id}`,
          group,
          text: section.text.slice(0, MAX_TEXT),
        });
      }
    }
    return records;
  },
});
