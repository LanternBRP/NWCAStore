import { useState } from "react";
import { useMigrationData, PublicDataState, downloadCsv, toolButtonClass, toolInputClass } from "@/components/NwcaToolLayout";
import { Empty, External, Pager, Photo, Section, SelectField } from "./components";
import { groupRounds, historyRows, titleCounts, winnerName } from "./model";
import type { BracketArchive, Catalog } from "./types";

export function ResultsArchive({ catalog, year, division, update }: {
  catalog: Catalog; year: string; division: string; update: (values: Record<string, string>) => void;
}) {
  const years = catalog.history.years;
  const names = Array.from(new Set(years.flatMap(y => y.divisions.map(d => d.division)))).sort();
  const selectedYear = years.some(y => String(y.year) === year) ? year : "all";
  const selectedDivision = names.includes(division) ? division : "all";
  const [page, setPage] = useState(1);
  const rows = historyRows(years, selectedYear, selectedDivision);
  const pageSize = 40;
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  const titles = titleCounts(years, selectedDivision);
  return <div className="space-y-6"><Section title="National Duals results history">
    <p className="mb-5 text-sm text-white/75">{years.length} supplied years, 2002–2026. Not every intervening year or division is represented. Results are a read-only source snapshot, not live scoring.</p>
    <div className="mb-5 grid gap-4 sm:grid-cols-3"><SelectField label="Results year" value={selectedYear} onChange={value => { setPage(1); update({ year: value }); }}><option value="all">All supplied years</option>{years.map(y => <option key={y.year} value={y.year}>{y.year}</option>)}</SelectField><SelectField label="Historical division" value={selectedDivision} onChange={value => { setPage(1); update({ histdiv: value }); }}><option value="all">All historical divisions</option>{names.map(name => <option key={name} value={name}>{name}</option>)}</SelectField><button className={`${toolButtonClass} self-end`} disabled={!rows.length} onClick={() => downloadCsv("national-duals-history.csv", ["Year", "Division", "Place", "Team"], rows.map(r => [r.year, r.division, r.place, r.team]))}>Download filtered CSV</button></div>
    {!rows.length ? <Empty /> : <><div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><caption className="sr-only">Filtered historical National Duals placings</caption><thead className="bg-[#17214B]"><tr>{["Year", "Division", "Place", "Team"].map(h => <th key={h} scope="col" className="p-3">{h}</th>)}</tr></thead><tbody>{rows.slice((current - 1) * pageSize, current * pageSize).map((r, i) => <tr key={i} className="border-b border-white/10"><td className="p-3">{r.year}</td><td className="p-3">{r.division}</td><td className="p-3 text-[#F5C842]">{r.place}</td><td className="p-3 font-medium">{r.team}</td></tr>)}</tbody></table></div><Pager page={current} size={pageSize} count={rows.length} onChange={setPage} /></>}
    {Array.from(new Set(rows.map(r => r.source).filter(Boolean))).map(url => <External key={url} href={url} className="mt-4 inline-block text-sm text-[#F5C842] underline">NWCA results source article</External>)}
  </Section><Section title="Titles in the supplied history"><p className="mb-4 text-sm text-white/65">Counts across all supplied years{selectedDivision !== "all" ? ` · ${selectedDivision}` : " and divisions"}. School names are counted exactly as recorded; historical aliases are not silently merged.</p><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{titles.map(t => <div key={t.team} className="flex justify-between gap-4 border-b border-white/10 py-2 text-sm"><span>{t.team}</span><span className="text-[#F5C842]">{t.titles}</span></div>)}</div></Section>
    <Section title="Event recaps"><div className="grid gap-5 md:grid-cols-2">{catalog.recaps.map(recap => <article key={recap.year}><Photo asset={recap.photo} alt={`${recap.year} National Duals`} className="mb-4 h-44 w-full object-cover" /><h3 className="font-display text-2xl">{recap.year} · {recap.headline}</h3><p className="my-2 text-sm text-white/65">{recap.venue}</p>{recap.champions.map(c => <p className="text-sm" key={c.division}>{c.division}: <strong>{c.team}</strong></p>)}<External href={recap.recapUrl} className="mt-4 inline-block text-sm text-[#F5C842] underline">NWCA external recap / event source</External></article>)}</div></Section>
  </div>;
}

export function HistoricalBrackets({ year, division, update }: {
  year: string; division: string; update: (values: Record<string, string>) => void;
}) {
  const state = useMigrationData<BracketArchive>("duals/bracket-archive.json");
  const [zoom, setZoom] = useState("100");
  const [query, setQuery] = useState("");
  const archive = state.data;
  const selected = archive?.years.find(y => String(y.year) === year) || archive?.years[0];
  const divisionId = selected?.divisions.some(d => d.id === division) ? division : "all";
  const divisions = selected?.divisions.filter(d => divisionId === "all" || d.id === divisionId) || [];
  const needle = query.trim().toLowerCase();
  const filtered = divisions.map(d => ({ ...d, brackets: d.brackets.map(b => ({ ...b,
    bouts: b.bouts.filter(bout => !needle || `${bout.t.n} ${bout.b.n} ${bout.r}`.toLowerCase().includes(needle)),
  })).filter(b => b.bouts.length) })).filter(d => d.brackets.length);
  return <Section title="Historic scored brackets"><PublicDataState {...state} />{selected && <>
    <p className="mb-5 text-sm text-white/75">{archive?.years.length} supplied bracket years (2015–2026). Scored public archive attributed to FloWrestling; {selected.year} · {selected.venue}. This is historical data, not the 2027 draw. Some years/divisions are absent.</p>
    <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><SelectField label="Bracket year" value={String(selected.year)} onChange={value => update({ year: value, div: "all" })}>{archive?.years.map(y => <option key={y.year} value={y.year}>{y.year}</option>)}</SelectField><SelectField label="Archived division" value={divisionId} onChange={value => update({ div: value })}><option value="all">All divisions this year</option>{selected.divisions.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</SelectField><label className="text-sm text-white/80"><span className="mb-2 block">Team or round</span><input type="search" className={toolInputClass} value={query} onChange={e => setQuery(e.target.value)} placeholder="Search archived bouts" /></label><SelectField label="Bracket text size" value={zoom} onChange={setZoom}>{[85, 100, 115, 130].map(z => <option key={z} value={z}>{z}%</option>)}</SelectField></div>
    <button className={`${toolButtonClass} mb-6`} disabled={!filtered.length} onClick={() => downloadCsv(`national-duals-${selected.year}-bouts.csv`, ["Year", "Division", "Bracket", "Round", "Match", "Top team", "Top score", "Bottom team", "Bottom score", "Recorded winner"], filtered.flatMap(d => d.brackets.flatMap(b => b.bouts.map(m => [selected.year, d.name, b.label, m.r, m.m, m.t.n, m.ts, m.b.n, m.bs, winnerName(m)]))))}>Download filtered bout CSV</button>
    {!filtered.length && <Empty>No archived bouts match these filters.</Empty>}
    <div className="space-y-10">{filtered.map(d => <article key={d.id}><h3 className="mb-4 font-display text-3xl uppercase">{d.name}</h3>{!needle && d.places.length > 0 && <details className="mb-5 border border-white/15 p-4"><summary className="cursor-pointer font-bold hover:text-[#F5C842]">Final standings · {d.places.length} teams</summary><ol className="mt-4 list-inside list-decimal space-y-1 text-sm">{d.places.map((p, i) => <li key={i}>{p}</li>)}</ol></details>}
      {d.brackets.map((bracket, index) => <section key={index} className="mb-7"><h4 className="mb-3 font-bold text-[#F5C842]">{bracket.label}</h4><div tabIndex={0} role="region" aria-label={`${d.name} ${bracket.label} rounds; scroll horizontally`} className="overflow-x-auto border border-white/10 p-3 focus-visible:outline-2 focus-visible:outline-[#F5C842]"><div className="flex min-w-max items-start gap-4" style={{ fontSize: `${Number(zoom) / 100}rem` }}>{groupRounds(bracket.bouts).map(group => <div key={group.round} className="w-[18em] space-y-3"><h5 className="font-bold">{group.round}</h5>{group.bouts.map((bout, i) => <div key={`${bout.m}-${i}`} className="border border-white/20 bg-[#0A1628] p-3"><p className="mb-2 text-[0.7em] text-white/60">Match {bout.m}{bout.p > 0 ? ` · Place ${bout.p}` : ""}</p>{(["t", "b"] as const).map(side => <div key={side} className={`flex items-center justify-between gap-2 border-t border-white/10 py-2 text-[0.85em] ${bout.w === side ? "font-bold text-[#F5C842]" : "text-white/85"}`}><span className="flex items-center gap-2"><Photo asset={bout[side].s ? `logos/${bout[side].s}.png` : ""} alt="" className="h-7 w-7 shrink-0 bg-white p-0.5 object-contain" />{bout[side].n || "Not supplied"}</span><span>{side === "t" ? bout.ts : bout.bs}</span></div>)}<p className="sr-only">Recorded winner: {winnerName(bout)}</p></div>)}</div>)}</div></div></section>)}
    </article>)}</div>
  </>}{!state.loading && !state.error && !selected && <Empty>No public historic brackets were supplied.</Empty>}</Section>;
}
