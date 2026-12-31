export type DivisionId = "d1m" | "d2m" | "d3m" | "ncw" | "d3w" | "naiam" | "naiaw";
export interface Division {
  id: DivisionId; name: string; short: string; gender: string; photo: string;
  opcUrl: string; bracketUrl: string; individualRankings?: boolean;
  bracket: { type: string; note: string; seeded?: number };
}
export interface Team {
  name: string; slug: string; logo: string; conference: string; coach: string;
  city: string; coachYears: number; mascot: string; assistants: string[];
  founded: string; finish2026: string; duals2026: string;
}
export interface Wrestler { weight: string; name: string; nat?: number; reg?: number; region?: string }
export interface TeamRanking {
  rank?: number; rv?: number; record?: string; points?: string;
  previous?: string; firstPlace?: number; wrestlers: Wrestler[];
}
export interface Release { source: string; type: string; week: string; date: string; url: string }
export interface DivisionRankings {
  source: string; team?: Release; national?: Release; regional?: Release;
  teams: Record<string, TeamRanking>;
}
export interface Schedule {
  weighIns: { day: string; time: string; detail: string }[];
  days: { day: string; rows: { time: string; round: string; mats: string }[] }[];
  notes: string[];
}
export interface HistoryYear {
  year: number; source: string; divisions: { division: string; places: string[] }[];
}
export interface Sponsor { name: string; logo: string; url: string }
export interface Catalog {
  sourceDate: string; readOnly: boolean;
  event: { name: string; year: number; start: string; datesLabel: string; venue: string;
    city: string; host: string; watchAllLabel: string; watchAllUrl: string; ticketsUrl: string; storeUrl: string };
  divisions: Division[]; teams: Record<DivisionId, Team[]>; schedule: Record<DivisionId, Schedule>;
  rankings: { updated: string; season: string; divisions: Record<DivisionId, DivisionRankings> };
  history: { years: HistoryYear[] };
  sponsors: Record<string, Sponsor[]>;
  recaps: { year: number; venue: string; headline: string; photo: string; recapUrl: string;
    champions: { division: string; team: string }[] }[];
  program: { welcome: { title: string; paragraphs: string[]; signers: { name: string; title: string }[] };
    advertisers: { sponsor: string; url: string }[] };
  clearBag: { summary: string; allowed: string[]; notAllowed: string[]; note: string };
  releaseCalendar: { division: DivisionId; at: string }[];
  currentBrackets: { available: false; reason: string };
  photos: { asset: string; division: DivisionId }[]; photoCredit: string;
}
export interface EventTeam extends Team { division: Division; ranking?: TeamRanking }
export interface ArchiveTeam { n?: string; s?: string }
export interface Bout {
  m: number; r: string; p: number; ts: string; bs: string; w: string;
  t: ArchiveTeam; b: ArchiveTeam;
}
export interface ArchiveBracket { label: string; flo?: string; bouts: Bout[] }
export interface ArchiveDivision { id: string; name: string; places: string[]; brackets: ArchiveBracket[] }
export interface ArchiveYear { year: number; venue: string; divisions: ArchiveDivision[] }
export interface BracketArchive { sourceDate: string; years: ArchiveYear[] }
