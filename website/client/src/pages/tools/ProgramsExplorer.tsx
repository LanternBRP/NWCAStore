import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Download, ExternalLink, LocateFixed, MapPin, Printer, Search, Share2, X } from "lucide-react";
import NwcaToolLayout, { useMigrationData, PublicDataState, migrationAsset, downloadCsv, toolInputClass, toolButtonClass } from "@/components/NwcaToolLayout";
import ProgramMap, { type StatesTopology } from "@/features/where-to-wrestle/ProgramMap";
import { CONTROL, CSV_COLUMNS, DIVISIONS, SIZE, STATE_NAMES, csvRows, defaultFilters, legendSelection, matrixCount, nearbySchools, parseTag, readFilters, safeWebsite, selectSchools, serializeFilters, tagLabel, validCoordinates, type Catalog, type Filters, type Near, type ProgramTag, type School, type SchoolResult } from "@/features/where-to-wrestle/domain";
import "@/features/where-to-wrestle/where-to-wrestle.css";

function Logo({ school }: { school: School }) {
  const url = migrationAsset(school.logo);
  return <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-white p-1">{url ? <img src={url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" onError={e => { e.currentTarget.style.visibility = "hidden"; }} /> : <MapPin className="text-[#17214B]" size={22} />}</span>;
}
function Tags({ tags }: { tags: ProgramTag[] }) {
  return <div className="mt-2 flex flex-wrap gap-1">{tags.map(tag => <span key={tag} className="border border-white/20 px-1.5 py-0.5 text-[10px]" style={{ color: DIVISIONS.find(d => d.id === parseTag(tag).division)?.color }}>{tagLabel(tag)}</span>)}</div>;
}
function SchoolRow({ result, onSelect }: { result: SchoolResult; onSelect: (slug: string) => void }) {
  const { school, tags, miles } = result;
  return <button onClick={() => onSelect(school.slug)} className="flex w-full items-start gap-3 border-b border-white/10 px-4 py-4 text-left transition-colors hover:bg-white/5 hover:text-[#F5C842] focus-visible:outline-2 focus-visible:outline-[#F5C842]">
    <Logo school={school} /><span className="min-w-0"><span className="block font-condensed text-base font-bold">{school.name}</span><span className="text-xs text-white/65">{school.city}{school.city ? ", " : ""}{school.state}{miles !== null ? ` · ~${Math.round(miles)} mi straight-line` : ""}</span><Tags tags={tags} /></span>
  </button>;
}
function SchoolProfile({ school, catalog, filters, onSelect, onBack }: { school: School; catalog: Catalog; filters: Filters; onSelect: (slug: string) => void; onBack: () => void }) {
  const nearby = nearbySchools(catalog.schools, school, filters);
  const website = safeWebsite(school.web);
  const isFilteredOut = !selectSchools([school], filters).length;
  return <div>
    <div className="p-4"><button className={`${toolButtonClass} mb-5`} onClick={onBack}><ArrowLeft size={14} />Back to results</button>
      <div className="flex items-center gap-3"><Logo school={school} /><div><h2 className="font-display text-2xl">{school.name}</h2><p className="text-sm text-white/70">{school.city}, {STATE_NAMES[school.state] || school.state}</p></div></div>
      {isFilteredOut && <p className="mt-3 border-l-2 border-[#F5C842] pl-3 text-xs text-[#F5C842]">This selected school does not match the current filters. Its complete profile is shown below.</p>}
      <h3 className="mt-6 font-condensed text-sm font-bold uppercase tracking-widest">All school programs</h3><Tags tags={school.tags} />
      {!!school.hc?.length && <section className="mt-6"><h3 className="font-condensed text-sm font-bold uppercase tracking-widest">Public head coach contacts</h3><p className="mt-1 text-xs text-white/60">From the dated public snapshot; confirm details with the school.</p>{school.hc.map((coach, i) => <div key={`${coach.g}-${i}`} className="mt-3 border-t border-white/10 pt-3 text-sm"><p className="font-bold">{coach.n}{coach.g ? <span className="ml-2 text-xs font-normal text-white/60">{coach.g === "M" ? "Men" : "Women"}</span> : null}</p>{coach.e && <a className="mt-1 block break-all text-[#F5C842] underline" href={`mailto:${coach.e}`}>{coach.e}</a>}{coach.p && <a className="mt-1 block text-[#F5C842] underline" href={`tel:${coach.p.replace(/[^\d+]/g, "")}`}>Office: {coach.p}</a>}</div>)}</section>}
      <section className="mt-6"><h3 className="font-condensed text-sm font-bold uppercase tracking-widest">School information</h3><dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">{school.ctl ? <><dt className="text-white/60">Type</dt><dd>{CONTROL[school.ctl] || "Not listed"}</dd></> : null}{school.size ? <><dt className="text-white/60">Campus size</dt><dd>{SIZE[school.size] || "Not listed"}</dd></> : null}{school.conf && <><dt className="text-white/60">Conference</dt><dd>{school.conf}</dd></>}<dt className="text-white/60">Coordinates</dt><dd>{school.lat.toFixed(3)}, {school.lon.toFixed(3)}</dd></dl>
        <div className="mt-4 flex flex-wrap gap-2">{website && <a className={toolButtonClass} href={website} target="_blank" rel="noopener noreferrer">School website <ExternalLink size={12} /></a>}<a className={toolButtonClass} href={`https://www.google.com/maps/search/?api=1&query=${school.lat},${school.lon}`} target="_blank" rel="noopener noreferrer">External map <ExternalLink size={12} /></a></div>
      </section>
      <h3 className="mt-7 font-condensed text-sm font-bold uppercase tracking-widest">Six nearby schools</h3><p className="mt-1 text-xs text-white/60">Division/gender filters only; estimated straight-line distance from this school.</p>
    </div>{nearby.map(result => <SchoolRow key={result.school.slug} result={result} onSelect={onSelect} />)}
  </div>;
}

function Explorer({ catalog, topology }: { catalog: Catalog; topology: StatesTopology }) {
  const [filters, setFilters] = useState<Filters>(() => readFilters(window.location.search, window.location.hash, catalog.schools));
  const [multiple, setMultiple] = useState(false);
  const [shown, setShown] = useState(100);
  const [notice, setNotice] = useState("");
  const [zip, setZip] = useState("");
  const [zipBusy, setZipBusy] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [includeLocation, setIncludeLocation] = useState(false);
  const [shareFallback, setShareFallback] = useState("");
  const zipRequest = useRef<AbortController | null>(null);
  const zipSequence = useRef(0);
  const geoSequence = useRef(0);
  const profileRef = useRef<HTMLDivElement>(null);
  const results = useMemo(() => selectSchools(catalog.schools, filters), [catalog.schools, filters]);
  const selected = catalog.schools.find(s => s.slug === filters.school);
  const jurisdictions = useMemo(() => Array.from(new Set([...Object.keys(STATE_NAMES), ...catalog.schools.map(s => s.state)])).sort((a, b) => (STATE_NAMES[a] || a).localeCompare(STATE_NAMES[b] || b)), [catalog.schools]);
  const programs = results.reduce((sum, r) => sum + r.tags.length, 0);
  const resultJurisdictions = new Set(results.map(r => r.school.state)).size;
  const jurisdiction = filters.state;

  useEffect(() => {
    function read() { setFilters(readFilters(window.location.search, window.location.hash, catalog.schools)); }
    window.addEventListener("hashchange", read); window.addEventListener("popstate", read);
    return () => { window.removeEventListener("hashchange", read); window.removeEventListener("popstate", read); };
  }, [catalog.schools]);
  useEffect(() => {
    const url = new URL(window.location.href);
    ["state", "st", "div", "g", "q", "near", "r", "s", "sel", "t"].forEach(key => url.searchParams.delete(key));
    url.hash = serializeFilters(filters);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    setShown(100);
  }, [filters]);
  useEffect(() => () => { zipSequence.current++; geoSequence.current++; zipRequest.current?.abort(); }, []);
  function update(change: Partial<Filters>) { setFilters(current => ({ ...current, ...change })); setShareFallback(""); }
  function selectSchool(slug: string) { update({ school: slug }); window.setTimeout(() => profileRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0); }
  function selectState(state: string) { update({ state: filters.state === state ? "" : state, school: "" }); }
  function setNear(near: Near) {
    if (!validCoordinates(near.lat, near.lon)) { setNotice("This location could not be placed. Try another location."); return; }
    update({ near, school: "", state: "" }); setPicking(false); setNotice(`Radius centered on ${near.label}. Distances are straight-line estimates, not road travel.`);
  }
  function cancelLocationRequests() { geoSequence.current++; zipSequence.current++; zipRequest.current?.abort(); setGeoBusy(false); setZipBusy(false); }
  function locate() {
    cancelLocationRequests();
    if (!navigator.geolocation) { setNotice("Geolocation is not available in this browser. Try a ZIP code or map pin."); return; }
    setGeoBusy(true); setNotice("Waiting for location permission…"); const sequence = ++geoSequence.current;
    navigator.geolocation.getCurrentPosition(position => { if (sequence !== geoSequence.current) return; setGeoBusy(false); setNear({ lat: position.coords.latitude, lon: position.coords.longitude, label: "Your approximate location" }); }, () => { if (sequence !== geoSequence.current) return; setGeoBusy(false); setNotice("Could not get your location. Check permission or try a ZIP code or map pin."); }, { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false });
  }
  async function lookupZip(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{5}$/.test(zip)) { setNotice("Enter a five-digit US ZIP code."); return; }
    cancelLocationRequests(); const sequence = ++zipSequence.current;
    const controller = new AbortController(); zipRequest.current = controller; setZipBusy(true); setNotice("Looking up ZIP using Zippopotam.us…");
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`https://api.zippopotam.us/us/${zip}`, { signal: controller.signal });
      if (!response.ok) throw new Error("ZIP not found");
      const data: { places?: { latitude: string; longitude: string; "place name": string; "state abbreviation": string }[] } = await response.json();
      const place = data.places?.[0]; if (!place) throw new Error("ZIP not found");
      if (sequence !== zipSequence.current) return;
      setNear({ lat: Number(place.latitude), lon: Number(place.longitude), label: `${place["place name"]}, ${place["state abbreviation"]}` });
    } catch { if (sequence === zipSequence.current) setNotice("ZIP lookup failed or timed out. Try another ZIP, geolocation, or a map pin. The directory works without ZIP service."); }
    finally { window.clearTimeout(timeout); if (sequence === zipSequence.current) setZipBusy(false); }
  }
  async function share() {
    const url = new URL(window.location.href);
    const shareFilters = includeLocation ? filters : { ...filters, near: null };
    url.hash = serializeFilters(shareFilters);
    try { if (!navigator.clipboard) throw new Error("Clipboard unavailable"); await navigator.clipboard.writeText(url.href); setShareFallback(""); setNotice(includeLocation && filters.near ? "Link copied, including approximate location coordinates and label." : "Link copied without your radius center/location."); }
    catch { setShareFallback(url.href); setNotice("Clipboard unavailable. Copy the share link below."); }
  }
  const countsByDivision = DIVISIONS.map(division => selectSchools(catalog.schools, { ...filters, divisions: [division.id] }).length);

  return <div className="wtw-explorer">
    <div className="mb-6 grid grid-cols-3 gap-px border border-white/15 bg-white/15" aria-live="polite">{[[programs, "Matching program tags"], [results.length, "Matching schools"], [resultJurisdictions, "Jurisdictions"]].map(([count, label]) => <div key={label} className="bg-[#101e37] px-3 py-5 md:px-6"><p className="font-display text-3xl text-[#F5C842] md:text-4xl">{count}</p><p className="mt-1 font-condensed text-[10px] uppercase tracking-widest text-white/70 md:text-xs">{label}</p></div>)}</div>
    <section className="wtw-filters mb-6 border border-white/20 p-4 md:p-6" aria-label="Filter wrestling programs">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-2xl">Find a program</h2><button className={toolButtonClass} onClick={() => { cancelLocationRequests(); setFilters(defaultFilters()); setPicking(false); setZip(""); setNotice("All filters cleared."); }}><X size={14} />Clear filters</button></div>
      <fieldset className="mt-5"><legend className="mb-2 text-sm font-bold">Division legend</legend><p className="mb-3 text-xs text-white/65">Click to isolate a division; click it again to reset. Enable multi-select to combine divisions.</p><label className="mb-3 flex w-fit items-center gap-2 text-sm"><input type="checkbox" checked={multiple} onChange={e => setMultiple(e.target.checked)} className="accent-[#F5C842]" />Multi-select divisions</label><div className="flex flex-wrap gap-2">{DIVISIONS.map((division, i) => <button key={division.id} type="button" aria-pressed={filters.divisions.includes(division.id)} onClick={() => update({ divisions: legendSelection(filters.divisions, division.id, multiple), school: "" })} className={`${toolButtonClass} ${filters.divisions.includes(division.id) ? "border-[#F5C842] bg-white/10" : ""}`}><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: division.color }} />{division.short}<span className="text-[10px] text-white/55">{countsByDivision[i]}</span></button>)}</div></fieldset>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><label className="text-sm">School, city or jurisdiction<div className="relative mt-1"><Search size={16} className="pointer-events-none absolute right-3 top-3.5 text-white/50" /><input type="search" maxLength={200} value={filters.query} onChange={e => update({ query: e.target.value, school: "" })} placeholder="Search programs…" className={`${toolInputClass} pr-9`} /></div></label><label className="text-sm">Program gender<select className={`${toolInputClass} mt-1`} value={filters.gender} onChange={e => update({ gender: e.target.value as Filters["gender"], school: "" })}><option value="">All genders</option><option value="M">Men</option><option value="W">Women</option></select></label><label className="text-sm">State / jurisdiction<select className={`${toolInputClass} mt-1`} value={filters.state} onChange={e => update({ state: e.target.value, school: "" })}><option value="">All jurisdictions</option>{jurisdictions.map(code => <option key={code} value={code}>{STATE_NAMES[code] || code}</option>)}</select></label></div>
      <div className="mt-5 border-t border-white/15 pt-4"><h3 className="text-sm font-bold">Search near a location</h3><div className="mt-3 flex flex-wrap items-end gap-3"><button className={toolButtonClass} disabled={geoBusy} onClick={locate}><LocateFixed size={14} />{geoBusy ? "Locating…" : "Use my location"}</button><button className={`${toolButtonClass} ${picking ? "border-[#F5C842] text-[#F5C842]" : ""}`} aria-pressed={picking} onClick={() => { cancelLocationRequests(); setPicking(p => !p); setNotice("Map-pin mode can be toggled off. Click a location in the US map, or use ZIP/geolocation as a keyboard alternative."); }}><MapPin size={14} />{picking ? "Cancel map pin" : "Drop map pin"}</button><form className="flex items-end gap-2" onSubmit={lookupZip}><label className="text-xs">US ZIP<input className={`${toolInputClass} mt-1 max-w-28`} inputMode="numeric" pattern="[0-9]{5}" aria-label="Five-digit US ZIP" placeholder="5 digits" value={zip} onChange={e => { zipSequence.current++; zipRequest.current?.abort(); setZipBusy(false); setZip(e.target.value.replace(/\D/g, "").slice(0, 5)); }} /></label><button className={toolButtonClass} disabled={zipBusy}>{zipBusy ? "Looking up…" : "Find ZIP"}</button></form></div><p className="mt-2 text-xs text-white/55">ZIP lookup uses the optional external Zippopotam.us service. Location stays in your browser/address bar; sharing a location is opt-in below.</p>
        {filters.near && <div className="mt-4 border border-[#F5C842]/40 bg-[#F5C842]/5 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm">Center: {filters.near.label}</span><button className="text-xs text-[#F5C842] underline" onClick={() => { cancelLocationRequests(); update({ near: null }); }}>Clear location</button></div><label className="mt-3 block text-sm">Radius: {filters.radiusMiles} miles (estimated straight-line)<input type="range" min={10} max={1000} step={1} value={filters.radiusMiles} onChange={e => update({ radiusMiles: Number(e.target.value) })} className="mt-2 block w-full accent-[#F5C842]" /></label></div>}
      </div>
    </section>
    <div className="wtw-actions mb-5 flex flex-wrap items-center gap-2"><button className={toolButtonClass} disabled={!results.length} onClick={() => { downloadCsv(`nwca-where-to-wrestle-${catalog.asOf}.csv`, CSV_COLUMNS, csvRows(results)); setNotice(`Exported ${results.length} schools from the ${catalog.asOf} read-only snapshot.`); }}><Download size={14} />Filtered CSV</button><button className={toolButtonClass} onClick={share}><Share2 size={14} />Copy share link</button><button className={toolButtonClass} disabled={!results.length} onClick={() => window.print()}><Printer size={14} />Print / save PDF</button>{filters.near && <label className="flex items-center gap-2 text-xs text-white/70"><input type="checkbox" checked={includeLocation} onChange={e => setIncludeLocation(e.target.checked)} className="accent-[#F5C842]" />Include approximate coordinates + location label in copied link</label>}</div>
    {shareFallback && <label className="wtw-actions mb-4 block text-sm">Share link (select and copy)<input readOnly value={shareFallback} onFocus={e => e.currentTarget.select()} className={`${toolInputClass} mt-1`} /></label>}
    <p role="status" className="wtw-notice mb-4 min-h-5 text-sm text-[#F5C842]">{notice}</p>
    <div className="wtw-workspace grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(330px,1fr)]">
      <ProgramMap topology={topology} catalog={catalog} filters={filters} results={results} onState={selectState} onSchool={selectSchool} onNear={setNear} picking={picking} />
      <aside className="wtw-sidebar scroll-mt-24 border border-white/20 bg-[#0d1b30]" ref={profileRef} aria-label="School results and profiles">{selected ? <SchoolProfile school={selected} catalog={catalog} filters={filters} onSelect={selectSchool} onBack={() => update({ school: "" })} /> : <>
        <div className="border-b border-white/15 p-4"><h2 className="font-display text-2xl">{jurisdiction ? STATE_NAMES[jurisdiction] || jurisdiction : "Schools"}</h2><p className="mt-1 text-xs text-white/60">{results.length} matching schools · {programs} matching directory program tags</p>
          {jurisdiction && <div className="mt-4"><h3 className="text-xs font-bold uppercase tracking-widest text-[#F5C842]">Separate state matrix</h3><p className="mt-2 text-xs text-white/65">{matrixCount(catalog, jurisdiction, filters)} programs under division/gender filters. Table below is the full state matrix, unaffected by search, radius or division selections.</p><div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs"><caption className="sr-only">Full {STATE_NAMES[jurisdiction]} state matrix</caption><thead><tr className="border-b border-white/20"><th scope="col" className="py-2">Division</th><th scope="col">Men</th><th scope="col">Women</th></tr></thead><tbody>{DIVISIONS.filter(d => d.id !== "TR").map(d => <tr key={d.id} className="border-b border-white/10"><th scope="row" className="py-2 font-normal">{d.short}</th><td>{catalog.states[jurisdiction]?.[`${d.id}M` as ProgramTag] || 0}</td><td>{catalog.states[jurisdiction]?.[`${d.id}W` as ProgramTag] || 0}</td></tr>)}{!!catalog.states[jurisdiction]?.TR && <tr><th scope="row" className="py-2 font-normal">Transitioning</th><td colSpan={2}>{catalog.states[jurisdiction]?.TR} (gender unspecified)</td></tr>}</tbody></table></div><button onClick={() => update({ state: "" })} className="mt-3 text-xs text-[#F5C842] underline">All jurisdictions</button></div>}
        </div>
        <div className="max-h-[760px] overflow-y-auto">{results.length ? results.slice(0, shown).map(result => <SchoolRow key={result.school.slug} result={result} onSelect={selectSchool} />) : <p className="p-6 text-sm text-white/70">No schools match these filters. Try a broader search or clear filters.</p>}{results.length > shown && <button className={`${toolButtonClass} m-4`} onClick={() => setShown(count => count + 100)}>Show next {Math.min(100, results.length - shown)} schools ({results.length - shown} remaining)</button>}</div>
      </>}</aside>
    </div>
    <section className="wtw-print-results mt-6" aria-label="Filtered school table"><h2 className="mb-3 font-display text-2xl">Filtered school table</h2><p className="mb-3 text-xs text-white/60">Read-only snapshot as of {catalog.asOf} · {results.length} schools · {programs} matching program tags{filters.near ? ` · within ${filters.radiusMiles} estimated straight-line miles of ${filters.near.label}` : ""}. Printed contacts reflect the public snapshot, not a live staff directory.</p><div className="wtw-table-scroll overflow-x-auto border border-white/20"><table className="w-full min-w-[740px] text-left text-xs"><thead className="bg-[#17214B]"><tr>{["School / location", "Matching programs", "Public head coach contacts", "Website", "Est. miles"].map(label => <th scope="col" key={label} className="px-3 py-3">{label}</th>)}</tr></thead><tbody>{results.map(({ school, tags, miles }) => <tr key={school.slug} className="border-t border-white/10 align-top"><th scope="row" className="px-3 py-3 font-normal"><button className="wtw-table-select text-left font-bold hover:text-[#F5C842]" onClick={() => selectSchool(school.slug)}>{school.name}</button><div className="mt-1 text-white/60">{school.city}, {school.state}</div></th><td className="px-3 py-3">{tags.map(tagLabel).join("; ")}</td><td className="px-3 py-3">{school.hc?.map((c, i) => <div key={i} className="mb-2 break-words">{c.n}{c.g ? ` (${c.g})` : ""}{c.e && <div>{c.e}</div>}{c.p && <div>Office: {c.p}</div>}</div>) || "Not listed"}</td><td className="max-w-48 break-words px-3 py-3">{safeWebsite(school.web) ? <a href={safeWebsite(school.web)} target="_blank" rel="noopener noreferrer" className="underline hover:text-[#F5C842]">{school.web?.replace(/^https?:\/\//, "")}</a> : "Not listed"}</td><td className="px-3 py-3">{miles === null ? "—" : `~${Math.round(miles)}`}</td></tr>)}</tbody></table>{!results.length && <p className="p-5 text-sm text-white/65">No matching schools.</p>}</div></section>
    <section className="wtw-source-note mt-6 border-l-2 border-[#C41E3A] pl-4 text-xs leading-relaxed text-white/65"><h2 className="mb-2 font-condensed text-sm font-bold uppercase text-white">About this snapshot</h2><p>Public data as of {catalog.asOf}; source build {catalog.built}. The directory contains {catalog.counts.schools} schools, {catalog.counts.programTags} program tags and {catalog.counts.jurisdictions} jurisdictions (including DC and British Columbia). The separate NWCA state matrix totals {catalog.counts.stateMatrixPrograms} programs across {catalog.counts.stateMatrixRows} jurisdiction rows, a difference of {catalog.counts.programTags - catalog.counts.stateMatrixPrograms}; these sources have not been reconciled. State shading and profiles label that matrix separately. British Columbia remains available in the school list because it is outside the US map.</p><p className="mt-2">NCWA club programs are excluded by the original source. No street addresses, live road routing, Google map tiles or staff editing are supplied. Campus information is from the source's IPEDS enrichment; public coach details may have changed. This is a read-only reference, not live synchronization. Ask NWCA staff to verify corrections; this page cannot submit updates.</p></section>
  </div>;
}

export default function ProgramsExplorer() {
  const catalog = useMigrationData<Catalog>("where-to-wrestle/catalog.json");
  const topology = useMigrationData<StatesTopology>("where-to-wrestle/states.json");
  return <NwcaToolLayout title="Where to wrestle" eyebrow="Find your next opportunity" description="Explore men's and women's college wrestling programs by division, school and location. This dated public directory is read-only and excludes NCWA clubs." sourceDate={catalog.data ? `As of ${catalog.data.asOf} · built ${catalog.data.built.slice(0, 10)}` : "As of November 30, 2026 · built December 1, 2026"}>
    <PublicDataState loading={catalog.loading || topology.loading} error={catalog.error || topology.error} />
    {catalog.data && topology.data && (catalog.data.schools.length ? <Explorer catalog={catalog.data} topology={topology.data} /> : <p className="border border-white/20 p-6">No public school records are available in this snapshot.</p>)}
  </NwcaToolLayout>;
}
