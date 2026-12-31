import { Fragment, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { ChevronLeft, ChevronRight, Download, Link as LinkIcon, Search } from "lucide-react";
import { useMigrationData, PublicDataState, migrationAsset, downloadCsv, toolInputClass, toolButtonClass } from "@/components/NwcaToolLayout";
import { buildLogoIndex, type LogoSchool } from "./logos";
import { columnsFor, divisionFrom, exportRows, filterRows, isIndividual, isRegional, kindName, movement, plainText, pollChanges, pollNames, prettyDate, rankLabel, releasesFor, resolveSelection, selectionUrl, weightsFor, type RankingCatalog, type RankingRelease, type RankingRow, type ReleaseRows, type Selection } from "./domain";

export default function RankingsArchive({ catalog }: { catalog: RankingCatalog }) {
  const [path, navigate] = useLocation();
  const query = useSearch();
  const selection = resolveSelection(catalog, new URLSearchParams(query), path);
  const [search, setSearch] = useState("");
  const releases = releasesFor(catalog, selection);
  const current = releases.find(r => r.release_date === selection.release);
  const index = releases.findIndex(r => r.id === current?.id);
  const names = pollNames(releases);
  const division = divisionFrom(selection.division, catalog)!;
  const availableDivisions = catalog.divisions.filter(d => !d.starts || selection.season >= d.starts);
  const change = (patch: Partial<Selection>) => {
    const next = { ...selection, ...patch };
    if (patch.division || patch.season || patch.type) next.release = "";
    if (patch.division) {
      const d = divisionFrom(patch.division, catalog)!;
      const seasons = Array.from(new Set(catalog.releases.filter(r => r.division === d.name).map(r => r.season))).sort().reverse();
      if (!seasons.includes(next.season) && seasons.length) next.season = seasons[0];
      if (!d.types.includes(next.type)) next.type = d.types.find(t => catalog.releases.some(r => r.division === d.name && r.season === next.season && r.ranking_type === t)) || d.types[0];
      next.weight = "";
    }
    const normalized = resolveSelection(catalog, new URLSearchParams(selectionUrl(catalog, next).split("?")[1]));
    navigate(selectionUrl(catalog, normalized));
    if (patch.division || patch.season || patch.type) setSearch("");
  };
  const seasonOptions = Array.from(new Set([...catalog.seasons, selection.season])).sort().reverse();
  const groups = ["Team", "Individual"].filter(group => division.types.some(t => isIndividual(t) === (group === "Individual")));
  const activeGroup = isIndividual(selection.type) ? "Individual" : "Team";
  return <div className="space-y-6 rankings-module">
    <section aria-label="Rankings filters" className="border border-white/15 bg-[#17214B]/40 p-4 md:p-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-2 text-sm"><span className="font-condensed uppercase tracking-widest text-white/75">Division</span>
          <select className={toolInputClass} value={selection.division} onChange={e => change({ division: e.target.value })}>{availableDivisions.map(d => <option key={d.name} value={d.name}>{d.name}</option>)}</select></label>
        <label className="space-y-2 text-sm"><span className="font-condensed uppercase tracking-widest text-white/75">Season</span>
          <select className={toolInputClass} value={selection.season} onChange={e => change({ season: e.target.value })}>{seasonOptions.map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="space-y-2 text-sm"><span className="font-condensed uppercase tracking-widest text-white/75">Ranking type</span>
          <select className={toolInputClass} value={selection.type} onChange={e => change({ type: e.target.value })}>{division.types.map(t => <option key={t} value={t}>{kindName(t)}{catalog.releases.some(r => r.division === selection.division && r.season === selection.season && r.ranking_type === t) ? "" : " — no release"}</option>)}</select></label>
        <label className="space-y-2 text-sm"><span className="font-condensed uppercase tracking-widest text-white/75">Release date</span>
          <select className={toolInputClass} value={current?.release_date || ""} disabled={!current} onChange={e => change({ release: e.target.value })}>{current ? releases.map(r => <option key={r.id} value={r.release_date}>{r.release_date} · {names.get(r.id)}</option>) : <option value="">No published release</option>}</select></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {groups.map(group => <button type="button" key={group} aria-pressed={activeGroup === group} className={`${toolButtonClass} ${activeGroup === group ? "!border-[#F5C842] !text-[#F5C842]" : ""}`} onClick={() => {
          if (activeGroup !== group) change({ type: division.types.find(t => isIndividual(t) === (group === "Individual") && catalog.releases.some(r => r.division === selection.division && r.season === selection.season && r.ranking_type === t)) || division.types.find(t => isIndividual(t) === (group === "Individual"))!, weight: "" });
        }}>{group}</button>)}
        <div className="ml-auto flex gap-2">
          <button type="button" className={toolButtonClass} disabled={index < 0 || index >= releases.length - 1} onClick={() => change({ release: releases[index + 1].release_date })}><ChevronLeft className="h-4 w-4" /> Older</button>
          <button type="button" className={toolButtonClass} disabled={index <= 0} onClick={() => change({ release: releases[index - 1].release_date })}>Newer <ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
    </section>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs uppercase tracking-widest text-[#F5C842]">Published archive · read only</p><h2 className="mt-2 font-display text-3xl uppercase md:text-4xl">{selection.division}</h2><p className="mt-2 text-sm text-white/65">{selection.season} · {kindName(selection.type)}</p></div>
      <p className="text-xs text-white/60">{catalog.release_count.toLocaleString()} releases · {catalog.seasons.length} seasons in the full archive</p></div>
    {current ? <ReleaseTable key={current.id} catalog={catalog} release={current} previous={releases[index + 1]} selection={selection} search={search} setSearch={setSearch} onWeight={weight => change({ weight })} /> :
      <div className="border border-white/15 p-8 text-white/75" role="status">No published rankings for this division, season and type in this snapshot. Choose another season or ranking type.</div>}
    <p className="max-w-4xl text-xs leading-relaxed text-white/55">This archive was frozen December 28, 2026 at 22:26:41 UTC. Rankings retain their original release dates; this is not a live poll service. NCAA D3 Women begins in 2027–28 and is unavailable in earlier seasons. Staff editing, preview, imports, automatic publication, video reels and companion matchups are not part of this public snapshot.</p>
  </div>;
}

function ReleaseTable({ catalog, release, previous, selection, search, setSearch, onWeight }: {
  catalog: RankingCatalog; release: RankingRelease; previous?: RankingRelease; selection: Selection;
  search: string; setSearch: (value: string) => void; onWeight: (value: string) => void;
}) {
  const { data, error, loading } = useMigrationData<ReleaseRows>(release.file);
  const logos = useMigrationData<{ schools: LogoSchool[] }>("rankings/logos.json");
  const logoFor = useMemo(() => buildLogoIndex(logos.data?.schools || []), [logos.data]);
  const [copyMessage, setCopyMessage] = useState("");
  const rows = data?.release_id === release.id ? data.rows : [];
  const individual = isIndividual(release.ranking_type);
  const regional = isRegional(release.ranking_type);
  const weights = weightsFor(rows);
  const activeWeight = weights.includes(selection.weight) ? selection.weight : weights[0] || "";
  const displayed = filterRows(rows, release.ranking_type, activeWeight, search);
  const columns = columnsFor(release, rows, activeWeight);
  const list = exportRows(rows, release.ranking_type, displayed);
  const path = selectionUrl(catalog, selection, activeWeight);
  const filename = `${selection.division}-${selection.type}-${release.release_date}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const downloadText = () => {
    const url = URL.createObjectURL(new Blob([plainText(release, list, `${window.location.origin}${path}`)], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `${filename}.txt`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const csv = () => {
    // Use the entire release's populated source columns for an all-weight export.
    const allColumns = columnsFor(release, individual ? rows : displayed);
    const csvColumns = individual && !allColumns.some(c => c.key === "weight") ? [{ key: "weight" as const, label: "Weight" }, ...allColumns] : allColumns;
    downloadCsv(`${filename}.csv`, csvColumns.map(c => c.label), list.map(row => csvColumns.map(c => c.key === "rank" ? rankLabel(row, rows, regional) : row[c.key])));
  };
  function schoolCell(name: string) {
    const school = logoFor(name, selection.division);
    const src = migrationAsset(school?.logo_on_dark || school?.logo);
    return <span className="flex min-w-44 items-center gap-3">{src && <img src={src} alt="" className="h-8 w-8 shrink-0 object-contain" loading="lazy" onError={e => { e.currentTarget.style.display = "none"; }} />}<span>{name || "—"}</span></span>;
  }
  function cell(key: keyof RankingRow, row: RankingRow) {
    if (key === "rank") return <span className="font-bold text-[#F5C842]">{rankLabel(row, rows, regional)}</span>;
    if (key === "name") return individual ? row.name : schoolCell(row.name);
    if (key === "school" && individual) return schoolCell(row.school);
    if (key === "previous") {
      const diff = movement(row);
      return <span className="whitespace-nowrap">{row.previous || "—"}{diff !== null && diff !== 0 && <span aria-label={`${diff > 0 ? "up" : "down"} ${Math.abs(diff)}`} className={`ml-2 text-xs ${diff > 0 ? "text-emerald-300" : "text-rose-300"}`}>{diff > 0 ? "▲" : "▼"}{Math.abs(diff)}</span>}</span>;
    }
    return row[key] || "—";
  }
  return <section className="border border-white/15 bg-[#101e34]" aria-label="Published ranking table">
    <div className="flex flex-wrap items-start justify-between gap-5 border-b border-white/15 p-4 md:p-6">
      <div><h3 className="font-display text-2xl uppercase">{kindName(release.ranking_type)}</h3><p className="mt-2 text-sm text-white/80">{prettyDate(release.release_date)}{release.week_label ? ` · ${release.week_label}` : ""}</p><p className="mt-2 max-w-xl text-xs text-white/60">Source: {release.source_url ? <a className="underline decoration-white/40 underline-offset-4 hover:text-[#F5C842]" href={release.source_url} target="_blank" rel="noopener noreferrer">{release.source || "Published coaches poll"}</a> : release.source || "Published coaches poll"}</p>{selection.division.startsWith("NCAA") && <p className="mt-1 text-xs text-white/60">Presented by Theraworx Protect</p>}</div>
      <div className="flex flex-wrap gap-2"><button type="button" className={toolButtonClass} disabled={!rows.length || loading || !!error} onClick={csv}><Download className="h-4 w-4" /> CSV</button><button type="button" className={toolButtonClass} disabled={!rows.length || loading || !!error} onClick={downloadText}><Download className="h-4 w-4" /> TXT</button><button type="button" className={toolButtonClass} onClick={async () => { try { await navigator.clipboard.writeText(`${window.location.origin}${path}`); setCopyMessage("Link copied"); } catch { setCopyMessage("Copy the link from your browser address bar."); } }}><LinkIcon className="h-4 w-4" /> Share</button></div>
    </div>
    {copyMessage && <p role="status" className="px-6 pt-3 text-sm text-[#F5C842]">{copyMessage}</p>}
    <div className="space-y-4 p-4 md:px-6"><label className="relative block max-w-md"><span className="sr-only">Search rankings by athlete, school, team or region</span><Search aria-hidden="true" className="absolute left-3 top-3 h-4 w-4 text-white/60" /><input type="search" className={`${toolInputClass} pl-9`} value={search} onChange={e => setSearch(e.target.value)} placeholder={individual ? "Search athlete, school or region…" : "Search team or conference…"} /></label>
      {individual && weights.length > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label="Weight class">{weights.map(w => <button type="button" key={w} className={`${toolButtonClass} ${activeWeight === w ? "!border-[#F5C842] !bg-[#F5C842] !text-[#0A1628]" : ""}`} aria-pressed={activeWeight === w} onClick={() => onWeight(w)}>{w}<span className="sr-only"> pounds</span></button>)}</div>}
      {individual && <p className="text-xs text-white/60">Weight classes follow this release. CSV and TXT include all weights; team downloads follow the current search.</p>}
      <PublicDataState loading={loading} error={error} />
    </div>
    {!loading && !error && <>
      <div className="max-h-[70vh] overflow-auto" tabIndex={0} role="region" aria-label="Rankings table; scroll horizontally for all columns">
        <table className="w-full min-w-[640px] text-left text-sm"><caption className="sr-only">{selection.division}, {selection.season}, {release.ranking_type}, {release.release_date}{individual && activeWeight ? `, ${activeWeight} pounds` : ""}</caption>
          <thead className="sticky top-0 z-10 bg-[#17214B]"><tr>{columns.map(c => <th scope="col" key={c.key} className="whitespace-nowrap border-b border-white/20 px-4 py-4 font-condensed text-xs uppercase tracking-widest">{c.label}</th>)}</tr></thead>
          <tbody>{displayed.length ? displayed.map((row, i) => <Fragment key={`${row.conference}-${row.rank}-${row.name}-${i}`}>
            {regional && (i === 0 || row.conference !== displayed[i - 1]?.conference) && <tr className="bg-[#17214B]/70"><th scope="rowgroup" colSpan={columns.length} className="border-y border-white/10 px-4 py-3 text-[#F5C842]">{row.conference || "Region not specified"}</th></tr>}
            <tr className="border-b border-white/10 even:bg-white/[0.025] hover:bg-white/[0.055]">{columns.map(c => c.key === "name" ? <th scope="row" key={c.key} className="px-4 py-3 font-semibold">{cell(c.key, row)}</th> : <td key={c.key} className="px-4 py-3">{cell(c.key, row)}</td>)}</tr>
          </Fragment>) : <tr><td colSpan={Math.max(columns.length, 1)} className="p-8 text-center text-white/70">{search ? "No rankings match your search. Clear or change the search to see the table." : "This release has no rows for the selected weight class."}</td></tr>}</tbody>
        </table>
      </div>
      <div className="space-y-3 border-t border-white/15 p-4 text-sm md:p-6">
        <p className="text-xs text-white/65" role="status">{displayed.length} {individual ? "athletes" : "teams"} shown · {rows.length} rows in this release. T = tied rank; HM = honorable mention. Previous values are retained as published.</p>
        {!individual && release.receiving_votes && <p><strong className="text-[#F5C842]">Receiving votes:</strong> {release.receiving_votes}</p>}
        {!individual && previous && <PollComparison currentRows={rows} previous={previous} />}
      </div>
    </>}
  </section>;
}

function PollComparison({ currentRows, previous }: { currentRows: RankingRow[]; previous: RankingRelease }) {
  const { data, error, loading } = useMigrationData<ReleaseRows>(previous.file);
  if (loading) return <p className="text-xs text-white/60">Loading previous-poll comparison…</p>;
  if (error || !data || data.release_id !== previous.id) return <p className="text-xs text-white/60">Previous-poll comparison is unavailable.</p>;
  const changes = pollChanges(currentRows, data.rows);
  return <div className="space-y-2 text-white/75"><p className="text-xs text-white/55">Compared with {prettyDate(previous.release_date)} in the same season and poll.</p><p><strong className="text-white">New to poll:</strong> {changes.added.join(", ") || "None"}</p><p><strong className="text-white">Dropped from poll:</strong> {changes.dropped.join(", ") || "None"}</p></div>;
}
