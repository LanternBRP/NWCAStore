/** Shared public snapshot for the homepage and inline division rankings. */
import importedSummary from "./migratedRankingsSummary.json";

export interface TeamRanking {
  rank: number;
  trend: "up" | "down" | "steady" | "new";
  trendAmount?: number;
  institution: string;
  points: number | string;
  lastRank?: number;
}

export interface IndividualRanking {
  weightClass: string;
  name: string;
  school: string;
}

export interface DivisionData {
  id: string;
  label: string;
  shortLabel: string;
  gender: "men" | "women" | "both";
  lastUpdated: string;
  pollDate: string;
  season: string;
  description: string;
  teams: TeamRanking[];
  topRankedIndividuals: IndividualRanking[];
  receivingVotes: string[];
  sourceUrl?: string;
  cmsNote?: string;
  href: string;
  rankingType?: string;
}

export const RANKINGS_SNAPSHOT = importedSummary.snapshot;

export const RANKINGS_DATA: DivisionData[] = importedSummary.divisions.map((division) => ({
  id: division.id,
  label: division.label,
  shortLabel: division.shortLabel,
  gender: division.gender === "women" ? "women" : division.gender === "men" ? "men" : "both",
  lastUpdated: division.lastUpdated,
  pollDate: division.pollDate,
  season: division.season,
  description: division.description,
  teams: division.teams.map((team): TeamRanking => ({
    rank: team.rank,
    institution: team.institution,
    points: team.points,
    lastRank: team.lastRank ?? undefined,
    trend: team.trend === "up" || team.trend === "down" || team.trend === "steady" ? team.trend : "new",
    trendAmount: team.trendAmount ?? undefined,
  })),
  topRankedIndividuals: division.topRankedIndividuals,
  receivingVotes: division.receivingVotes ? [division.receivingVotes] : [],
  sourceUrl: division.sourceUrl || undefined,
  href: division.href,
  rankingType: division.teamRelease?.ranking_type,
}));

export function getDivisionRankings(divisionId: string): DivisionData | undefined {
  return RANKINGS_DATA.find((division) => division.id === divisionId);
}

export function getTopTeams(divisionId: string, count = 5): TeamRanking[] {
  return getDivisionRankings(divisionId)?.teams.slice(0, count) ?? [];
}

export const HOME_RANKING_TABS = RANKINGS_DATA.filter((division) => division.teams.length > 0).map((division) => ({
  id: division.id,
  label: division.shortLabel,
}));
