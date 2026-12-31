import { describe, expect, it } from "vitest";
import { migrationAsset, migrationCsvCell } from "../../client/src/components/NwcaToolLayout";

describe("shared imported-tool boundaries", () => {
  it("resolves a transferred logo to this project's public storage", () => {
    expect(migrationAsset("logos/adams-state-university.png")).toMatch(/^\/manus-storage\/public\//);
  });
  it("does not fall back to an unknown legacy logo or arbitrary URL", () => {
    expect(migrationAsset("https://logos.nwcatech.org/not-in-export.png")).toBe("");
    expect(migrationAsset("https://example.org/tracking.png")).toBe("");
    expect(migrationAsset(undefined)).toBe("");
  });
  it("escapes CSV quotes, commas, and nulls", () => {
    expect(migrationCsvCell('School, "West"')).toBe('"School, ""West"""');
    expect(migrationCsvCell(null)).toBe('""');
    expect(migrationCsvCell(12)).toBe('"12"');
  });
  it("neutralizes spreadsheet formula prefixes", () => {
    for (const input of ["=1+1", "+SUM(A1)", "@SUM(A1)", "-1+1", "\t=2", "\r=2"]) {
      expect(migrationCsvCell(input).startsWith('"\'')).toBe(true);
    }
  });
});
