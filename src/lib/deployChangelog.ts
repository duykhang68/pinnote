import type { ChangelogEntry } from '../types/admin';

/**
 * Parses the real deploy log written by `scripts/update-changelog.mjs`
 * (`changelog.md` -> served as `/changelog.md`). This is the only public
 * changelog source that reflects actual production sessions; no seeded
 * AI-Studio-era releases are used.
 */
export function parseDeployChangelog(markdown: string, limit = 24): ChangelogEntry[] {
  const startMarker = '<!-- ENTRIES:START -->';
  const endMarker = '<!-- ENTRIES:END -->';
  const start = markdown.indexOf(startMarker);
  const end = markdown.indexOf(endMarker);
  if (start < 0 || end <= start) return [];

  const block = markdown.slice(start + startMarker.length, end);
  const headingRe = /^## \[([^\]]+)\] — (.+)$/gm;
  const heads: Array<{ index: number; version: string; title: string }> = [];
  for (const match of block.matchAll(headingRe)) {
    heads.push({
      index: match.index ?? 0,
      version: match[1].trim(),
      title: match[2].trim(),
    });
  }

  const entries: ChangelogEntry[] = [];
  for (let i = 0; i < heads.length && entries.length < limit; i += 1) {
    const head = heads[i];
    const bodyEnd = i + 1 < heads.length ? heads[i + 1].index : block.length;
    const body = block.slice(head.index, bodyEnd);

    const marker = body.match(
      /<!-- deploy-entry sha=([0-9a-f]{40}) version=([^\s]+) run=(\d+) -->/
    );
    const date =
      body.match(/\*\*Thời điểm (?:bắt đầu phiên|ghi nhận)[^:]*:\*\* (\d{4}-\d{2}-\d{2})/)?.[1] ??
      body.match(/(\d{4}-\d{2}-\d{2}) \d{2}:\d{2}:\d{2} GMT\+7/)?.[1] ??
      '';

    const changes: string[] = [];
    const commitSection = body.split('### Commit trong phiên')[1]?.split('###')[0] ?? '';
    for (const commit of commitSection.matchAll(
      /^- `([0-9a-f]{7,40})`(?: \(([^)]+)\))? (.+)$/gm
    )) {
      const sha = commit[1].slice(0, 7);
      const scope = commit[2] ? `(${commit[2]}) ` : '';
      changes.push(`${sha} · ${scope}${commit[3].trim()}`);
    }
    if (changes.length === 0) {
      changes.push(`Deploy ${marker ? marker[1].slice(0, 7) : head.version} · ${head.title}`);
    }

    const id = marker ? `deploy-${marker[1]}-${marker[3]}` : `deploy-${head.version}`;
    entries.push({
      id,
      version: head.version,
      releaseDate: date,
      title: head.title,
      changes,
      status: 'published',
      createdAt: `${date || '1970-01-01'}T00:00:00.000Z`,
      publishedAt: `${date || '1970-01-01'}T00:00:00.000Z`,
    });
  }

  return entries;
}

export async function fetchDeployChangelog(limit = 24): Promise<ChangelogEntry[]> {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const response = await fetch(`${base}/changelog.md`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`changelog.md ${response.status}`);
  return parseDeployChangelog(await response.text(), limit);
}
