import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { centralDate, dualsHref, eventTeams, filterTeams, groupRounds, historyRows, parseView, rankingLabel, titleCounts, winnerName } from "../../client/src/features/duals/model";
import type { BracketArchive, Catalog, EventTeam, TeamRanking } from "../../client/src/features/duals/types";

const catalog = JSON.parse(readFileSync(new URL("../../data/nwca-public/duals/catalog.json", import.meta.url), "utf8")) as Catalog;
const archive = JSON.parse(readFileSync(new URL("../../data/nwca-public/duals/bracket-archive.json", import.meta.url), "utf8")) as BracketArchive;
const teams = eventTeams(catalog);

describe("Duals public event selectors", () => {
  it("retains the actual 113-team field including all 17 NAIA women's entries", () => {
    expect(teams).toHaveLength(113);
    expect(catalog.divisions).toHaveLength(7);
    expect(Object.fromEntries(catalog.divisions.map(d => [d.id, filterTeams(teams, d.id).length]))).toEqual({ d1m: 8, d2m: 16, d3m: 24, ncw: 16, d3w: 16, naiam: 16, naiaw: 17 });
  });
  it("uses source event facts instead of target placeholder dates", () => {
    expect(catalog.event.datesLabel).toBe("January 8–9, 2027");
    expect(catalog.event.venue).toBe("UNI-Dome");
    expect(catalog.event.city).toBe("Cedar Falls, Iowa");
  });
  it("combines a real division and case-insensitive city, coach or school query", () => {
    expect(filterTeams(teams, "d1m", "  west point  ")).toHaveLength(1);
    expect(filterTeams(teams, "d1m", "TROY NICKERSON")[0].name).toBe("Army West Point");
    expect(filterTeams(teams, "naiaw", "west point")).toHaveLength(0);
    expect(filterTeams(teams, "all", "nonexistent-school-xyz")).toHaveLength(0);
    expect(filterTeams(teams, "d3m", "augsburg")[0].slug).toBe("augsburg-university");
  });
  it("sorts ranked teams before RV before unranked without mutating the input", () => {
    const base = teams[0];
    const make = (name: string, ranking?: Partial<TeamRanking>): EventTeam => ({ ...base, name, ranking: ranking ? { wrestlers: [], ...ranking } : undefined });
    const sample = [make("Alpha"), make("Bravo", { rv: 0 }), make("Charlie", { rank: 2 }), make("Delta", { rank: 1 })];
    expect(filterTeams(sample).map(t => t.name)).toEqual(["Delta", "Charlie", "Bravo", "Alpha"]);
    expect(sample[0].name).toBe("Alpha");
    expect(filterTeams(sample, "all", "", "name").map(t => t.name)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
    expect(rankingLabel({ wrestlers: [], rv: 0 })).toBe("RV");
    expect(rankingLabel(undefined)).toBe("Not ranked in snapshot");
  });
  it("joins rankings by division and slug and preserves national/regional scope", () => {
    const wartburg = teams.find(t => t.division.id === "d3m" && t.slug === "wartburg-college")!;
    expect(wartburg.ranking?.rank).toBe(1);
    expect(wartburg.ranking?.wrestlers.find(w => w.name === "Brett Birchman")).toMatchObject({ nat: 3, reg: 2, region: "Region 6" });
    expect(catalog.rankings.divisions.d3w.source).toBe(catalog.rankings.divisions.ncw.source);
    expect(catalog.rankings.updated).toBe("2026-12-28T19:04:59.408Z");
    expect(catalog.rankings.divisions.d3m.team?.date).toBe("2026-12-18");
  });
  it("retains a real two-day schedule and weigh-ins for every division", () => {
    catalog.divisions.forEach(d => {
      const schedule = catalog.schedule[d.id];
      expect(schedule.days).toHaveLength(2);
      expect(schedule.weighIns).toHaveLength(2);
      expect(schedule.days.every(day => day.rows.length > 0)).toBe(true);
    });
  });
});

describe("Duals archives and embargo", () => {
  it("keeps all 24 supplied history years and 876 placings with no invented 2021", () => {
    expect(catalog.history.years).toHaveLength(24);
    expect(historyRows(catalog.history.years)).toHaveLength(876);
    expect(historyRows(catalog.history.years, "2021")).toEqual([]);
    const results = historyRows(catalog.history.years, "2026", "Division I Men");
    expect(results).toHaveLength(8);
    expect(results[0]).toMatchObject({ place: 1, team: "Northern Iowa", year: 2026 });
    expect(titleCounts(catalog.history.years, "Division I Men").find(t => t.team === "Northern Iowa")?.titles).toBeGreaterThanOrEqual(2);
  });
  it("retains 11 historic bracket years, 51 division editions and 1654 scored bouts", () => {
    expect(archive.years).toHaveLength(11);
    expect(archive.years.flatMap(y => y.divisions)).toHaveLength(51);
    expect(archive.years.flatMap(y => y.divisions.flatMap(d => d.brackets.flatMap(b => b.bouts)))).toHaveLength(1654);
    const bouts = archive.years[0].divisions[0].brackets[0].bouts;
    expect(groupRounds(bouts).map(g => g.round)).toEqual(["Round 1", "Round 2", "Round 3", "Round 4", "Round 5"]);
    expect(winnerName(bouts[0])).toBe("Northern Illinois University");
    expect(winnerName({ ...bouts[0], w: "" })).toBe("Not recorded");
  });
  it("never treats release time as approval, or serializes current seeds or bouts", () => {
    expect(catalog.releaseCalendar).toHaveLength(7);
    expect(catalog.currentBrackets).toEqual({ available: false, reason: "No approved current-bracket public snapshot was supplied. A scheduled release time alone does not authorize publication." });
    expect(JSON.stringify(catalog.currentBrackets)).not.toMatch(/seeds|results|approved_at|updated_by/);
    expect(archive.years.every(y => y.year <= 2026)).toBe(true);
    expect(centralDate(catalog.releaseCalendar[0].at)).toContain("10:00 AM CST");
  });
});

describe("Duals routes and assets", () => {
  it("accepts only named native views and encodes query values safely", () => {
    expect(parseView("teams")).toBe("teams");
    expect(parseView("admin")).toBe("overview");
    expect(parseView(null)).toBe("overview");
    expect(dualsHref("teams", { div: "d3m", q: "A & B", page: 2 })).toBe("/duals?view=teams&div=d3m&q=A+%26+B&page=2");
  });
  it("has no old app dependencies, signature images, PDFs or private field names", () => {
    const text = JSON.stringify({ catalog, archive });
    expect(text).not.toMatch(/nwcatech\.org|nwca-national-duals-2027-program\.pdf|img\/print\/sig|crm_contact_id|req_email|edit_links|login_tokens|approved_by|updated_by/);
    const assets = JSON.parse(readFileSync(new URL("../../client/src/lib/migration-assets.json", import.meta.url), "utf8"));
    teams.forEach(team => expect(assets[team.logo], team.logo).toBeTruthy());
    catalog.divisions.forEach(d => expect(assets[d.photo], d.photo).toBeTruthy());
    Object.values(catalog.sponsors).flat().forEach(s => expect(assets[s.logo], s.logo).toBeTruthy());
    archive.years.forEach(y => y.divisions.forEach(d => d.brackets.forEach(b => b.bouts.forEach(m => [m.t, m.b].forEach(t => {
      if (t.s) expect(assets[`logos/${t.s}.png`], t.s).toBeTruthy();
    })))));
  });
});
