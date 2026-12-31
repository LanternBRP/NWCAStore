import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { ChevronLeft, ChevronRight, Download, Search, Trophy } from "lucide-react";
import NwcaToolLayout, { useMigrationData, PublicDataState, migrationAsset, downloadCsv, toolInputClass, toolButtonClass } from "@/components/NwcaToolLayout";
import { awardHref, canLinkPerson, CSV_COLUMNS, csvRows, normalizeDivision, parseArchiveRoute, profileBucket, queryWinners, readFilters, searchArchive, type ArchiveRoute, type Award, type AwardShard, type Catalog, type Filters, type HonorsBucket, type SearchRow, type SortKey, type Winner } from "./domain";

const linkClass = "text-[#F5C842] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F5C842]";
const panelClass = "border border-white/15 bg-[#17214B]/35 p-4 md:p-6";
const thClass = "whitespace-nowrap px-4 py-3 text-left font-condensed text-xs uppercase tracking-wider text-white/75";
const tdClass = "px-4 py-3 align-top text-sm";
const groups = [
  { label: "NAIA", keys: ["naia-men", "naia-women"] },
  { label: "NCAA", keys: ["d1-men", "d2-men", "d3-men", "ncaa-women", "ncaa-college-men"] },
  { label: "NJCAA", keys: ["njcaa-men", "njcaa-women"] },
  { label: "NCWA", keys: ["ncwa-men", "ncwa-women"] },
  { label: "3C2A", keys: ["3c2a-men", "3c2a-women"] },
  { label: "WCWA", keys: ["wcwa-women"] },
  { label: "High School", keys: ["high-school"] },
  { label: "NWCA", keys: ["nwca"] },
];
const categories = [
  { label: "Coaches", keys: ["coach"] }, { label: "Wrestlers", keys: ["wrestler"] },
  { label: "Academic", keys: ["scholar", "team"] }, { label: "Hall of Fame", keys: ["hall-of-fame"] },
  { label: "Officials", keys: ["official"] }, { label: "Service", keys: ["service"] },
  { label: "Association", keys: ["association"] },
];

function TableScroll({ children, label }: { children: ReactNode; label: string }) {
  return <div tabIndex={0} role="region" aria-label={label} className="max-h-[65vh] overflow-auto border border-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F5C842]">
    <table className="w-full border-collapse text-white [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-[#17214B] [&_tbody_tr]:border-t [&_tbody_tr]:border-white/10 [&_tbody_tr:nth-child(even)]:bg-white/[0.025]">{children}</table>
  </div>;
}
function NotFound({ message = "This awards page was not found in the snapshot." }: { message?: string }) {
  return <div className={panelClass}><h2 className="font-display text-3xl">Page not found</h2><p className="my-3 text-white/75">{message}</p><Link href="/awards" className={linkClass}>Return to the Awards Archive</Link></div>;
}
function GlobalSearchForm({ initial = "" }: { initial?: string }) {
  const [, navigate] = useLocation();
  const [term, setTerm] = useState(initial);
  useEffect(() => setTerm(initial), [initial]);
  function submit(event: FormEvent) { event.preventDefault(); navigate(`/awards/search?q=${encodeURIComponent(term.trim())}`); }
  return <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row" role="search">
    <label className="flex-1"><span className="sr-only">Search across all awards by name, school or year</span><input type="search" value={term} onChange={e => setTerm(e.target.value)} placeholder="Search all awards: name, school or year" className={toolInputClass} /></label>
    <button className={toolButtonClass} type="submit"><Search className="h-4 w-4" aria-hidden="true" /> Search all awards</button>
  </form>;
}
function Breadcrumbs({ catalog, award }: { catalog: Catalog; award?: Award }) {
  const division = catalog.divisions.find(d => d.key === award?.divisionKey);
  return <nav aria-label="Awards breadcrumbs" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"><Link className={linkClass} href="/awards">Awards Archive</Link>{division && <><span aria-hidden="true">/</span><Link className={linkClass} href={`/awards/${division.key}`}>{division.name}</Link></>}{award && <><span aria-hidden="true">/</span><Link className={linkClass} href={awardHref(award)}>{award.name}</Link></>}</nav>;
}

function DivisionBrowser({ catalog, selected }: { catalog: Catalog; selected: Award }) {
  const group = groups.find(g => g.keys.includes(selected.divisionKey));
  const firstHref = (key: string) => {
    const award = catalog.awards.find(a => a.divisionKey === key);
    return award ? `/awards?division=${encodeURIComponent(key)}&award=${encodeURIComponent(award.key)}` : `/awards/${key}`;
  };
  return <div className="space-y-4">
    <nav aria-label="Award organizations" className="flex flex-wrap gap-2">{groups.map(g => <Link key={g.label} href={firstHref(g.keys[0])} aria-current={group === g ? "true" : undefined} className={`${toolButtonClass} ${group === g ? "border-[#F5C842] bg-[#F5C842]/10 text-[#F5C842]" : ""}`}>{g.label}</Link>)}</nav>
    {group && group.keys.length > 1 && <nav aria-label="Award divisions" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">{group.keys.map(key => <Link key={key} href={firstHref(key)} aria-current={selected.divisionKey === key ? "true" : undefined} className={selected.divisionKey === key ? "font-bold text-[#F5C842]" : "text-white/70 hover:text-[#F5C842]"}>{catalog.divisions.find(d => d.key === key)?.name || key}</Link>)}</nav>}
    <nav aria-label="Awards by category" className="space-y-3 border-y border-white/15 py-4">{categories.map(category => {
      const awards = catalog.awards.filter(a => a.divisionKey === selected.divisionKey && category.keys.includes(a.category));
      return awards.length ? <div key={category.label} className="flex flex-col gap-2 md:flex-row md:items-start"><p className="w-24 shrink-0 pt-1 font-condensed text-xs uppercase tracking-wider text-white/55">{category.label}</p><div className="flex flex-wrap gap-2">{awards.map(a => <Link key={a.id} href={`/awards?division=${a.divisionKey}&award=${encodeURIComponent(a.key)}`} aria-current={a.id === selected.id ? "true" : undefined} className={`border px-3 py-1.5 text-sm transition-colors hover:border-[#F5C842] hover:text-[#F5C842] ${a.id === selected.id ? "border-[#F5C842] bg-[#F5C842]/10 text-[#F5C842]" : "border-white/15 text-white/80"}`}>{a.name}</Link>)}</div></div> : null;
    })}</nav>
  </div>;
}

function DivisionPage({ catalog, divisionKey }: { catalog: Catalog; divisionKey: string }) {
  const division = catalog.divisions.find(d => d.key === divisionKey);
  if (!division) return <NotFound />;
  const awards = catalog.awards.filter(a => a.divisionKey === divisionKey);
  return <><Breadcrumbs catalog={catalog} /><h2 className="font-display text-4xl">{division.name}</h2><p className="mb-6 mt-2 text-white/70">{division.awardCount} awards · {division.winnerCount.toLocaleString()} winner records</p>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{awards.map(a => <Link key={a.id} href={awardHref(a)} className={`${panelClass} group hover:border-[#F5C842]`}><p className="font-condensed text-xs uppercase tracking-widest text-[#F5C842]">{a.category.replaceAll("-", " ")}</p><h3 className="mt-3 font-display text-2xl group-hover:text-[#F5C842]">{a.name}</h3><p className="mt-3 text-sm text-white/70">{a.winnerCount.toLocaleString()} records{a.years.length > 0 ? ` · ${a.years[a.years.length - 1]}–${a.years[0]}` : ""}</p></Link>)}</div>
    {!awards.length && <p className="mt-5">No awards in this division.</p>}</>;
}

function WinnerTable({ award, rows, filters, sortBy }: { award: Award; rows: Winner[]; filters: Filters; sortBy: (key: SortKey) => void }) {
  const c = award.columns;
  const team = award.category === "team";
  const sortHead = (key: SortKey, label: string) => <th className={thClass} aria-sort={filters.sort === key ? (filters.dir === "asc" ? "ascending" : "descending") : "none"}><button type="button" onClick={() => sortBy(key)} className="hover:text-[#F5C842] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F5C842]">{label}{filters.sort === key ? (filters.dir === "asc" ? " ↑" : " ↓") : " ↕"}</button></th>;
  return <TableScroll label={`${award.name} winners; scroll horizontally for all columns`}><thead><tr>
    {sortHead("year", "Year")}{c.place && sortHead("place", award.placeLabel || "Place")}{sortHead("name", team ? "Team" : "Name")}
    {!team && c.school && sortHead("school", "School")}{c.role && award.divisionKey !== "high-school" && <th className={thClass}>Role</th>}{c.level && sortHead("level", "Level")}{c.state && sortHead("state", "State")}{c.section && <th className={thClass}>Section</th>}
  </tr></thead><tbody>{rows.map(row => {
    const logo = migrationAsset(row.schoolLogo);
    const school = row.schoolSlug ? <Link className={linkClass} href={`/awards/schools/${encodeURIComponent(row.schoolSlug)}`}>{row.school}</Link> : row.school;
    const name = canLinkPerson(award) && row.personSlug ? <Link className={linkClass} href={`/awards/people/${encodeURIComponent(row.personSlug)}`}>{row.name}</Link> : row.name;
    return <tr key={row.id}><td className={`${tdClass} whitespace-nowrap font-mono text-xs`}>{row.year || "—"}</td>{c.place && <td className={tdClass}>{row.place}</td>}<td className={`${tdClass} min-w-44 font-medium`}>{team && logo && <img className="mr-2 inline-block h-7 w-7 object-contain" src={logo} alt="" width={28} height={28} loading="lazy" />}{name}{team && row.schoolSlug && <Link href={`/awards/schools/${encodeURIComponent(row.schoolSlug)}`} className={`${linkClass} ml-2 text-xs`}>School honors</Link>}</td>
      {!team && c.school && <td className={`${tdClass} min-w-48`}><span className="flex items-center gap-2">{logo && <img className="h-7 w-7 shrink-0 object-contain" src={logo} alt="" width={28} height={28} loading="lazy" />}{school}</span></td>}{c.role && award.divisionKey !== "high-school" && <td className={tdClass}>{row.role}</td>}{c.level && <td className={tdClass}>{row.level}</td>}{c.state && <td className={tdClass}>{row.state}</td>}{c.section && <td className={tdClass}>{row.section}</td>}</tr>;
  })}</tbody></TableScroll>;
}

function AwardExplorer({ award, lockedYear, search }: { award: Award; lockedYear?: string; search: string }) {
  const [pathname, navigate] = useLocation();
  const filters = useMemo(() => readFilters(search, lockedYear), [search, lockedYear]);
  const [draft, setDraft] = useState(filters.q);
  const { data, error, loading } = useMigrationData<AwardShard>(`awards/winners/${award.id}.json`);
  const result = useMemo(() => queryWinners(data?.awardId === award.id ? data.rows : [], filters, award), [data, filters, award]);
  const update = (patch: Partial<Filters>, replace = false) => {
    const params = new URLSearchParams(search);
    const next = { ...filters, page: 1, ...patch };
    for (const key of ["q", "year", "state", "level", "sort", "dir", "page"] as const) {
      const value = String(next[key]);
      if (!value || (key === "page" && value === "1") || (key === "year" && (lockedYear || value === "all")) || (key === "sort" && value === "year") || (key === "dir" && value === "desc")) params.delete(key);
      else params.set(key, value);
    }
    navigate(pathname + (params.size ? `?${params}` : ""), { replace });
  };
  useEffect(() => setDraft(filters.q), [filters.q]);
  useEffect(() => {
    if (draft === filters.q) return;
    const timer = setTimeout(() => update({ q: draft }, true), 250);
    return () => clearTimeout(timer);
  }, [draft, search, pathname]); // current URL is the source of truth, including browser back/forward
  const sortBy = (sort: SortKey) => update({ sort, dir: filters.sort === sort ? (filters.dir === "asc" ? "desc" : "asc") : sort === "year" ? "desc" : "asc" });
  const exportCsv = () => downloadCsv(`nwca-${award.divisionKey}-${award.key}-snapshot-2026-12-28.csv`, CSV_COLUMNS, csvRows(result.filtered));
  const currentYearIndex = lockedYear ? award.years.indexOf(lockedYear) : -1;
  if (lockedYear && currentYearIndex < 0) return <NotFound message="That year label does not exist for this award." />;
  return <section aria-labelledby="award-title" className="mt-6">
    <div className="mb-5 flex flex-col justify-between gap-3 lg:flex-row lg:items-end"><div><h2 id="award-title" className="font-display text-3xl md:text-4xl">{lockedYear ? `${lockedYear} · ` : ""}{award.name}</h2><p className="mt-2 text-sm text-white/65">{award.winnerCount.toLocaleString()} archived winner records{award.years.length ? ` · ${award.years[award.years.length - 1]}–${award.years[0]}` : ""}</p></div><Link className={`${linkClass} text-sm`} href={awardHref(award, lockedYear ? undefined : award.years[0])}>{lockedYear ? "View all years" : `Latest year${award.years[0] ? ` (${award.years[0]})` : ""}`}</Link></div>
    <div className={`${panelClass} mb-5`}><div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="block text-xs text-white/75 sm:col-span-2 lg:col-span-1">Search this award<input type="search" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Name, school, state or year" className={`${toolInputClass} mt-1.5`} /></label>
      {!lockedYear && <label className="block text-xs text-white/75">Year<select aria-label="Year" value={filters.year} onChange={e => update({ year: e.target.value })} className={`${toolInputClass} mt-1.5`}><option value="all">All years</option>{award.years.map(year => <option key={year}>{year}</option>)}</select></label>}
      <label className="block text-xs text-white/75">State<select aria-label="State" value={filters.state} onChange={e => update({ state: e.target.value })} className={`${toolInputClass} mt-1.5`}><option value="">All states</option>{award.states.map(state => <option key={state}>{state}</option>)}</select></label>
      <label className="block text-xs text-white/75">Level<select aria-label="Level" value={filters.level} onChange={e => update({ level: e.target.value })} className={`${toolInputClass} mt-1.5`}><option value="">All levels</option>{award.levels.map(level => <option key={level}>{level}</option>)}</select></label>
    </div><div className="mt-4 flex flex-wrap gap-2"><button className={toolButtonClass} type="button" onClick={() => { setDraft(""); update({ q: "", year: lockedYear || "all", state: "", level: "", sort: "year", dir: "desc" }); }}>Clear filters</button><button className={toolButtonClass} type="button" disabled={loading || !!error || !result.total} onClick={exportCsv}><Download className="h-4 w-4" aria-hidden="true" /> Download filtered CSV</button></div></div>
    <PublicDataState loading={loading} error={error} />
    {!loading && !error && <><p className="mb-3 text-sm text-white/70" aria-live="polite">{result.total.toLocaleString()} results · Page {result.page} of {result.pages} · Up to 250 per page</p>
      {result.total ? <WinnerTable award={award} rows={result.rows} filters={filters} sortBy={sortBy} /> : <p className={panelClass}>No winners match these filters.</p>}
      {result.pages > 1 && <nav aria-label="Winner pages" className="mt-5 flex flex-wrap items-center justify-between gap-3"><button className={toolButtonClass} disabled={result.page === 1} onClick={() => update({ page: result.page - 1 })}><ChevronLeft className="h-4 w-4" /> Previous</button><span className="text-sm text-white/70">Page {result.page} of {result.pages}</span><button className={toolButtonClass} disabled={result.page === result.pages} onClick={() => update({ page: result.page + 1 })}>Next <ChevronRight className="h-4 w-4" /></button></nav>}
    </>}
    {lockedYear && <nav aria-label="Award years" className="mt-6 flex flex-wrap justify-between gap-4">{award.years[currentYearIndex + 1] && <Link className={linkClass} href={awardHref(award, award.years[currentYearIndex + 1])}>← {award.years[currentYearIndex + 1]}</Link>}{currentYearIndex > 0 && <Link className={linkClass} href={awardHref(award, award.years[currentYearIndex - 1])}>{award.years[currentYearIndex - 1]} →</Link>}</nav>}
  </section>;
}

function SearchResults({ catalog, query }: { catalog: Catalog; query: string }) {
  const { data, error, loading } = useMigrationData<SearchRow[]>("awards/search.json");
  const results = useMemo(() => searchArchive(data || [], query), [data, query]);
  return <><PublicDataState loading={loading} error={error} />{!loading && !error && <><p className="my-4 text-sm text-white/75" aria-live="polite">{results.total.toLocaleString()} results{results.total > 200 ? " · Showing the first 200; refine your search to narrow results." : ""}</p>{results.rows.length ? <TableScroll label="Cross-award search results"><thead><tr>{["Year", "Name", "School", "Award / division"].map(label => <th key={label} className={thClass}>{label}</th>)}</tr></thead><tbody>{results.rows.map((row, index) => { const award = catalog.awards.find(a => a.id === row[0]); return <tr key={index}><td className={tdClass}>{row[1]}</td><td className={tdClass}>{row[3]}</td><td className={tdClass}>{row[4]}</td><td className={tdClass}>{award && <Link className={linkClass} href={awardHref(award, row[1])}>{award.name} · {catalog.divisions.find(d => d.key === award.divisionKey)?.name}</Link>}</td></tr>; })}</tbody></TableScroll> : <p className={panelClass}>No matches. Try another name, school or year.</p>}</>}</>;
}
function HonorsPage({ catalog, kind, slug }: { catalog: Catalog; kind: "people" | "schools"; slug: string }) {
  const { data, error, loading } = useMigrationData<HonorsBucket>(`awards/${kind}/${profileBucket(slug)}.json`);
  const honor = data && Object.hasOwn(data, slug) ? data[slug] : undefined;
  return <><Breadcrumbs catalog={catalog} /><PublicDataState loading={loading} error={error} />{!loading && !error && (honor ? <><h2 className="font-display text-4xl">{honor.name}</h2><p className="mb-5 mt-2 text-white/65">{honor.rows.length.toLocaleString()} honors in this snapshot</p><TableScroll label={`${honor.name} honors`}><thead><tr>{["Year", kind === "schools" ? "Name" : "School", "Award", "Division"].map(label => <th className={thClass} key={label}>{label}</th>)}</tr></thead><tbody>{honor.rows.map((row, index) => { const award = catalog.awards.find(a => a.id === row.awardId); return <tr key={index}><td className={tdClass}>{row.year || "—"}</td><td className={tdClass}>{kind === "schools" ? row.name : row.school}</td><td className={tdClass}>{award && <Link href={awardHref(award, row.year)} className={linkClass}>{award.name}</Link>}{row.level ? ` · ${row.level}` : ""}{row.role ? ` · ${row.role}` : ""}</td><td className={tdClass}>{catalog.divisions.find(d => d.key === award?.divisionKey)?.name}</td></tr>; })}</tbody></TableScroll>{kind === "people" && <p className="mt-5 text-sm text-white/65">People are matched by exact name, so two different people with the same name may appear together.</p>}</> : <NotFound message="No public honors profile matches this address." />)}</>;
}

function ArchiveContent({ catalog, route, search }: { catalog: Catalog; route: ArchiveRoute; search: string }) {
  if (route.kind === "missing") return <NotFound />;
  if (route.kind === "people" || route.kind === "schools") return <HonorsPage key={`${route.kind}/${route.slug}`} catalog={catalog} kind={route.kind} slug={route.slug} />;
  if (route.kind === "search") {
    const query = new URLSearchParams(search).get("q") || "";
    return <><Breadcrumbs catalog={catalog} /><h2 className="mb-5 font-display text-3xl">Search all awards</h2><GlobalSearchForm initial={query} />{query.trim().length >= 2 ? <SearchResults catalog={catalog} query={query} /> : <p className="mt-5 text-white/65">Enter at least two characters to search a name, school or year.</p>}</>;
  }
  if (route.kind !== "browse") return <NotFound />;
  if (route.division && !route.award) return <DivisionPage catalog={catalog} divisionKey={route.division} />;
  const params = new URLSearchParams(search);
  const requestedDivision = route.division || normalizeDivision(params.get("division") || "");
  const requestedAward = route.award || params.get("award");
  const division = catalog.divisions.find(d => d.key === requestedDivision) || (!route.division ? catalog.divisions[0] : undefined);
  const award = catalog.awards.find(a => a.divisionKey === division?.key && a.key === requestedAward)
    || (!route.award ? catalog.awards.find(a => a.divisionKey === division?.key) : undefined);
  if (!award) return <NotFound />;
  return <><div className="mb-7"><GlobalSearchForm /></div>{route.award ? <Breadcrumbs catalog={catalog} award={award} /> : <><div className="mb-6 flex flex-wrap gap-6">{[[catalog.counts.divisions, "Divisions"], [catalog.counts.awards, "Awards"], [catalog.counts.winners.toLocaleString(), "Winner records"]].map(([value, label]) => <div key={label}><p className="font-display text-3xl text-[#F5C842]">{value}</p><p className="font-condensed text-xs uppercase tracking-wider text-white/60">{label}</p></div>)}</div><DivisionBrowser catalog={catalog} selected={award} /><p className="mt-4 text-sm"><Link className={linkClass} href={`/awards/${award.divisionKey}`}>Browse this division’s award catalog</Link></p></>}
    <AwardExplorer key={`${award.id}/${route.year || "all"}`} award={award} lockedYear={route.year} search={search} /></>;
}

export default function AwardsArchive() {
  const [pathname] = useLocation();
  const search = useSearch();
  const route = parseArchiveRoute(pathname);
  const { data: catalog, error, loading } = useMigrationData<Catalog>("awards/catalog.json");
  return <NwcaToolLayout title="Awards Archive" eyebrow="NWCA recognition" description="Explore NWCA award winners by division, award and year. This public archive is a read-only snapshot, not a live record or staff editing service." sourceDate={catalog?.sourceDate || "December 28, 2026"}>
    <div className="awards-archive"><PublicDataState loading={loading} error={error} />{catalog && !error && (catalog.divisions.length && catalog.awards.length ? <ArchiveContent catalog={catalog} route={route} search={search} /> : <p className={panelClass}>No awards are available in this snapshot.</p>)}
      <aside className="mt-8 flex gap-3 border-t border-white/15 pt-5 text-xs leading-relaxed text-white/60"><Trophy className="mt-0.5 h-4 w-4 shrink-0 text-[#F5C842]" aria-hidden="true" /><p>{catalog?.detailsPolicy || "Public read-only snapshot. Unreviewed details and editorial flags are omitted."} CSV exports contain all filtered results, up to 50,000 rows; the Details column is intentionally blank.</p></aside>
    </div>
  </NwcaToolLayout>;
}
