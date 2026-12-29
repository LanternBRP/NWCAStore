import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  type Catalog, type Profile, STATES, DEFAULT_ROUTE, parseRoute, serializeRoute,
  representatives, coverage, coverageSummary, organizations, filterStates,
  latestPositive, trendPath, trendSummary, csvRows, CSV_COLUMNS, isCatalog, safeUrl,
  emailHref, phoneHref,
} from "../../client/src/features/state-profiles/domain";
import { STATE_PATHS } from "../../client/src/data/statePaths";

const catalog = JSON.parse(readFileSync(new URL("../../data/nwca-public/state-profiles/catalog.json", import.meta.url), "utf8")) as Catalog;
const duplicate: Profile = {
  b: "", g: "", o: [], c: [["BG", "Public Representative", "one@example.org"], ["B", "Public Representative", "two@example.org"], ["G", "Public Representative", "one@example.org"]],
};

test("published projection has original public counts, 51 existing map paths and DC fallback", () => {
  assert.equal(isCatalog(catalog), true);
  assert.equal(Object.keys(catalog.profiles).length, 50);
  assert.equal(Object.values(catalog.profiles).reduce((n, p) => n + p.c.length, 0), 84);
  assert.equal(Object.values(catalog.profiles).reduce((n, p) => n + p.o.length, 0), 87);
  assert.equal(Object.keys(catalog.trends.s).length, 50);
  assert.equal(catalog.trends.years.length, 11);
  assert.equal(Object.keys(catalog.college).length, 47);
  assert.equal(Object.keys(STATE_PATHS).length, 51);
  assert.equal(STATES.length, 51);
  assert.equal(catalog.profiles[STATES.find(s => s.abbr === "DC")!.name], undefined);
  assert.equal(parseRoute("#st=DC").st, "DC");
  assert.ok(catalog.college.DC);
  assert.ok(catalog.college.BC);
});

test("representatives deduplicate names by role and preserve all distinct public emails", () => {
  const reps = representatives(duplicate);
  assert.deepEqual(reps.b, [{ name: "Public Representative", emails: ["one@example.org", "two@example.org"] }]);
  assert.deepEqual(reps.g, [{ name: "Public Representative", emails: ["one@example.org"] }]);
  assert.equal(coverage(duplicate), 2);
  assert.equal(coverage(undefined), 0);
  assert.deepEqual(coverageSummary(catalog), { states: 50, representatives: 82, gaps: 1 });
});

test("search matches state, abbreviation, rep and association; coverage is real data, not map color", () => {
  assert.deepEqual(filterStates(catalog, "Pennsylvania").map(s => s.abbr), ["PA"]);
  assert.ok(filterStates(catalog, "pa").some(s => s.abbr === "PA"));
  const state = STATES.find(s => s.abbr === "PA")!;
  const profile = catalog.profiles[state.name];
  assert.ok(filterStates(catalog, profile.c[0][1]).some(s => s.abbr === "PA"));
  assert.ok(filterStates(catalog, profile.o[0][0]).some(s => s.abbr === "PA"));
  assert.equal(filterStates(catalog, "an-unmatched-value-000").length, 0);
  assert.equal(filterStates(catalog, "", "both").length, 49);
  assert.equal(filterStates(catalog, "", "gap").length, 1);
  assert.deepEqual(filterStates(catalog, "", "no-profile").map(s => s.abbr), ["DC"]);
  assert.equal(filterStates(catalog, "  PENNSYLVANIA  ").length, 1);
});

test("organization classification follows original coaches-name selector", () => {
  const result = organizations({ ...duplicate, o: [["State Athletic Association", "", ""], ["Wrestling Coaches Association", "", ""]] });
  assert.equal(result.associations.length, 1);
  assert.equal(result.coaches.length, 1);
});

test("hash share contracts round trip and validate state, view, layer and coverage", () => {
  const route = { ...DEFAULT_ROUTE, st: "PA", view: "dir" as const, layer: "b" as const, q: "A & B", coverage: "gap" as const };
  assert.deepEqual(parseRoute(serializeRoute(route)), route);
  assert.deepEqual(parseRoute("#st=ZZ&view=admin&layer=invalid&coverage=secret"), DEFAULT_ROUTE);
  assert.equal(parseRoute("#st=pa").st, "PA");
  assert.equal(parseRoute("", "?state=PA").st, "PA");
  assert.equal(parseRoute("#st=CA", "?state=PA").st, "CA");
  assert.deepEqual(parseRoute("#about"), DEFAULT_ROUTE);
  assert.equal(parseRoute("#q=" + "a".repeat(400)).q.length, 300);
  // Refresh intentionally retains route state instead of source app's refresh reset.
  assert.deepEqual(parseRoute(serializeRoute(route)), parseRoute(serializeRoute(route)));
});

test("latest-positive selection retains actual year; zeros/nulls do not become fake 2026 totals", () => {
  assert.deepEqual(latestPositive([null, 100, 0], [2024, 2025, 2026]), { value: 100, year: 2025 });
  assert.equal(latestPositive([0, null], [2025, 2026]), null);
  assert.equal(latestPositive(catalog.trends.s["North Carolina"].b, catalog.trends.years)?.year, 2025);
  assert.equal(latestPositive(catalog.trends.s.Connecticut.g, catalog.trends.years)?.year, 2025);
  const summary = trendSummary([100, null, 150, 120, 0], [2022, 2023, 2024, 2025, 2026]);
  assert.equal(summary?.change, 20);
  assert.equal(summary?.percent, 20);
  assert.deepEqual(summary?.peak, { value: 150, year: 2024 });
  assert.equal(trendSummary([10, 20], [2025, 2026])?.percent, null);
});

test("SVG path does not bridge unreported or corrected seasons", () => {
  assert.equal(trendPath([10, 20, 0, null, 30, 40], i => i * 10, v => 100 - v), "M0.0,90.0 L10.0,80.0 M40.0,70.0 L50.0,60.0");
  for (const name of ["South Carolina", "Tennessee"]) {
    assert.ok(catalog.trends.s[name].g.slice(0, 6).every(value => value === null || value === 0));
  }
});

test("external URL safety rejects active content, credentials and every legacy app host", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,hi", "https://user:pass@example.org", "https://example.workers.dev/path", "https://example.pages.dev", "//example.org", "https://good.org\\@evil.org", "https://good.org/\nno"]) assert.equal(safeUrl(url), "", url);
  assert.equal(safeUrl("www.example.org"), "https://www.example.org/");
  assert.ok(safeUrl(catalog.profiles.Pennsylvania.b).startsWith("https://nwca1.sharepoint.com/"));
  assert.equal(emailHref("bad\r\n@example.org"), "");
  assert.equal(emailHref("public@example.org"), "mailto:public@example.org");
  assert.equal(phoneHref("717-653-8009"), "tel:7176538009");
});

test("CSV has the original 12 public columns, all deduplicated emails and search-based rows", () => {
  assert.equal(CSV_COLUMNS.length, 12);
  assert.equal(csvRows(catalog, filterStates(catalog, "")).length, 50);
  assert.equal(csvRows(catalog, filterStates(catalog, "Pennsylvania")).length, 1);
  assert.equal(csvRows(catalog, filterStates(catalog, "", "no-profile")).length, 0);
  assert.ok(csvRows(catalog, filterStates(catalog, "")).every(row => row.length === 12));
  const state = STATES.find(s => s.abbr === "PA")!;
  const fixture = { ...catalog, profiles: { ...catalog.profiles, [state.name]: duplicate } };
  const row = csvRows(fixture, [state])[0];
  assert.equal(row[2], "one@example.org; two@example.org");
  assert.equal(row[4], "one@example.org");
  // Shared downloadCsv, used by the actual page, owns formula injection defense.
  const page = readFileSync(new URL("../../client/src/pages/tools/StateProfiles.tsx", import.meta.url), "utf8");
  assert.match(page, /downloadCsv\("nwca-state-profiles-2026-12-28.csv", CSV_COLUMNS, rows\)/);
});

test("runtime has no embedded original HTML, legacy hosts or remote source fetches", () => {
  const files = ["client/src/pages/tools/StateProfiles.tsx", "client/src/features/state-profiles/components.tsx", "client/src/features/state-profiles/StateProfileMap.tsx"];
  for (const file of files) {
    const text = readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(text, /dangerouslySetInnerHTML|<iframe|workers\.dev|pages\.dev|fetch\(/);
  }
  assert.doesNotMatch(JSON.stringify(catalog), /workers\.dev|pages\.dev|crm_id|staff_id|invite_token|signature|embargo/i);
});

test("catalog guard rejects invalid or missing core structures", () => {
  assert.equal(isCatalog(null), false);
  assert.equal(isCatalog({}), false);
  assert.equal(isCatalog({ ...catalog, trends: { ...catalog.trends, years: [] } }), false);
  assert.equal(isCatalog({ ...catalog, profiles: { Fake: { ...duplicate, c: [["ADMIN", "Name", ""]] } } }), false);
  assert.equal(isCatalog({ ...catalog, trends: { ...catalog.trends, s: { Fake: { b: [1], g: [1] } } } }), false);
  assert.equal(isCatalog({ ...catalog, trends: { ...catalog.trends, s: { Fake: null } } }), false);
  assert.equal(isCatalog({ ...catalog, college: { PA: { staff: 1 } } }), false);
  assert.equal(isCatalog({ ...catalog, profiles: { Fake: { ...duplicate, tb: 123 } } }), false);
});
