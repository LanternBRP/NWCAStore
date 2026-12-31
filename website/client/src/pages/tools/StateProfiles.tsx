import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { Download, Printer, Share2, Search, ArrowLeft } from "lucide-react";
import NwcaToolLayout, { useMigrationData, PublicDataState, downloadCsv, toolInputClass, toolButtonClass } from "@/components/NwcaToolLayout";
import { STATE_MAP } from "@/data/stateWrestlingData";
import {
  type Catalog, type RouteState, type Layer, type CoverageFilter,
  STATES, parseRoute, serializeRoute, isCatalog, filterStates, coverageSummary, csvRows, CSV_COLUMNS,
} from "@/features/state-profiles/domain";
import { StateProfileMap } from "@/features/state-profiles/StateProfileMap";
import { Contacts, Directory, HistoricalSection, NationalResources, Participation, PrintSheet, StateResources } from "@/features/state-profiles/components";
import "@/features/state-profiles/styles.css";

const LAYERS: [Layer, string][] = [["all", "All profiles"], ["gaps", "Rep coverage"], ["b", "Latest boys participation"], ["g", "Latest girls participation"], ["sanctioned", "Historical girls sanctioned"], ["champ", "Historical girls championship"]];

export default function StateProfiles() {
  const result = useMigrationData<Catalog>("state-profiles/catalog.json");
  const [route, setRoute] = useState<RouteState>(() => parseRoute(window.location.hash, window.location.search));
  const [notice, setNotice] = useState("");
  const [copyFallback, setCopyFallback] = useState("");
  const detailRef = useRef<HTMLElement>(null);
  const catalog = isCatalog(result.data) ? result.data : null;
  const invalid = result.data !== null && !catalog;
  const matching = useMemo(() => catalog ? filterStates(catalog, route.q, route.coverage) : [], [catalog, route.q, route.coverage]);
  const summary = useMemo(() => catalog ? coverageSummary(catalog) : null, [catalog]);
  const selected = route.st ? STATE_MAP[route.st] : undefined;
  const profile = selected && catalog ? catalog.profiles[selected.name] : undefined;
  const update = (changes: Partial<RouteState>) => {
    setRoute(previous => {
      const next = { ...previous, ...changes };
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${serializeRoute(next)}`);
      return next;
    });
    setNotice(""); setCopyFallback("");
  };
  useEffect(() => {
    const sync = () => setRoute(parseRoute(window.location.hash, window.location.search));
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setRoute(previous => {
        const next = { ...previous, st: "" };
        window.history.replaceState(window.history.state, "", `${window.location.pathname}${serializeRoute(next)}`);
        return next;
      });
    };
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    window.addEventListener("keydown", escape);
    return () => { window.removeEventListener("hashchange", sync); window.removeEventListener("popstate", sync); window.removeEventListener("keydown", escape); };
  }, []);
  function pick(abbr: string) {
    update({ st: abbr, view: "map" });
    if (abbr && window.matchMedia("(max-width: 1023px)").matches) requestAnimationFrame(() => { detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); detailRef.current?.focus({ preventScroll: true }); });
  }
  async function share() {
    const url = `${window.location.origin}${window.location.pathname}${serializeRoute(route)}`;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(url);
      setNotice("Share link copied."); setCopyFallback("");
    } catch { setCopyFallback(url); setNotice("Clipboard access is unavailable. Select and copy the share link below."); }
  }
  function exportCsv() {
    if (!catalog) return;
    const rows = csvRows(catalog, matching);
    downloadCsv("nwca-state-profiles-2026-12-28.csv", CSV_COLUMNS, rows);
    setNotice(`Downloaded ${rows.length} public profiles matching the search and coverage filter. DC has no imported profile to export.`);
  }

  return <NwcaToolLayout title="State profiles" eyebrow="Scholastic wrestling · Contacts & data" description="Explore state representatives, associations, participation trends and college division counts. This public, read-only snapshot is not a live directory or an editing service." sourceDate="December 28, 2026 · Trends 2016–2026; historical school counts 2023–24">
    <div className="state-profiles-tool space-y-7">
      <PublicDataState loading={result.loading} error={result.error || (invalid ? "The state profile snapshot has an unsupported format. Please try again or contact NWCA." : "")} />
      {catalog && <>
        {summary && <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">{[[summary.representatives, "State representatives*"], [summary.states, "Imported state profiles"], [summary.gaps, "Profile states needing a rep"], ["2016–2026", "Participation years"]].map(([value, label]) => <div key={label} className="border border-white/15 bg-white/5 p-4"><dt className="font-condensed text-xs uppercase tracking-wide text-white/70">{label}</dt><dd className="mt-2 font-display text-3xl text-[#F5C842]">{value}</dd></div>)}</dl>}
        <p className="!mt-2 text-xs text-white/60">*Names deduplicated within each state; representatives serving multiple states count separately. DC has historical data but no imported profile.</p>
        {!Object.keys(catalog.profiles).length && <p role="status" className="border border-white/20 p-5">No public state profiles were supplied in this snapshot.</p>}
        <section className="sp-controls border border-white/15 bg-[#17214B]/45 p-4 md:p-5" aria-label="State profile controls">
          <div className="flex flex-wrap gap-2" role="group" aria-label="View">{(["map", "dir"] as const).map(view => <button key={view} className={`${toolButtonClass} ${route.view === view ? "border-[#F5C842] bg-[#F5C842]/10 text-[#F5C842]" : ""}`} aria-pressed={route.view === view} onClick={() => update({ view })}>{view === "map" ? "Map" : "Directory"}</button>)}<button className={`${toolButtonClass} ml-auto`} onClick={() => update({ st: "", q: "", coverage: "all" })}>All states / clear filters</button></div>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <label className="block text-sm"><span className="mb-2 block text-white/80">Choose a state</span><select aria-label="Choose a state" className={toolInputClass} value={route.st} onChange={event => pick(event.target.value)}><option value="">All states</option>{STATES.map(state => <option key={state.abbr} value={state.abbr}>{state.name} ({state.abbr}){!catalog.profiles[state.name] ? " · no imported profile" : ""}</option>)}</select></label>
            <label className="block text-sm"><span className="mb-2 flex items-center gap-2 text-white/80"><Search className="h-4 w-4" aria-hidden="true" />Search directory</span><input className={toolInputClass} type="search" value={route.q} maxLength={300} placeholder="State, abbreviation, rep or association" onChange={event => update({ q: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-2 block text-white/80">Representative coverage</span><select aria-label="Representative coverage" className={toolInputClass} value={route.coverage} onChange={event => update({ coverage: event.target.value as CoverageFilter })}><option value="all">All coverage</option><option value="both">Boys & girls represented</option><option value="gap">A representative is needed</option><option value="no-profile">No imported profile</option></select></label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2"><button className={toolButtonClass} onClick={exportCsv}><Download className="h-4 w-4" aria-hidden="true" />CSV</button><button className={toolButtonClass} onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden="true" />Print / PDF</button><button className={toolButtonClass} onClick={share}><Share2 className="h-4 w-4" aria-hidden="true" />Copy link</button><a className={`${toolButtonClass} ml-auto`} href="#about" onClick={event => { event.preventDefault(); document.getElementById("about")?.scrollIntoView({ behavior: "smooth" }); }}>About the data</a></div>
          <p className="mt-3 text-xs text-white/65">CSV exports all matching public profiles, regardless of the selected state. Print produces the selected map profile, or the filtered directory.</p>
          <p role="status" className="mt-2 text-sm text-[#F5C842]">{notice}</p>
          {copyFallback && <label className="mt-3 block text-sm">Share link<input readOnly value={copyFallback} className={`${toolInputClass} mt-2`} onFocus={event => event.target.select()} /></label>}
        </section>
        <p role="status" className="text-sm text-white/70">{matching.length} matching states / regions{route.st && !matching.some(state => state.abbr === route.st) ? ". The selected state is outside your current directory filter." : "."}</p>
        {route.view === "map" ? <>
          <label className="block max-w-xl text-sm"><span className="mb-2 block text-white/80">Map layer</span><select aria-label="Map layer" className={toolInputClass} value={route.layer} onChange={event => update({ layer: event.target.value as Layer })}>{LAYERS.map(([value, label]) => <option key={value} value={value}>{label}{value === "sanctioned" || value === "champ" ? " · May 2025" : ""}</option>)}</select></label>
          {!matching.length && <p className="border border-white/20 p-4 text-white/75">No states match. Clear the directory search or coverage filter to restore the map.</p>}
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"><StateProfileMap catalog={catalog} selected={route.st} layer={route.layer} matches={matching} pick={pick} />
            <section ref={detailRef} tabIndex={-1} className="scroll-mt-24 space-y-5 focus:outline-none" aria-label="Selected state profile">
              {selected ? <><div className="border-b border-white/15 pb-4"><button className={toolButtonClass} onClick={() => pick("")}><ArrowLeft className="h-4 w-4" aria-hidden="true" />All states</button><h2 className="mt-5 font-display text-4xl uppercase">{selected.name} <span className="text-[#F5C842]">{selected.abbr}</span></h2></div>{profile ? <Contacts profile={profile} /> : <div className="border border-white/20 p-5"><h3 className="font-display text-2xl">No imported profile</h3><p className="mt-3 text-sm leading-relaxed text-white/75">The source has no public state profile or trend series for {selected.name}. This does not mean there are no representatives. Existing historical school data and any supplied college count remain available below.</p></div>}<StateResources catalog={catalog} state={selected} profile={profile} /></> : <><section className="border border-white/15 bg-[#17214B]/35 p-6"><h2 className="font-display text-3xl uppercase">Start with a state</h2><p className="mt-3 text-sm leading-relaxed text-white/75">Choose a state on the map or use the menu to see contacts, participation trends, original report references and college division counts. The directory searches public representative and organization names.</p><button className={`${toolButtonClass} mt-4`} onClick={() => update({ view: "dir" })}>Open directory</button><p className="mt-5 text-sm text-white/70">Looking for a coaching opportunity? <Link className="text-[#F5C842] underline" href="/grow/career-center">Visit the career center</Link>. This snapshot does not offer a live jobs backend.</p></section><NationalResources /></>}
            </section>
          </div>
          {selected && <><Participation catalog={catalog} state={selected} /><HistoricalSection states={[selected]} /><NationalResources /></>}
        </> : <Directory catalog={catalog} states={matching} pick={pick} />}
        {(!selected || route.view === "dir") && <details className="border border-white/15 p-5"><summary className="cursor-pointer font-condensed text-base uppercase text-[#F5C842]">View separately dated historical schools & girls status</summary><div className="mt-5"><HistoricalSection states={matching} pick={pick} /></div></details>}
        <section id="about" className="scroll-mt-24 border-t border-white/20 pt-6 text-sm leading-relaxed text-white/70"><h2 className="font-display text-2xl uppercase text-white">About the data</h2><p className="mt-3">Public state representatives, associations and report references come from NWCA’s static state-profiles records exported December 28, 2026. Participation comes from the NWCA 2016–2026 high school workbooks (OPC and NFHS). Zero or null entries mean no season, no data reported, or unavailable; they are shown as gaps, not zero wrestlers. {catalog.trends.note}</p><p className="mt-3">College division totals have no underlying update date or stated gender coverage. Historical school counts and participation remain labeled 2023–24, with girls sanctioning / championships dated May 2025. No login, editing, imports, contact updates or job posting is available here. Staff-maintained changes and future refreshes require a separately configured update process.</p><p className="mt-3">Confirm contacts with the organization. Questions or updates: <a href="mailto:technology@nwca.cc" className="text-[#F5C842] underline">technology@nwca.cc</a> · <a href="tel:7176538009" className="text-[#F5C842] underline">717-653-8009</a>.</p></section>
        <PrintSheet catalog={catalog} selected={route.view === "map" ? selected : undefined} states={matching} />
      </>}
    </div>
  </NwcaToolLayout>;
}
