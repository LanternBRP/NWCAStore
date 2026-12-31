import { STATE_DATA, type StateData } from "../../data/stateWrestlingData";

export type Gender = "b" | "g";
export type ContactTuple = ["B" | "G" | "BG", string, string];
export type Organization = [string, string, string];
export interface Profile { b: string; g: string; c: ContactTuple[]; o: Organization[]; tb?: string; tg?: string }
export interface Trends { years: number[]; note: string; nf: string[]; s: Record<string, Record<Gender, (number | null)[]>> }
export interface Catalog { snapshotDate: string; profiles: Record<string, Profile>; trends: Trends; college: Record<string, Partial<Record<Division, number>>> }
export const DIVISIONS = { D1: "Division I", D2: "Division II", D3: "Division III", NAIA: "NAIA", NJCAA: "NJCAA", CCCAA: "3C2A" };
export type Division = keyof typeof DIVISIONS;
export type Layer = "all" | "gaps" | "b" | "g" | "sanctioned" | "champ";
export type CoverageFilter = "all" | "both" | "gap" | "no-profile";
export interface RouteState { st: string; view: "map" | "dir"; layer: Layer; q: string; coverage: CoverageFilter }
export const STATES = [...STATE_DATA].sort((a, b) => a.name.localeCompare(b.name));
export const DEFAULT_ROUTE: RouteState = { st: "", view: "map", layer: "all", q: "", coverage: "all" };
export const NATIONAL = [
  ["NFHS Wrestling Liaison: Elliot Hopkins", "mailto:ehopkins@nfhs.org"],
  ["AAU Wrestling District Directors", "https://aausports.org/wrestling/districts"],
  ["Beat the Streets Accredited Chapters", "https://beatthestreets.org/accredited-programs/"],
  ["National Wrestling Hall of Fame State Chapters", "https://nwhof.org"],
  ["United States Wrestling Foundation", "https://uswrestlingfoundation.org"],
  ["USA Wrestling: find a club or state association", "https://www.themat.com/membership/athletes/find-a-club"],
  ["Wrestlers In Business Network", "https://www.wrestlersinbusiness.org/join"],
] as const;

export function parseRoute(hash: string, search = ""): RouteState {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const query = new URLSearchParams(search);
  const st = (params.get("st") || query.get("state") || "").toUpperCase();
  const layer = params.get("layer");
  const coverage = params.get("coverage");
  return {
    st: STATES.some(state => state.abbr === st) ? st : "",
    view: params.get("view") === "dir" ? "dir" : "map",
    layer: ["gaps", "b", "g", "sanctioned", "champ"].includes(layer || "") ? layer as Layer : "all",
    q: (params.get("q") || "").slice(0, 300),
    coverage: ["both", "gap", "no-profile"].includes(coverage || "") ? coverage as CoverageFilter : "all",
  };
}

export function serializeRoute(route: RouteState): string {
  const params = new URLSearchParams();
  if (route.st) params.set("st", route.st);
  if (route.view === "dir") params.set("view", "dir");
  if (route.layer !== "all") params.set("layer", route.layer);
  if (route.q.trim()) params.set("q", route.q.trim());
  if (route.coverage !== "all") params.set("coverage", route.coverage);
  return params.size ? `#${params}` : "";
}

/** Only intentionally public external HTTP(S) destinations, never a legacy app. */
export function safeUrl(value: string | undefined): string {
  if (!value || value.startsWith("/") || /[\u0000-\u0020\\]/.test(value)) return "";
  try {
    const normalized = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
    const url = new URL(normalized);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return "";
    if (["workers.dev", "pages.dev"].some(suffix => url.hostname === suffix || url.hostname.endsWith(`.${suffix}`))) return "";
    return url.href;
  } catch { return ""; }
}

export function emailHref(email: string): string {
  return /^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(email) ? `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}` : "";
}
export function phoneHref(phone: string): string { const digits = phone.replace(/[^\d+]/g, ""); return /\d{7}/.test(digits) ? `tel:${digits}` : ""; }
export function formatPhone(phone: string): string { return /^\d{10}$/.test(phone) ? `(${phone.slice(0, 3)}) ${phone.slice(3, 6)}-${phone.slice(6)}` : phone; }
export interface Representative { name: string; emails: string[] }
export function representatives(profile: Profile | undefined): Record<Gender, Representative[]> {
  const result: Record<Gender, Representative[]> = { b: [], g: [] };
  for (const [role, name, email] of profile?.c || []) {
    for (const gender of ["b", "g"] as const) {
      if (!role.includes(gender.toUpperCase())) continue;
      let person = result[gender].find(item => item.name === name);
      if (!person) { person = { name, emails: [] }; result[gender].push(person); }
      if (email && !person.emails.includes(email)) person.emails.push(email);
    }
  }
  return result;
}
export function coverage(profile: Profile | undefined): number { const reps = representatives(profile); return Number(reps.b.length > 0) + Number(reps.g.length > 0); }
export function organizations(profile: Profile | undefined) { return { associations: (profile?.o || []).filter(org => !/coach/i.test(org[0])), coaches: (profile?.o || []).filter(org => /coach/i.test(org[0])) }; }
export function filterStates(catalog: Catalog, query: string, filter: CoverageFilter = "all"): StateData[] {
  const q = query.trim().toLocaleLowerCase();
  return STATES.filter(state => {
    const profile = catalog.profiles[state.name];
    if (filter === "both" && (!profile || coverage(profile) !== 2)) return false;
    if (filter === "gap" && (!profile || coverage(profile) === 2)) return false;
    if (filter === "no-profile" && profile) return false;
    const text = [state.name, state.abbr, ...(profile?.c.map(c => c[1]) || []), ...(profile?.o.map(o => o[0]) || [])].join(" ").toLocaleLowerCase();
    return !q || text.includes(q);
  });
}
export function coverageSummary(catalog: Catalog) {
  const profiles = Object.values(catalog.profiles);
  return {
    states: profiles.length,
    representatives: profiles.reduce((n, profile) => n + new Set(profile.c.map(c => c[1])).size, 0),
    gaps: profiles.filter(profile => coverage(profile) < 2).length,
  };
}
export function latestPositive(values: (number | null)[], years: number[]) {
  for (let i = values.length - 1; i >= 0; i--) if ((values[i] ?? 0) > 0 && years[i] !== undefined) return { value: values[i] as number, year: years[i] };
  return null;
}
export function trendSummary(values: (number | null)[], years: number[]) {
  const latest = latestPositive(values, years);
  const firstIndex = values.findIndex(value => (value ?? 0) > 0);
  if (!latest || firstIndex < 0) return null;
  const first = { value: values[firstIndex] as number, year: years[firstIndex] };
  const peakIndex = values.reduce<number>((best, value, i) => (value ?? 0) > (values[best] ?? 0) ? i : best, firstIndex);
  const change = latest.value - first.value;
  return { first, latest, peak: { value: values[peakIndex] as number, year: years[peakIndex] }, change, percent: first.value >= 100 ? Math.round(change / first.value * 100) : null };
}
/** New M after each missing season prevents chart interpolation over gaps. */
export function trendPath(values: (number | null)[], x: (index: number) => number, y: (value: number) => number): string {
  let pen = false;
  return values.map((value, i) => {
    if (value === null || value <= 0) { pen = false; return ""; }
    const part = `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(value).toFixed(1)}`;
    pen = true;
    return part;
  }).filter(Boolean).join(" ");
}
export const CSV_COLUMNS = ["State", "Boys state rep", "Boys rep email", "Girls state rep", "Girls rep email", "State association", "Association phone", "Association website", "Coaches association", "Coaches association website", "Boys participation trend", "Girls participation trend"];
/** State selection does not narrow CSV: match original search-based public export. */
export function csvRows(catalog: Catalog, states: StateData[]): string[][] {
  return states.filter(state => catalog.profiles[state.name]).map(state => {
    const profile = catalog.profiles[state.name];
    const reps = representatives(profile), orgs = organizations(profile);
    const association = orgs.associations[0], coach = orgs.coaches[0];
    return [state.name, reps.b.map(p => p.name).join("; "), reps.b.flatMap(p => p.emails).join("; "), reps.g.map(p => p.name).join("; "), reps.g.flatMap(p => p.emails).join("; "), association?.[0] || "", association?.[1] || "", safeUrl(association?.[2]), coach?.[0] || "", safeUrl(coach?.[2]), safeUrl(profile.b), safeUrl(profile.g)];
  });
}
export function isCatalog(value: unknown): value is Catalog {
  if (!value || typeof value !== "object") return false;
  const c = value as Catalog;
  const record = (input: unknown): input is Record<string, unknown> => Boolean(input) && typeof input === "object" && !Array.isArray(input);
  if (typeof c.snapshotDate !== "string" || !record(c.profiles) || !record(c.trends) || !record(c.college) || !Array.isArray(c.trends.years) || !c.trends.years.length || !c.trends.years.every(Number.isInteger) || !Array.isArray(c.trends.nf) || !c.trends.nf.every(state => typeof state === "string") || typeof c.trends.note !== "string" || !record(c.trends.s)) return false;
  return Object.values(c.profiles).every(p => p && typeof p.b === "string" && typeof p.g === "string" && (p.tb === undefined || typeof p.tb === "string") && (p.tg === undefined || typeof p.tg === "string") && Array.isArray(p.c) && p.c.every(row => Array.isArray(row) && row.length === 3 && ["B", "G", "BG"].includes(row[0]) && row.every(v => typeof v === "string")) && Array.isArray(p.o) && p.o.every(row => Array.isArray(row) && row.length === 3 && row.every(v => typeof v === "string"))) && Object.values(c.trends.s).every(s => record(s) && [s.b, s.g].every(values => Array.isArray(values) && values.length === c.trends.years.length && values.every(v => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0)))) && Object.values(c.college).every(divisions => record(divisions) && Object.entries(divisions).every(([key, count]) => Object.hasOwn(DIVISIONS, key) && Number.isInteger(count) && count >= 0));
}
