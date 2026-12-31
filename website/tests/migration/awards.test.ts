import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { awardHref, canLinkPerson, csvRows, normalizeDivision, parseArchiveRoute, profileBucket, queryWinners, readFilters, searchArchive, type Award, type AwardShard, type Catalog, type Winner } from "../../client/src/features/awards/domain";

const base: Winner = { id: 1, awardId: 1, year: "2025–26", sortYear: 2026, name: "Alex Smith", school: "Example College", state: "PA", section: "", level: "College", role: "Coach", place: "2", personSlug: "alex-smith", schoolSlug: "example", schoolLogo: "" };
const row = (patch: Partial<Winner>): Winner => ({ ...base, ...patch });
const defaults = () => readFilters("");
const rank = { placeLabel: "Rank" };

describe("awards public selectors", () => {
  it("preserves season labels, aliases and encoded deep links at every depth", () => {
    expect(parseArchiveRoute("/awards/cccaa-men/scholar/2025%E2%80%9326")).toEqual({ kind: "browse", division: "3c2a-men", award: "scholar", year: "2025–26" });
    expect(parseArchiveRoute("/awards/people/alex-smith")).toEqual({ kind: "people", slug: "alex-smith" });
    expect(parseArchiveRoute("/awards/search")).toEqual({ kind: "search" });
    expect(parseArchiveRoute("/awards/%XX")).toEqual({ kind: "missing" });
    expect(parseArchiveRoute("/awards/schools/alex/extra")).toEqual({ kind: "missing" });
    expect(normalizeDivision("ncaa-d1-men")).toBe("d1-men");
    expect(awardHref({ divisionKey: "cccaa-women", key: "award" }, "2025/26")).toBe("/awards/3c2a-women/award/2025%2F26");
  });
  it("applies AND across five terms, OR across approved fields and strips SQL wildcards", () => {
    const rows = [row({ id: 1 }), row({ id: 2, state: "NY" }), row({ id: 3, name: "Other", school: "Elsewhere" })];
    expect(queryWinners(rows, { ...defaults(), q: "alex examp%le P_A" }, rank).rows.map(r => r.id)).toEqual([1]);
    expect(queryWinners(rows, { ...defaults(), q: "alex example PA 2025 Smith ignored-sixth" }, rank).total).toBe(1);
    expect(queryWinners(rows, { ...defaults(), year: "2025", level: "College" }, rank).total).toBe(0);
    expect(queryWinners(rows, { ...defaults(), state: "PA", year: "2025–26", level: "College" }, rank).total).toBe(2);
  });
  it("sorts numeric ranks within year with empty rank last", () => {
    const rows = [row({ id: 1, place: "10" }), row({ id: 2, place: "2" }), row({ id: 3, place: "" }), row({ id: 4, place: "1", sortYear: 2025 })];
    expect(queryWinners(rows, defaults(), rank).rows.map(r => r.id)).toEqual([2, 1, 3, 4]);
    expect(queryWinners(rows, { ...defaults(), sort: "place", dir: "asc" }, rank).rows.map(r => r.id)).toEqual([3, 4, 2, 1]);
    expect(rows.map(r => r.id)).toEqual([1, 2, 3, 4]);
  });
  it("clamps invalid pages and exports full filtered results, not a page", () => {
    const rows = Array.from({ length: 501 }, (_, i) => row({ id: i + 1, name: `Name ${String(i).padStart(4, "0")}` }));
    const result = queryWinners(rows, { ...defaults(), page: 999 }, rank);
    expect(result.pages).toBe(3); expect(result.page).toBe(3); expect(result.rows).toHaveLength(1);
    expect(csvRows(result.filtered)).toHaveLength(501);
    expect(csvRows(result.filtered)[0]).toHaveLength(9);
    expect(csvRows(result.filtered)[0][8]).toBe("");
    expect(readFilters("?page=Infinity&sort=private&dir=bad").page).toBe(1);
    expect(readFilters("?page=-3&sort=private").sort).toBe("year");
    expect(readFilters("?year=2024", "2025–26").year).toBe("2025–26");
  });
  it("retains source global-search substring semantics, minimum length and 200 cap", () => {
    const index: [number, string, number, string, string][] = Array.from({ length: 210 }, () => [1, "2025–26", 2026, "Alex Smith", "Example"]);
    expect(searchArchive(index, "a").rows).toHaveLength(0);
    expect(searchArchive(index, "alex").total).toBe(210); expect(searchArchive(index, "alex").rows).toHaveLength(200);
    expect(searchArchive(index, "Alex Example").total).toBe(0);
    expect(searchArchive(index, "20_25%").total).toBe(210);
    expect(searchArchive(index, "2025").total).toBe(210);
  });
  it("suppresses public person links by award category and uses safe profile buckets", () => {
    for (const category of ["scholar", "team", "service"]) expect(canLinkPerson({ category })).toBe(false);
    expect(canLinkPerson({ category: "coach" })).toBe(true);
    expect(profileBucket("Alex")).toBe("a"); expect(profileBucket("école")).toBe("_"); expect(profileBucket("../private")).toBe("_");
  });
});

describe("awards generated snapshot", () => {
  const root = resolve("data/nwca-public/awards");
  const catalog: Catalog = JSON.parse(readFileSync(resolve(root, "catalog.json"), "utf8"));
  it("retains the full catalog, source date and read-only contract", () => {
    expect(catalog.counts.divisions).toBe(16); expect(catalog.divisions).toHaveLength(16);
    expect(catalog.counts.awards).toBe(90); expect(catalog.awards).toHaveLength(90);
    expect(catalog.counts.winners).toBe(46497); expect(catalog.readOnly).toBe(true);
    expect(catalog.sourceDate).toBe("December 28, 2026");
    expect(catalog.awards.reduce((n, a) => n + a.winnerCount, 0)).toBe(46497);
    expect(readFileSync(resolve(root, "catalog.json")).byteLength).toBeLessThan(300000);
  });
  it("matches real shard counts and facets, including source rank ordering and person suppression", () => {
    let count = 0;
    for (const award of catalog.awards) {
      const data: AwardShard = JSON.parse(readFileSync(resolve(root, `winners/${award.id}.json`), "utf8"));
      expect(data.awardId).toBe(award.id); expect(data.rows).toHaveLength(award.winnerCount); count += data.rows.length;
      expect(Array.from(new Set(data.rows.map(r => r.state).filter(Boolean))).sort()).toEqual(award.states);
      expect(Array.from(new Set(data.rows.map(r => r.level).filter(Boolean))).sort()).toEqual(award.levels);
      expect(new Set(data.rows.map(r => r.year))).toEqual(new Set(award.years));
      if (award.divisionKey === "high-school") expect(award.columns.role).toBe(false);
      if (data.rows.length) {
        const winner = data.rows[0];
        expect(queryWinners(data.rows, { ...defaults(), year: winner.year, state: winner.state, level: winner.level }, award).filtered.some(r => r.id === winner.id)).toBe(true);
      }
    }
    expect(count).toBe(46497);
  });
  it("contains no private keys, raw source URLs or legacy asset fallback", () => {
    const violations: string[] = [];
    const check = (value: unknown): void => {
      if (typeof value === "string" && /https?:\/\/[^\s"']*(?:nwcatech\.org|workers\.dev)/i.test(value)) violations.push("legacy URL");
      else if (Array.isArray(value)) value.forEach(check);
      else if (value && typeof value === "object") for (const [key, val] of Object.entries(value)) {
        if (/^(?:crm_contact_id|crm_org_id|crmContactId|crmOrgId|changes|payload|notes|flag|source_url|sourceUrl|person_id|school_id)$/.test(key)) violations.push(key);
        check(val);
      }
    };
    for (const file of readdirSync(root, { recursive: true }) as string[]) if (file.endsWith(".json")) check(JSON.parse(readFileSync(resolve(root, file), "utf8")));
    expect(violations).toEqual([]);
  });
});
