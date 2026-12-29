export const DIVISIONS = [
  { id: "D1", label: "NCAA Division I", short: "Division I", color: "#fb7185" },
  { id: "D2", label: "NCAA Division II", short: "Division II", color: "#F5C842" },
  { id: "D3", label: "NCAA Division III", short: "Division III", color: "#60a5fa" },
  { id: "NAIA", label: "NAIA", short: "NAIA", color: "#a78bfa" },
  { id: "NJCAA", label: "NJCAA", short: "NJCAA", color: "#34d399" },
  { id: "CCCAA", label: "3C2A (California CC)", short: "3C2A", color: "#fb923c" },
  { id: "TR", label: "Transitioning", short: "Transitioning", color: "#cbd5e1" },
] as const;
export type Division = (typeof DIVISIONS)[number]["id"];
export type Gender = "" | "M" | "W";
export type ProgramTag = `${Exclude<Division, "TR">}${"M" | "W"}` | "TR";
export interface Coach { g?: Gender; n: string; e?: string; p?: string }
export interface School {
  slug: string; name: string; state: string; city: string; logo: string; logoDark: string;
  tags: ProgramTag[]; lat: number; lon: number; web?: string; conf?: string;
  ctl?: number; size?: number; hc?: Coach[];
}
export interface Catalog {
  asOf: string; built: string; readOnly: true; scope: string;
  counts: { schools: number; programTags: number; jurisdictions: number; stateMatrixRows: number; stateMatrixPrograms: number; coaches: number };
  states: Record<string, Partial<Record<ProgramTag, number>>>; schools: School[];
}
export interface Near { lat: number; lon: number; label: string }
export interface Filters { divisions: Division[]; gender: Gender; state: string; query: string; near: Near | null; radiusMiles: number; school: string }
export interface SchoolResult { school: School; tags: ProgramTag[]; miles: number | null }
export const defaultFilters = (): Filters => ({ divisions: [], gender: "", state: "", query: "", near: null, radiusMiles: 132, school: "" });
export const FIPS: Record<string, string> = { "01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY","72":"PR" };
export const STATE_NAMES: Record<string, string> = { AL:"Alabama", AK:"Alaska", AZ:"Arizona", AR:"Arkansas", CA:"California", CO:"Colorado", CT:"Connecticut", DE:"Delaware", DC:"District of Columbia", FL:"Florida", GA:"Georgia", HI:"Hawaii", ID:"Idaho", IL:"Illinois", IN:"Indiana", IA:"Iowa", KS:"Kansas", KY:"Kentucky", LA:"Louisiana", ME:"Maine", MD:"Maryland", MA:"Massachusetts", MI:"Michigan", MN:"Minnesota", MS:"Mississippi", MO:"Missouri", MT:"Montana", NE:"Nebraska", NV:"Nevada", NH:"New Hampshire", NJ:"New Jersey", NM:"New Mexico", NY:"New York", NC:"North Carolina", ND:"North Dakota", OH:"Ohio", OK:"Oklahoma", OR:"Oregon", PA:"Pennsylvania", RI:"Rhode Island", SC:"South Carolina", SD:"South Dakota", TN:"Tennessee", TX:"Texas", UT:"Utah", VT:"Vermont", VA:"Virginia", WA:"Washington", WV:"West Virginia", WI:"Wisconsin", WY:"Wyoming", PR:"Puerto Rico", BC:"British Columbia" };
export const CONTROL: Record<number, string> = { 1: "Public", 2: "Private nonprofit", 3: "Private for-profit" };
export const SIZE: Record<number, string> = { 1: "Under 1,000 students", 2: "1,000–4,999 students", 3: "5,000–9,999 students", 4: "10,000–19,999 students", 5: "20,000+ students" };
export function parseTag(tag: ProgramTag): { division: Division; gender: Gender } {
  return tag === "TR" ? { division: "TR", gender: "" } : { division: tag.slice(0, -1) as Division, gender: tag.slice(-1) as Gender };
}
export function tagLabel(tag: ProgramTag): string {
  const parsed = parseTag(tag);
  return `${DIVISIONS.find(d => d.id === parsed.division)?.label}${parsed.gender ? ` · ${parsed.gender === "M" ? "Men" : "Women"}` : ""}`;
}
export function matchingTags(school: School, filters: Pick<Filters, "divisions" | "gender">): ProgramTag[] {
  return school.tags.filter(tag => {
    const { division, gender } = parseTag(tag);
    return (!filters.divisions.length || filters.divisions.includes(division)) && (!filters.gender || gender === filters.gender);
  });
}
export function legendSelection(current: Division[], clicked: Division, multiple: boolean): Division[] {
  if (!multiple) return current.length === 1 && current[0] === clicked ? [] : [clicked];
  return current.includes(clicked) ? current.filter(d => d !== clicked) : [...current, clicked];
}
export function validCoordinates(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}
export function distanceMiles(a: Pick<Near, "lat" | "lon">, b: Pick<Near, "lat" | "lon">): number {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
}
export function selectSchools(schools: School[], filters: Filters): SchoolResult[] {
  const query = filters.query.trim().toLocaleLowerCase();
  return schools.flatMap(school => {
    if (filters.state && school.state !== filters.state) return [];
    if (query && !`${school.name} ${school.city} ${school.state} ${STATE_NAMES[school.state] || ""}`.toLocaleLowerCase().includes(query)) return [];
    const tags = matchingTags(school, filters);
    if (!tags.length) return [];
    const miles = filters.near ? distanceMiles(filters.near, school) : null;
    if (miles !== null && miles > filters.radiusMiles) return [];
    return [{ school, tags, miles }];
  }).sort((a, b) => (filters.near ? a.miles! - b.miles! : 0) || a.school.name.localeCompare(b.school.name));
}
export function matrixCount(catalog: Catalog, state: string, filters: Pick<Filters, "divisions" | "gender">): number {
  return Object.entries(catalog.states[state] || {}).reduce((total, [tag, count]) => {
    const parsed = parseTag(tag as ProgramTag);
    return total + ((!filters.divisions.length || filters.divisions.includes(parsed.division)) && (!filters.gender || parsed.gender === filters.gender) ? count || 0 : 0);
  }, 0);
}
export function nearbySchools(schools: School[], origin: School, filters: Filters): SchoolResult[] {
  return selectSchools(schools.filter(s => s.slug !== origin.slug), { ...filters, state: "", query: "", near: { ...origin, label: origin.name }, radiusMiles: 12500 }).slice(0, 6);
}
export function safeWebsite(value?: string): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || /(^|\.)(nwcatech\.org|workers\.dev|pages\.dev)$/.test(url.hostname)) return "";
    return url.href;
  } catch { return ""; }
}
export function readFilters(search: string, hash: string, schools: School[]): Filters {
  const f = defaultFilters();
  const query = new URLSearchParams(search);
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  f.divisions = Array.from(new Set((p.get("div") || query.get("div") || "").split(","))).filter((v): v is Division => DIVISIONS.some(d => d.id === v));
  const gender = p.get("g") || query.get("g");
  f.gender = gender === "M" || gender === "W" ? gender : "";
  const state = (p.get("st") || p.get("state") || query.get("state") || query.get("st") || p.get("sel") || "").toUpperCase();
  f.state = STATE_NAMES[state] ? state : "";
  f.query = (p.get("q") || query.get("q") || "").slice(0, 200);
  const slug = p.get("s") || query.get("s") || "";
  f.school = schools.some(s => s.slug === slug) ? slug : "";
  const near = (p.get("near") || query.get("near") || "").split(",");
  if (near.length >= 2 && near[0].trim() && near[1].trim() && validCoordinates(Number(near[0]), Number(near[1]))) {
    f.near = { lat: Number(near[0]), lon: Number(near[1]), label: near.slice(2).join(",").slice(0, 100) || "Shared location" };
  }
  const radiusValue = p.get("r") || query.get("r");
  const legacyMinutes = Number(p.get("t"));
  const radius = radiusValue ? Number(radiusValue) : legacyMinutes > 0 ? legacyMinutes / 60 * 55 / 1.25 : 132;
  f.radiusMiles = Number.isFinite(radius) ? Math.max(10, Math.min(1000, Math.round(radius))) : 132;
  return f;
}
export function serializeFilters(filters: Filters): string {
  const p = new URLSearchParams();
  if (filters.divisions.length) p.set("div", filters.divisions.join(","));
  if (filters.gender) p.set("g", filters.gender);
  if (filters.state) p.set("st", filters.state);
  if (filters.query.trim()) p.set("q", filters.query.trim());
  if (filters.school) p.set("s", filters.school);
  if (filters.near) { p.set("near", `${filters.near.lat.toFixed(4)},${filters.near.lon.toFixed(4)},${filters.near.label}`); p.set("r", String(filters.radiusMiles)); }
  return p.toString();
}
export function csvRows(results: SchoolResult[]): unknown[][] {
  return results.map(({ school: s, tags, miles }) => [s.name, s.city, s.state, tags.map(tagLabel).join("; "), (s.hc || []).map(c => c.n).join("; "), (s.hc || []).map(c => c.e || "").filter(Boolean).join("; "), (s.hc || []).map(c => c.p || "").filter(Boolean).join("; "), CONTROL[s.ctl || 0] || "", SIZE[s.size || 0] || "", s.web || "", miles === null ? "" : Math.round(miles)]);
}
export const CSV_COLUMNS = ["School", "City", "Jurisdiction", "Matching programs", "Public head coaches", "Public coach emails", "Public office phones", "Institution type", "Campus size", "Website", "Estimated straight-line miles"];
