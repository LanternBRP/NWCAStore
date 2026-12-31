export type RankingRow = {
  rank: number; name: string; school: string; conference: string;
  weight: string; record: string; points: string; previous: string;
};
export type ColumnKey = keyof RankingRow;
export type Column = { key: ColumnKey; label: string };
export type RankingRelease = {
  id: number; division: string; ranking_type: string; season: string;
  release_date: string; week_label: string; source: string; column_labels: string;
  source_url: string; receiving_votes: string; row_count: number; file: string;
};
export type RankingDivision = { name: string; slug: string; targetSlug: string; types: string[]; starts: string };
export type RankingCatalog = {
  snapshot: string; readOnly: boolean; seasons: string[]; divisions: RankingDivision[];
  release_count: number; row_count: number; releases: RankingRelease[];
};
export type ReleaseRows = { release_id: number; rows: RankingRow[] };
export type Selection = { division: string; season: string; type: string; release: string; weight: string };

const defaultLabels: Record<ColumnKey, string> = {
  rank: "Rank", name: "", school: "School", conference: "Conference",
  weight: "Weight", record: "Record", points: "Points", previous: "Previous",
};
const keys = new Set(Object.keys(defaultLabels));
export const isIndividual = (type: string) => type.startsWith("Individual");
export const isRegional = (type: string) => type.includes("Regional");
export const kindName = (type: string) => type.replace(/^(Dual|Tournament) Team$/, "$1 Poll").replace(/\s*\[(.+)\]/, " · $1");
export const prettyDate = (value: string) => new Intl.DateTimeFormat("en-US", {
  month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
}).format(new Date(`${value}T12:00:00Z`));

export function divisionFrom(value: string | null, catalog: RankingCatalog) {
  if (!value) return undefined;
  const alias = value.toLowerCase().replace(/^\/+|\/+$/g, "");
  return catalog.divisions.find(d => d.name.toLowerCase() === alias || d.slug === alias || d.targetSlug === alias);
}

export function releasesFor(catalog: RankingCatalog, selection: Pick<Selection, "division" | "season" | "type">) {
  return catalog.releases.filter(r => r.division === selection.division && r.season === selection.season && r.ranking_type === selection.type)
    .sort((a, b) => b.release_date.localeCompare(a.release_date) || b.id - a.id);
}

export function resolveSelection(catalog: RankingCatalog, params: URLSearchParams, path = "/rankings"): Selection {
  const requested = params.get("division") || path.replace(/^\/rankings\/?/, "");
  let division = divisionFrom(requested, catalog) || catalog.divisions[0];
  const validSeason = (s: string | null): s is string => !!s && /^\d{4}-\d{2}$/.test(s);
  let season = validSeason(params.get("season")) ? params.get("season")! : catalog.seasons[0] || "2026-27";
  if (division.starts && season < division.starts) division = catalog.divisions[0];
  const availableSeasons = Array.from(new Set(catalog.releases.filter(r => r.division === division.name).map(r => r.season))).sort().reverse();
  // An explicit season remains shareable even when that division has no released table.
  if (!params.has("season") && availableSeasons.length) season = availableSeasons[0];
  const requestedType = params.get("type") || "";
  const type = division.types.includes(requestedType) ? requestedType :
    division.types.find(t => catalog.releases.some(r => r.division === division.name && r.season === season && r.ranking_type === t)) || division.types[0];
  const selection = { division: division.name, season, type, release: params.get("release") || "", weight: params.get("weight") || "" };
  const releases = releasesFor(catalog, selection);
  return { ...selection, release: releases.find(r => r.release_date === selection.release)?.release_date || releases[0]?.release_date || "" };
}

export function selectionUrl(catalog: RankingCatalog, selection: Selection, weight = selection.weight) {
  const division = catalog.divisions.find(d => d.name === selection.division);
  const params = new URLSearchParams({ division: division?.slug || selection.division, season: selection.season, type: selection.type });
  if (selection.release) params.set("release", selection.release);
  if (isIndividual(selection.type) && weight) params.set("weight", weight);
  return `/rankings?${params.toString()}`;
}

export function weightsFor(rows: RankingRow[]) {
  return Array.from(new Set(rows.map(r => r.weight).filter(Boolean))).sort((a, b) =>
    (parseFloat(a) || 0) - (parseFloat(b) || 0) || a.localeCompare(b, undefined, { numeric: true }));
}

export function filterRows(rows: RankingRow[], type: string, weight: string, search: string) {
  const q = search.trim().toLowerCase();
  return rows.filter(row => (!isIndividual(type) || !weight || row.weight === weight) &&
    (!q || `${row.name} ${row.school} ${row.conference}`.toLowerCase().includes(q)))
    .sort((a, b) => (isRegional(type) ? a.conference.localeCompare(b.conference, undefined, { numeric: true }) : 0) || a.rank - b.rank);
}

export function columnsFor(release: RankingRelease, rows: RankingRow[], weight = ""): Column[] {
  let parsed: Record<string, unknown> = {};
  try { const value: unknown = JSON.parse(release.column_labels || "{}"); if (value && typeof value === "object" && !Array.isArray(value)) parsed = value as Record<string, unknown>; } catch { /* Legacy metadata can be empty. */ }
  let columns: Column[] = [];
  if (Array.isArray(parsed.columns)) {
    const seen = new Set<string>();
    for (const candidate of parsed.columns) {
      if (!candidate || typeof candidate !== "object") continue;
      const { key, label } = candidate as Record<string, unknown>;
      if (typeof key === "string" && keys.has(key) && typeof label === "string" && !seen.has(key)) {
        columns.push({ key: key as ColumnKey, label }); seen.add(key);
      }
    }
  }
  if (!columns.length) {
    const order: ColumnKey[] = isIndividual(release.ranking_type) ? ["rank", "name", "school", "record", "previous"] : ["rank", "name", "conference", "points", "previous"];
    columns = order.map(key => ({ key, label: typeof parsed[key] === "string" && parsed[key] ? parsed[key] as string : defaultLabels[key] || (isIndividual(release.ranking_type) ? "Athlete" : "Team") }));
  }
  const relevant = rows.filter(r => !isIndividual(release.ranking_type) || !weight || r.weight === weight);
  return columns.filter(c => c.key === "rank" || c.key === "name" || relevant.some(r => String(r[c.key] ?? "").trim()));
}

export function rankLabel(row: RankingRow, allRows: RankingRow[], regional: boolean) {
  if (row.rank >= 99) return "HM";
  const tie = allRows.some(other => other !== row && other.rank === row.rank && other.weight === row.weight && (!regional || other.conference === row.conference));
  return tie ? `T-${row.rank}` : String(row.rank);
}

export function movement(row: RankingRow) {
  if (!/^[1-9]\d*$/.test(row.previous) || row.rank >= 99) return null;
  return Number(row.previous) - row.rank;
}

export function pollChanges(now: RankingRow[], before: RankingRow[]) {
  const key = (name: string) => name.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const current = new Set(now.map(r => key(r.name)));
  const previous = new Set(before.map(r => key(r.name)));
  const label = (row: RankingRow) => row.name.replace(/\s*\(\d+\)\s*$/, "").trim();
  return { added: now.filter(r => !previous.has(key(r.name))).map(label), dropped: before.filter(r => !current.has(key(r.name))).map(label) };
}

export function pollNames(releases: RankingRelease[]) {
  const names = new Map<number, string>(); let n = 0;
  for (const release of [...releases].sort((a, b) => a.release_date.localeCompare(b.release_date) || a.id - b.id)) {
    names.set(release.id, /pre-?season/i.test(release.week_label) ? "Preseason" : /\bfinal\b/i.test(release.week_label) ? "Final" : `Poll ${++n}`);
  }
  return names;
}

export function exportRows(rows: RankingRow[], type: string, displayed: RankingRow[]) {
  if (!isIndividual(type)) return displayed;
  return [...rows].sort((a, b) => (parseFloat(a.weight) || 0) - (parseFloat(b.weight) || 0) ||
    (isRegional(type) ? a.conference.localeCompare(b.conference, undefined, { numeric: true }) : 0) || a.rank - b.rank);
}

export function plainText(release: RankingRelease, rows: RankingRow[], url: string) {
  const text = [`${release.division} Wrestling: ${release.source}`, `${kindName(release.ranking_type)} Rankings`,
    `Released ${prettyDate(release.release_date)}${release.week_label ? ` · ${release.week_label}` : ""}`, `Full rankings: ${url}`, ""];
  if (isIndividual(release.ranking_type)) {
    for (const weight of weightsFor(rows)) {
      const group = rows.filter(r => r.weight === weight);
      text.push(`${weight} lbs`);
      const regions = isRegional(release.ranking_type) ? Array.from(new Set(group.map(r => r.conference))) : [""];
      for (const region of regions) text.push(`${region ? `${region}: ` : ""}${group.filter(r => !isRegional(release.ranking_type) || r.conference === region).map(r => `${rankLabel(r, rows, isRegional(release.ranking_type))}. ${r.name}, ${r.school}`).join("; ")}`);
      text.push("");
    }
  } else {
    for (const row of rows) text.push(`${rankLabel(row, rows, false)}. ${row.name}${row.points ? ` (${row.points})` : ""}${row.previous ? `, previous: ${row.previous}` : ""}`);
  }
  if (release.receiving_votes) text.push("", `Receiving votes: ${release.receiving_votes}`);
  return text.join("\r\n").trim() + "\r\n";
}
