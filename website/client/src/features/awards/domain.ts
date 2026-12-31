export const PAGE_SIZE = 250;
export type SortKey = "year" | "name" | "school" | "state" | "level" | "place";
export type Filters = { q: string; year: string; state: string; level: string; sort: SortKey; dir: "asc" | "desc"; page: number };
export type Winner = { id: number; awardId: number; year: string; sortYear: number; name: string; school: string; state: string; section: string; level: string; role: string; place: string; personSlug: string; schoolSlug: string; schoolLogo: string };
export type Award = { id: number; divisionKey: string; key: string; name: string; category: string; placeLabel: string; sortOrder: number; winnerCount: number; firstYear: number | null; lastYear: number | null; years: string[]; states: string[]; levels: string[]; columns: Record<"place" | "school" | "state" | "section" | "level" | "role", boolean> };
export type Division = { key: string; name: string; sortOrder: number; awardCount: number; winnerCount: number };
export type Catalog = { sourceDate: string; readOnly: true; detailsPolicy: string; counts: { divisions: number; awards: number; winners: number; people: number; schools: number; missingLogoReferences: number }; divisions: Division[]; awards: Award[] };
export type AwardShard = { awardId: number; rows: Winner[] };
export type HonorRow = Pick<Winner, "awardId" | "year" | "sortYear" | "name" | "school" | "level" | "role">;
export type Honor = { name: string; rows: HonorRow[] };
export type HonorsBucket = Record<string, Honor>;
export type SearchRow = [awardId: number, year: string, sortYear: number, name: string, school: string];
export type ArchiveRoute = { kind: "browse"; division?: string; award?: string; year?: string } | { kind: "search" } | { kind: "people" | "schools"; slug: string } | { kind: "missing" };

export function normalizeDivision(key: string): string {
  const aliases: Record<string, string> = { "cccaa-men": "3c2a-men", "cccaa-women": "3c2a-women", "ncaa-d1-men": "d1-men", "ncaa-d2-men": "d2-men", "ncaa-d3-men": "d3-men" };
  return aliases[key] || key;
}
export function parseArchiveRoute(pathname: string): ArchiveRoute {
  try {
    const parts = pathname.replace(/\/+$/, "").split("/").filter(Boolean).map(decodeURIComponent);
    if (parts.shift() !== "awards") return { kind: "missing" };
    if (!parts.length) return { kind: "browse" };
    if (parts[0] === "search") return parts.length === 1 ? { kind: "search" } : { kind: "missing" };
    if (parts[0] === "people" || parts[0] === "schools") return parts.length === 2 ? { kind: parts[0], slug: parts[1] } : { kind: "missing" };
    if (parts.length > 3) return { kind: "missing" };
    return { kind: "browse", division: normalizeDivision(parts[0]), award: parts[1], year: parts[2] };
  } catch { return { kind: "missing" }; }
}
export function awardHref(award: Pick<Award, "divisionKey" | "key">, year?: string): string {
  return `/awards/${encodeURIComponent(normalizeDivision(award.divisionKey))}/${encodeURIComponent(award.key)}${year ? "/" + encodeURIComponent(year) : ""}`;
}
export function profileBucket(slug: string): string { return /^[a-z0-9]/i.test(slug) ? slug[0].toLowerCase() : "_"; }
export function readFilters(search: string, lockedYear?: string): Filters {
  const q = new URLSearchParams(search);
  const sort = q.get("sort") || "year";
  const page = Number(q.get("page"));
  return { q: q.get("q") || "", year: lockedYear ?? (q.get("year") || "all"), state: q.get("state") || "", level: q.get("level") || "", sort: ["year", "name", "school", "state", "level", "place"].includes(sort) ? sort as SortKey : "year", dir: q.get("dir") === "asc" ? "asc" : "desc", page: Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1 };
}
// SQLite LIKE's default case folding is ASCII-only. Strip wildcard characters as the source does.
export const searchFold = (text: string): string => text.replace(/[A-Z]/g, c => c.toLowerCase());
const compare = (a: string | number, b: string | number) => a < b ? -1 : a > b ? 1 : 0;
const placeNumber = (place: string) => Number.parseInt(place, 10) || 0;
export function queryWinners(rows: Winner[], filters: Filters, award: Pick<Award, "placeLabel">) {
  const terms = filters.q.split(/\s+/).filter(Boolean).slice(0, 5).map(t => searchFold(t.replace(/[%_]/g, "")));
  const filtered = rows.filter(row => (!filters.year || filters.year === "all" || row.year === filters.year)
    && (!filters.state || row.state === filters.state) && (!filters.level || row.level === filters.level)
    && terms.every(term => [row.name, row.school, row.state, row.year].some(value => searchFold(value).includes(term))));
  const value = (r: Winner) => filters.sort === "year" ? r.sortYear : filters.sort === "place" ? placeNumber(r.place) : r[filters.sort];
  filtered.sort((a, b) => (filters.dir === "asc" ? 1 : -1) * compare(value(a), value(b))
    || compare(b.sortYear, a.sortYear)
    || (award.placeLabel === "Rank" ? compare(a.place === "" ? 999999 : placeNumber(a.place), b.place === "" ? 999999 : placeNumber(b.place)) : 0)
    || compare(a.state, b.state) || compare(a.name, b.name) || compare(a.id, b.id));
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, filters.page));
  return { rows: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total, pages, page, filtered };
}
export function searchArchive(rows: SearchRow[], query: string) {
  const term = searchFold(query.trim().replace(/[%_]/g, ""));
  if (query.trim().length < 2) return { rows: [], total: 0 };
  const matches = rows.filter(row => [row[1], row[3], row[4]].some(value => searchFold(value).includes(term)));
  return { rows: matches.slice(0, 200), total: matches.length };
}
export const canLinkPerson = (award: Pick<Award, "category">): boolean => !["scholar", "team", "service"].includes(award.category);
export function csvRows(rows: Winner[]): string[][] {
  return rows.slice(0, 50000).map(r => [r.year, r.place, r.name, r.school, r.state, r.level, r.section, r.role, ""]);
}
export const CSV_COLUMNS = ["Year", "Place", "Name", "School", "State", "Level", "Section", "Role", "Details"];
