import type { Bout, Catalog, EventTeam, HistoryYear, TeamRanking } from "./types";

export const views = ["overview", "teams", "schedule", "brackets", "archives", "bracket-archive", "program", "watch", "store", "clear-bag", "media", "news"] as const;
export type DualsView = typeof views[number];
export function parseView(value: string | null): DualsView {
  return views.includes(value as DualsView) ? value as DualsView : "overview";
}
export function dualsHref(view: string, values: Record<string, string | number | undefined> = {}) {
  const params = new URLSearchParams({ view });
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  });
  return `/duals?${params.toString()}`;
}
export function eventTeams(catalog: Catalog): EventTeam[] {
  return catalog.divisions.flatMap(division => (catalog.teams[division.id] || []).map(team => ({
    ...team, division, ranking: catalog.rankings.divisions[division.id]?.teams[team.slug],
  })));
}
export function rankingLabel(ranking?: TeamRanking): string {
  return ranking?.rank ? `#${ranking.rank}` : ranking?.rv !== undefined ? "RV" : "Not ranked in snapshot";
}
export function filterTeams(teams: EventTeam[], division = "all", query = "", sort = "rank"): EventTeam[] {
  const needle = query.trim().toLocaleLowerCase();
  const filtered = teams.filter(team => (division === "all" || team.division.id === division) &&
    (!needle || [team.name, team.coach, team.city, team.conference, team.mascot].some(value => value.toLocaleLowerCase().includes(needle))));
  return filtered.sort((a, b) => {
    if (sort === "rank") {
      const position = (r?: TeamRanking) => r?.rank || (r?.rv !== undefined ? 1000 : 2000);
      const delta = position(a.ranking) - position(b.ranking);
      if (delta) return delta;
    }
    return a.name.localeCompare(b.name) || a.division.name.localeCompare(b.division.name);
  });
}
export function historyRows(years: HistoryYear[], year = "all", division = "all") {
  return years.filter(y => year === "all" || String(y.year) === year)
    .flatMap(y => y.divisions.filter(d => division === "all" || d.division === division)
      .flatMap(d => d.places.map((team, i) => ({ year: y.year, division: d.division, place: i + 1, team, source: y.source }))));
}
export function titleCounts(years: HistoryYear[], division = "all") {
  const tally = new Map<string, number>();
  years.forEach(y => y.divisions.filter(d => division === "all" || d.division === division).forEach(d => {
    if (d.places[0]) tally.set(d.places[0], (tally.get(d.places[0]) || 0) + 1);
  }));
  return Array.from(tally).map(([team, titles]) => ({ team, titles })).sort((a, b) => b.titles - a.titles || a.team.localeCompare(b.team));
}
export function groupRounds(bouts: Bout[]): { round: string; bouts: Bout[] }[] {
  const groups = new Map<string, Bout[]>();
  bouts.forEach(bout => groups.set(bout.r, [...(groups.get(bout.r) || []), bout]));
  return Array.from(groups).map(([round, matches]) => ({ round, bouts: matches }));
}
export function winnerName(bout: Bout): string {
  // The public source winner flag is authoritative, including ties/forfeits.
  return (bout.w === "t" ? bout.t.n : bout.w === "b" ? bout.b.n : undefined) || "Not recorded";
}
export function centralDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(new Date(value));
}
