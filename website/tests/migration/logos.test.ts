import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { filterLogoSchools, logoPreviewKey, logoDownloadName, logoDivisionLabels, parseLogoFilters, type LogoSchool, type LogoFilters, type LogoCatalog } from "../../client/src/features/logos/catalog";

const school = (values: Partial<LogoSchool> = {}): LogoSchool => ({
  slug: "alpha-university", school: "Alpha University", state: "PA", category: "active", note: null,
  aliases: [], divisions: ["Division I Men"], ncwa_divisions: [], logo: "logos/a.png",
  logo_on_light: "logos/a.png", logo_on_dark: "logos/dark.png", ...values,
});
const filters = (values: Partial<LogoFilters> = {}): LogoFilters => ({ query: "", division: "all", view: "active", background: "light", ...values });

test("current and archive categories are distinct; archive ignores division selection", () => {
  const schools = [school(), school({ category: "ncwa" }), school({ category: "dropped" }), school({ category: "closed" })];
  assert.equal(filterLogoSchools(schools, filters()).length, 2);
  assert.equal(filterLogoSchools(schools, filters({ view: "archive", division: "NAIA" })).length, 2);
});

test("NCWA exception preserves source behavior even for an archived institution", () => {
  const schools = [school({ category: "dropped", ncwa_divisions: ["NCWA D-I"] }), school()];
  assert.equal(filterLogoSchools(schools, filters()).length, 1);
  assert.equal(filterLogoSchools(schools, filters({ division: "NCWA" }))[0].category, "dropped");
});

test("gendered divisions match exactly or on word boundary, not D-I versus D-II/D-III", () => {
  const schools = [school(), school({ divisions: ["Division II Women"] }), school({ divisions: ["Division III Men"] }), school({ divisions: ["3C2A Women"] })];
  assert.equal(filterLogoSchools(schools, filters({ division: "Division I" })).length, 1);
  assert.equal(filterLogoSchools(schools, filters({ division: "Division II" })).length, 1);
  assert.equal(filterLogoSchools(schools, filters({ division: "3C2A" })).length, 1);
});

test("search supports school, state, spaced slug, public aliases and Unicode", () => {
  const schools = [school({ school: "Université Alpha", slug: "university-alpha", aliases: ["Alpha Bears"] })];
  for (const query of [" UNIVERSITÉ ", "universite", "pa", "university alpha", "BEARS"]) {
    assert.equal(filterLogoSchools(schools, filters({ query })).length, 1, query);
  }
  assert.equal(filterLogoSchools(schools, filters({ query: "not a match" })).length, 0);
});

test("variant selection and filename preserve primary fallback and dark suffix", () => {
  assert.equal(logoPreviewKey(school(), "dark"), "logos/dark.png");
  assert.equal(logoPreviewKey(school({ logo_on_dark: null }), "dark"), "logos/a.png");
  assert.equal(logoPreviewKey(school({ logo: null, logo_on_light: null }), "light"), null);
  assert.equal(logoDownloadName(school(), "dark"), "alpha-university-dark.png");
  assert.equal(logoDownloadName(school(), "light"), "alpha-university.png");
  assert.equal(logoDownloadName(school({ logo_on_dark: "logos/a.png" }), "dark"), "alpha-university.png");
});

test("public division metadata deduplicates and hides NCWA labels in archive mode", () => {
  const row = school({ divisions: ["NCWA D-I"], ncwa_divisions: ["NCWA D-I", "NCWA D-II"] });
  assert.deepEqual(logoDivisionLabels(row, "active"), ["NCWA D-I", "NCWA D-II"]);
  assert.deepEqual(logoDivisionLabels(row, "archive"), ["NCWA D-I"]);
});

test("shareable filter queries validate unrecognized input and preserve valid deep links", () => {
  assert.deepEqual(parseLogoFilters(new URLSearchParams("division=invalid&view=admin&background=blue")), filters());
  assert.deepEqual(parseLogoFilters(new URLSearchParams("q=alpha&division=NAIA&view=archive&background=dark")), filters({ query: "alpha", division: "NAIA", view: "archive", background: "dark" }));
});

test("real snapshot current/archive/NCWA selectors preserve counts and the source exception", () => {
  const catalog = JSON.parse(readFileSync(new URL("../../data/nwca-public/logos/catalog.json", import.meta.url), "utf8")) as LogoCatalog;
  assert.equal(filterLogoSchools(catalog.schools, filters()).length, 579);
  assert.equal(filterLogoSchools(catalog.schools, filters({ view: "archive" })).length, 134);
  const ncwa = filterLogoSchools(catalog.schools, filters({ division: "NCWA" }));
  assert.equal(ncwa.length, 102);
  assert.equal(ncwa.filter(row => row.category === "dropped" || row.category === "closed").length, 5);
  assert.equal(catalog.schools.find(row => row.slug === "university-of-southern-california")?.logo, null);
});
