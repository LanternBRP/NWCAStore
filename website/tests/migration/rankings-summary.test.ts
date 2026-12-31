import { describe, expect, it } from "vitest";
import summary from "../../client/src/lib/migratedRankingsSummary.json";
import { RANKINGS_DATA, RANKINGS_SNAPSHOT, HOME_RANKING_TABS, getDivisionRankings, getTopTeams } from "../../client/src/lib/rankingsData";

describe("shared public rankings snapshot", () => {
  it("uses the exported snapshot and original public rows without placeholder substitutions", () => {
    expect(RANKINGS_SNAPSHOT).toBe(summary.snapshot);
    expect(RANKINGS_DATA.map(division => division.id)).toEqual(summary.divisions.map(division => division.id));
    for (const imported of summary.divisions) {
      const shared = getDivisionRankings(imported.id)!;
      expect(shared.pollDate).toBe(imported.pollDate);
      expect(shared.href).toBe(imported.href);
      expect(shared.teams.map(row => [row.rank, row.institution, row.points])).toEqual(imported.teams.map(row => [row.rank, row.institution, row.points]));
    }
  });
  it("only offers populated team polls and respects the requested preview count", () => {
    for (const tab of HOME_RANKING_TABS) expect(getDivisionRankings(tab.id)!.teams.length).toBeGreaterThan(0);
    expect(getTopTeams("ncaa-d1-men", 5)).toHaveLength(5);
    expect(getTopTeams("not-a-division")).toEqual([]);
  });
  it("retains canonical archive links for the NCAA women and 3C2A aliases", () => {
    expect(getDivisionRankings("ncaa-women")!.href).toContain("division=ncaa-nc-women");
    expect(getDivisionRankings("cccaa-men")!.href).toContain("division=3c2a-men");
  });
});
