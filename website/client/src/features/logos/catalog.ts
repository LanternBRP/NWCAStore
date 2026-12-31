export interface LogoSchool {
  slug: string;
  school: string;
  state: string | null;
  category: "active" | "ncwa" | "dropped" | "closed";
  note: string | null;
  aliases: string[];
  divisions: string[];
  ncwa_divisions: string[];
  logo: string | null;
  logo_on_light: string | null;
  logo_on_dark: string | null;
}

export interface LogoCatalog {
  sourceDate: string;
  readOnly: true;
  count: number;
  missingAssetReferences: number;
  schools: LogoSchool[];
}

export const LOGO_DIVISIONS = [
  ["all", "All divisions"],
  ["Division I", "NCAA D-I"],
  ["Division II", "NCAA D-II"],
  ["Division III", "NCAA D-III"],
  ["NAIA", "NAIA"],
  ["NJCAA", "NJCAA"],
  ["3C2A", "3C2A"],
  ["NCWA", "NCWA"],
] as const;

export type LogoDivision = (typeof LOGO_DIVISIONS)[number][0];
export type LogoView = "active" | "archive";
export type LogoBackground = "light" | "dark";
export interface LogoFilters {
  query: string;
  division: LogoDivision;
  view: LogoView;
  background: LogoBackground;
}

export function parseLogoFilters(params: URLSearchParams): LogoFilters {
  const division = params.get("division");
  return {
    query: params.get("q") || "",
    division: LOGO_DIVISIONS.find(([key]) => key === division)?.[0] || "all",
    view: params.get("view") === "archive" ? "archive" : "active",
    background: params.get("background") === "dark" ? "dark" : "light",
  };
}

const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();

export function filterLogoSchools(schools: LogoSchool[], filters: LogoFilters): LogoSchool[] {
  const query = normalize(filters.query.trim());
  return schools.filter(school => {
    // Preserve the original public UI's exception: the NCWA chip tests metadata,
    // not category. Some archived institutions retain a public NCWA label.
    const included = filters.view === "archive"
      ? school.category === "dropped" || school.category === "closed"
      : filters.division === "NCWA"
        ? school.ncwa_divisions.length > 0
        : (school.category === "active" || school.category === "ncwa") &&
          (filters.division === "all" || school.divisions.some(division =>
            division === filters.division || division.startsWith(`${filters.division} `)));
    if (!included) return false;
    const searchable = `${school.school} ${school.state || ""} ${school.slug.replace(/-/g, " ")} ${school.aliases.join(" ")}`;
    return !query || normalize(searchable).includes(query);
  });
}

export function logoPreviewKey(school: LogoSchool, background: LogoBackground): string | null {
  return (background === "dark" ? school.logo_on_dark : school.logo_on_light) || school.logo;
}

export function logoDownloadName(school: LogoSchool, background: LogoBackground): string {
  const suffix = background === "dark" && school.logo_on_dark && school.logo_on_dark !== school.logo ? "-dark" : "";
  return `${school.slug}${suffix}.png`;
}

export function logoDivisionLabels(school: LogoSchool, view: LogoView): string[] {
  return Array.from(new Set(view === "archive" ? school.divisions : [...school.divisions, ...school.ncwa_divisions]));
}
