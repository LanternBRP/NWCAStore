import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { columnsFor, divisionFrom, exportRows, filterRows, movement, plainText, pollChanges, pollNames, rankLabel, releasesFor, resolveSelection, selectionUrl, weightsFor, type RankingCatalog, type RankingRow } from "../../client/src/features/rankings/domain";
import { buildLogoIndex } from "../../client/src/features/rankings/logos";

const root = path.resolve(import.meta.dirname, "../../data/nwca-public");
const catalog: RankingCatalog = JSON.parse(fs.readFileSync(path.join(root, "rankings/catalog.json"), "utf8"));
const row = (patch: Partial<RankingRow> = {}): RankingRow => ({ rank: 1, name: "Athlete", school: "Example", conference: "", weight: "125", record: "", points: "", previous: "", ...patch });
const release = catalog.releases[0];

describe("rankings public archive selectors", () => {
  it("maps source names, source paths, and target division aliases", () => {
    for (const alias of ["NCAA NC Women", "ncaa-nc-women", "ncaa-women"]) expect(divisionFrom(alias, catalog)?.name).toBe("NCAA NC Women");
    expect(divisionFrom("cccaa-men", catalog)?.name).toBe("3C2A Men");
    expect(divisionFrom("cccaa-women", catalog)?.name).toBe("3C2A Women");
    const selected = resolveSelection(catalog, new URLSearchParams(), "/rankings/ncaa-d2-men");
    expect(selected.division).toBe("NCAA D2 Men");
    expect(selectionUrl(catalog, selected)).toMatch(/^\/rankings\?/);
  });

  it("round-trips every real release using its date, not its database id", () => {
    for (const release of catalog.releases) {
      const input = new URLSearchParams({ division: release.division, season: release.season, type: release.ranking_type, release: release.release_date, weight: "101" });
      const s = resolveSelection(catalog, input);
      expect(s.release).toBe(release.release_date);
      expect(s.type).toBe(release.ranking_type);
      const restored = resolveSelection(catalog, new URLSearchParams(selectionUrl(catalog, s).split("?")[1]));
      expect(restored.division).toBe(release.division);
      expect(restored.release).toBe(release.release_date);
      expect(releasesFor(catalog, s).some(r => r.id === release.id)).toBe(true);
    }
  });

  it("keeps unavailable selections empty, rejects invalid choices, gates future D3 Women", () => {
    const empty = resolveSelection(catalog, new URLSearchParams("division=3c2a-women&season=1992-93&type=Individual"));
    expect(releasesFor(catalog, empty)).toEqual([]);
    const future = resolveSelection(catalog, new URLSearchParams("division=ncaa-d3-women&season=2026-27"));
    expect(future.division).toBe("NCAA D1 Men");
    const permitted = resolveSelection(catalog, new URLSearchParams("division=ncaa-d3-women&season=2027-28"));
    expect(permitted.division).toBe("NCAA D3 Women");
    expect(releasesFor(catalog, permitted)).toEqual([]);
    const invalid = resolveSelection(catalog, new URLSearchParams("division=unknown&type=bogus&release=999999&season=oops"));
    expect(invalid.division).toBe("NCAA D1 Men");
    expect(invalid.type).toBe("Dual Team");
    expect(invalid.release).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("retains historical weights and performs case-insensitive school, athlete and region search", () => {
    const rows = [row({ weight: "191", name: "Jane Doe", school: "Alpha", conference: "Region 10" }), row({ weight: "101", name: "Ada", school: "Beta", conference: "Region 2" }), row({ weight: "101", rank: 2, name: "Bea", school: "Gamma", conference: "Region 10" })];
    expect(weightsFor(rows)).toEqual(["101", "191"]);
    expect(filterRows(rows, "Individual [Regional]", "101", "  BETA ").map(r => r.name)).toEqual(["Ada"]);
    expect(filterRows(rows, "Individual [Regional]", "101", "region").map(r => r.conference)).toEqual(["Region 2", "Region 10"]);
    expect(filterRows(rows, "Team", "101", "jane")).toHaveLength(1);
    expect(filterRows(rows, "Individual", "101", "nomatch")).toEqual([]);
  });

  it("preserves ties despite search and separates weights/regions; handles HM and published previous values", () => {
    const a = row({ rank: 2, previous: "4" });
    const b = row({ rank: 2, name: "Other" });
    expect(rankLabel(a, [a, b], false)).toBe("T-2");
    expect(rankLabel(a, [a, row({ rank: 2, weight: "133" })], false)).toBe("2");
    expect(rankLabel(a, [a, row({ rank: 2, conference: "Region 1" })], true)).toBe("2");
    expect(rankLabel(row({ rank: 99 }), [], false)).toBe("HM");
    expect(movement(a)).toBe(2);
    expect(movement(row({ rank: 8, previous: "2" }))).toBe(-6);
    for (const previous of ["NR", "T-4", "Final", "", "0"]) expect(movement(row({ previous }))).toBeNull();
  });

  it("retains dynamic source columns and text values; safely ignores non-public column keys", () => {
    const r = { ...release, ranking_type: "Team", column_labels: JSON.stringify({ columns: [{ key: "rank", label: "Place" }, { key: "name", label: "Institution" }, { key: "record", label: "2025 Finish" }, { key: "points", label: "Voting Points" }, { key: "private_note", label: "Private" }, { key: "points", label: "Duplicate" }] }) };
    const rows = [row({ record: "Senior", points: "12½" })];
    expect(columnsFor(r, rows)).toEqual([{ key: "rank", label: "Place" }, { key: "name", label: "Institution" }, { key: "record", label: "2025 Finish" }, { key: "points", label: "Voting Points" }]);
    expect(columnsFor({ ...r, column_labels: '{"name":"Program","conference":"Region"}' }, [row({ conference: "East" })]).map(c => c.label)).toContain("Region");
    expect(columnsFor({ ...r, column_labels: "invalid" }, rows).map(c => c.key)).not.toContain("conference");
  });

  it("compares polls without false first-place-vote name changes", () => {
    const result = pollChanges([row({ name: "Penn State (16)" }), row({ name: "New Team" })], [row({ name: "Penn State (8)" }), row({ name: "Old Team" })]);
    expect(result).toEqual({ added: ["New Team"], dropped: ["Old Team"] });
  });

  it("exports all individual weights, regional labels, ties, HM, votes, and only native share links", () => {
    const rows = [row({ weight: "191" }), row({ weight: "101", name: "Ada", conference: "Region 2" }), row({ weight: "101", name: "Bea", conference: "Region 2" }), row({ rank: 99, weight: "101", name: "Honorable" })];
    const r = { ...release, ranking_type: "Individual [Regional]", receiving_votes: "Published votes" };
    const exported = exportRows(rows, r.ranking_type, rows.slice(0, 1));
    expect(exported).toHaveLength(4);
    expect(exported[0].weight).toBe("101");
    const text = plainText(r, exported, "https://example.org/rankings?division=ncaa-d2-men");
    expect(text).toContain("T-1. Ada");
    expect(text).toContain("HM. Honorable");
    expect(text).toContain("Region 2:");
    expect(text).toContain("Receiving votes: Published votes");
    expect(text).toContain("https://example.org/rankings?");
    expect(text).not.toContain("nwcatech.org");
    expect(exportRows(rows, "Team", rows.slice(0, 1))).toHaveLength(1);
  });

  it("numbers polls chronologically without swallowing preseason or final labels", () => {
    const list = [{ ...release, id: 1, release_date: "2026-10-01", week_label: "Preseason" }, { ...release, id: 2, release_date: "2026-11-01", week_label: "Nov 1" }, { ...release, id: 3, release_date: "2026-12-01", week_label: "Final" }];
    expect(Array.from(pollNames(list).values())).toEqual(["Preseason", "Poll 1", "Final"]);
  });

  it("resolves same-purpose public logo aliases without guessing ambiguous school identities", () => {
    const school = (slug: string, school: string, divisions: string[], state = "") => ({ slug, school, divisions, state, logo: `logos/${slug}.png` });
    const schools = [school("north-carolina-state-university", "North Carolina State University", ["Division I Men"]), school("sacramento-city-college", "Sacramento City College", ["3C2A Men"]), school("springfield-a", "Springfield", [], "MA"), school("springfield-b", "Springfield", [], "IL")];
    const logo = buildLogoIndex(schools);
    expect(logo("NC State", "NCAA D1 Men")?.slug).toBe("north-carolina-state-university");
    expect(logo("SCC", "3C2A Men")?.slug).toBe("sacramento-city-college");
    expect(logo("Springfield", "NCWA Men")).toBeUndefined();
    expect(logo("Springfield (IL)", "NCWA Men")?.slug).toBe("springfield-b");
    expect(logo("Unknown", "NCAA D1 Men")).toBeUndefined();
  });
});
