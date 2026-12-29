import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geoAlbersUsa, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import {
  csvRows, defaultFilters, distanceMiles, legendSelection, matchingTags, matrixCount,
  nearbySchools, readFilters, safeWebsite, selectSchools, serializeFilters, validCoordinates,
  type Catalog, type School,
} from "../../client/src/features/where-to-wrestle/domain";

const catalog: Catalog = JSON.parse(readFileSync(new URL("../../data/nwca-public/where-to-wrestle/catalog.json", import.meta.url), "utf8"));
const all = defaultFilters();
const sample: School = { slug: "sample", name: "Sample School", city: "Pittsburgh", state: "PA", lat: 40.44, lon: -79.99, logo: "", logoDark: "", tags: ["D1M", "D2W", "TR"] };

test("real public snapshot counts are honest and sources remain distinct", () => {
  assert.equal(catalog.asOf, "2026-11-30");
  assert.equal(catalog.readOnly, true);
  assert.equal(catalog.schools.length, 475);
  assert.equal(new Set(catalog.schools.map(s => s.slug)).size, 475);
  assert.equal(catalog.schools.reduce((n, s) => n + s.tags.length, 0), 722);
  assert.equal(Object.keys(catalog.states).length, 47);
  assert.equal(Object.keys(catalog.states).reduce((n, state) => n + matrixCount(catalog, state, all), 0), 717);
  assert.equal(catalog.schools.reduce((n, s) => n + (s.hc?.length || 0), 0), 643);
  assert.equal(new Set(catalog.schools.map(s => s.state)).size, 47);
  assert.equal(selectSchools(catalog.schools, all).length, 475);
  assert.ok(catalog.schools.every(s => s.tags.every(t => !String(t).includes("NCWA"))));
});

test("legend isolates on first click, resets on second, switches between divisions", () => {
  assert.deepEqual(legendSelection([], "D1", false), ["D1"]);
  assert.deepEqual(legendSelection(["D1"], "D1", false), []);
  assert.deepEqual(legendSelection(["D1"], "D2", false), ["D2"]);
  assert.deepEqual(legendSelection(["D1", "D2"], "D1", false), ["D1"]);
});

test("division multiselect is separate and removes only clicked division", () => {
  assert.deepEqual(legendSelection(["D1"], "D2", true), ["D1", "D2"]);
  assert.deepEqual(legendSelection(["D1", "D2"], "D1", true), ["D2"]);
  assert.deepEqual(legendSelection(["D1"], "D1", true), []);
});

test("division and gender must match the same tag; transitions do not invent gender", () => {
  assert.deepEqual(matchingTags(sample, { divisions: ["D1"], gender: "W" }), []);
  assert.deepEqual(matchingTags(sample, { divisions: ["D2"], gender: "W" }), ["D2W"]);
  assert.deepEqual(matchingTags(sample, { divisions: ["TR"], gender: "" }), ["TR"]);
  assert.deepEqual(matchingTags(sample, { divisions: ["TR"], gender: "M" }), []);
  assert.equal(selectSchools([sample], { ...all, divisions: ["D1"], gender: "W" }).length, 0);
});

test("state and trimmed case-insensitive school/city/jurisdiction search are real filters", () => {
  for (const query of ["sample", " PITTSBURGH ", "Pennsylvania", "pa"]) {
    assert.equal(selectSchools([sample], { ...all, state: "PA", query }).length, 1);
  }
  assert.equal(selectSchools([sample], { ...all, state: "OH" }).length, 0);
  assert.equal(selectSchools([sample], { ...all, query: "not-a-real-school" }).length, 0);
  const women = selectSchools(catalog.schools, { ...all, gender: "W", state: "PA" });
  assert.ok(women.length > 0);
  assert.ok(women.every(r => r.school.state === "PA" && r.tags.every(t => t.endsWith("W"))));
});

test("distance and radius use straight-line miles and do not mutate school records", () => {
  assert.equal(distanceMiles(sample, sample), 0);
  assert.ok(Math.abs(distanceMiles({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }) - 69.094) < .02);
  assert.ok(Number.isFinite(distanceMiles({ lat: 90, lon: 0 }, { lat: -90, lon: 180 })));
  const before = JSON.stringify(catalog.schools);
  const result = selectSchools(catalog.schools, { ...all, near: { ...sample, label: "Pittsburgh" }, radiusMiles: 100 });
  assert.ok(result.length > 0);
  assert.ok(result.every(r => r.miles !== null && r.miles <= 100));
  assert.ok(result.every((r, i) => !i || r.miles! >= result[i - 1].miles!));
  assert.equal(JSON.stringify(catalog.schools), before);
});

test("state query and legacy fragment links initialize and preserve reload state", () => {
  assert.equal(readFilters("?state=PA", "", catalog.schools).state, "PA");
  assert.equal(readFilters("", "#st=PA", catalog.schools).state, "PA");
  assert.equal(readFilters("?state=OH", "#st=PA", catalog.schools).state, "PA");
  assert.equal(readFilters("", "#sel=BC", catalog.schools).state, "BC");
  assert.equal(readFilters("?state=invalid", "#div=D1,D1,NCWA&g=invalid&s=missing", catalog.schools).state, "");
  assert.deepEqual(readFilters("", "#div=D1,D1,NCWA&g=invalid&s=missing", catalog.schools).divisions, ["D1"]);
  assert.equal(readFilters("", "#s=missing", catalog.schools).school, "");
});

test("fragment coordinates reject empty, out of range, non-finite; radii bounded", () => {
  for (const near of ["91,0", "0,-181", "NaN,1", "Infinity,1", ",,invalid", " ,0"]) {
    assert.equal(readFilters("", `#near=${encodeURIComponent(near)}`, catalog.schools).near, null);
  }
  assert.equal(validCoordinates(90, 180), true);
  assert.equal(validCoordinates(0, -181), false);
  assert.equal(readFilters("", "#near=40,-75,Test&r=99999", catalog.schools).radiusMiles, 1000);
  assert.equal(readFilters("", "#near=40,-75,Test&r=-9", catalog.schools).radiusMiles, 10);
  assert.equal(readFilters("", "#near=40,-75,Test&t=180", catalog.schools).radiusMiles, 132);
});

test("share links roundtrip filters, selected school and optional location without leaking discarded state", () => {
  const filters = { ...all, divisions: ["D1", "D2"] as ("D1" | "D2")[], state: "PA", gender: "W" as const, query: "test & school", near: { lat: 40, lon: -75, label: "City, State" }, school: catalog.schools[0].slug, radiusMiles: 250 };
  assert.deepEqual(readFilters("", `#${serializeFilters(filters)}`, catalog.schools), filters);
  assert.ok(!serializeFilters({ ...filters, near: null }).includes("near="));
});

test("nearby schools ignore state/search/radius, honor division/gender and exclude origin", () => {
  const origin = catalog.schools.find(s => s.state === "PA")!;
  const neighbors = nearbySchools(catalog.schools, origin, { ...all, gender: "W", query: "impossible", state: "BC", radiusMiles: 1 });
  assert.equal(neighbors.length, 6);
  assert.ok(neighbors.every(r => r.school.slug !== origin.slug && r.tags.every(t => t.endsWith("W"))));
});

test("safe websites exclude executable protocols, credentials and legacy tool origins", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,foo", "//example.org", "https://user:pass@example.org", "https://logos.nwcatech.org/a", "https://old.workers.dev"]) assert.equal(safeWebsite(url), "");
  assert.equal(safeWebsite("https://example.edu/athletics"), "https://example.edu/athletics");
});

test("CSV contains matching public fields only and caller uses shared neutralizing writer", () => {
  const rows = csvRows(selectSchools([sample], { ...all, gender: "W" }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].length, 11);
  assert.match(String(rows[0][3]), /Women/);
  assert.doesNotMatch(String(rows[0][3]), /Men|Transitioning/);
  const page = readFileSync(new URL("../../client/src/pages/tools/ProgramsExplorer.tsx", import.meta.url), "utf8");
  assert.match(page, /downloadCsv\(`nwca-where-to-wrestle-/);
  assert.doesNotMatch(page, /dangerouslySetInnerHTML|<iframe|Forge/);
});

test("source screen-space topology uses unprojected geoPath and coordinates use Albers separately", () => {
  const topology = JSON.parse(readFileSync(new URL("../../data/nwca-public/where-to-wrestle/states.json", import.meta.url), "utf8"));
  const states = feature(topology, topology.objects.states) as ReturnType<typeof feature> & { features: { id: string; geometry: never }[] };
  assert.equal(states.features.length, 51);
  const pa = states.features.find(s => String(s.id).padStart(2, "0") === "42")!;
  const [[x0, y0], [x1, y1]] = geoPath().bounds(pa as never);
  assert.ok([x0, y0, x1, y1].every(Number.isFinite));
  assert.ok(x0 > 0 && x1 < 975 && y0 > 0 && y1 < 610);
  const projection = geoAlbersUsa().scale(1300).translate([487.5, 305]);
  assert.ok(catalog.schools.every(s => projection([s.lon, s.lat])));
  const offMap = catalog.schools.filter(s => s.state === "BC");
  assert.equal(offMap.length, 1);
  assert.equal(offMap[0].state, "BC");
  const map = readFileSync(new URL("../../client/src/features/where-to-wrestle/ProgramMap.tsx", import.meta.url), "utf8");
  assert.match(map, /!Object.values\(FIPS\).includes\(result.school.state\)/);
});
