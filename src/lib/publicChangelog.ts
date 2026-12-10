/**
 * Public changelog single source of truth (PRM-157).
 *
 * The `/changelog` page renders admin-published entries merged with the
 * auto-generated deploy-log entries (`PUBLIC_CHANGELOG_ENTRIES`), deduped by
 * `version`/`sourceSha` (admin wins). The workspace footer counter MUST use
 * this same builder: counting only `adminState.changelogs` returned 0 for
 * every normal user (default state ships zero admin entries) while the page
 * itself showed dozens of releases.
 */
import { PUBLIC_CHANGELOG_ENTRIES } from './changelogData.generated';
import type { ChangelogEntry } from '../types/admin';

export interface PublicChangelogItem {
  id: string;
  version: string;
  releaseDate: string;
  titleVi: string;
  titleEn: string;
  changesVi: string[];
  changesEn: string[];
  auto: boolean;
}

export function buildPublicChangelogItems(entries: ChangelogEntry[]): PublicChangelogItem[] {
  const adminPublished: PublicChangelogItem[] = entries
    .filter((e) => e.status === 'published')
    .map((e) => ({
      id: e.id,
      version: e.version,
      releaseDate: e.releaseDate,
      titleVi: e.titleVi ?? e.title,
      titleEn: e.titleEn ?? e.title,
      changesVi: e.changesVi ?? e.changes,
      changesEn: e.changesEn ?? e.changes,
      auto: e.source === 'auto',
    }));
  const adminVersions = new Set(adminPublished.map((i) => i.version));
  const adminSourceShas = new Set(
    entries.filter((e) => e.sourceSha).map((e) => e.sourceSha as string),
  );
  const autoItems: PublicChangelogItem[] = PUBLIC_CHANGELOG_ENTRIES.filter(
    (e) => !adminVersions.has(e.version) && !adminSourceShas.has(e.sourceSha),
  ).map((e) => ({
    id: e.id,
    version: e.version,
    releaseDate: e.releaseDate,
    titleVi: e.titleVi,
    titleEn: e.titleEn,
    changesVi: e.changesVi,
    changesEn: e.changesEn,
    auto: true,
  }));
  return [...adminPublished, ...autoItems].sort(
    (a, b) => b.releaseDate.localeCompare(a.releaseDate) || b.version.localeCompare(a.version),
  );
}

export function countPublicChangelogEntries(entries: ChangelogEntry[]): number {
  return buildPublicChangelogItems(entries).length;
}
