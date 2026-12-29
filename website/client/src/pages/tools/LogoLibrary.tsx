import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "wouter";
import { ArrowLeft, ArrowRight, Download, Search } from "lucide-react";
import NwcaToolLayout, { useMigrationData, PublicDataState, downloadCsv, toolInputClass, toolButtonClass } from "@/components/NwcaToolLayout";
import LogoCard from "@/features/logos/LogoCard";
import { filterLogoSchools, LOGO_DIVISIONS, parseLogoFilters, type LogoCatalog, type LogoFilters } from "@/features/logos/catalog";

const PAGE_SIZE = 48;

export default function LogoLibrary() {
  const { data, error, loading } = useMigrationData<LogoCatalog>("logos/catalog.json");
  const [searchParams, setSearchParams] = useSearchParams();
  const { query, division, view, background } = parseLogoFilters(searchParams);
  const [page, setPage] = useState(1);
  const rows = useMemo(() => filterLogoSchools(data?.schools || [], { query, division, view, background }), [data, query, division, view, background]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visible = rows.slice(start, start + PAGE_SIZE);
  useEffect(() => { setPage(1); }, [query, division, view]);

  function updateFilter(key: keyof LogoFilters, value: string) {
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      const param = key === "query" ? "q" : key;
      if (!value || (key === "division" && value === "all") || (key === "view" && value === "active") || (key === "background" && value === "light")) next.delete(param);
      else next.set(param, value);
      return next;
    }, { replace: true });
  }

  const pressedClass = (pressed: boolean) => `${toolButtonClass} ${pressed ? "border-[#F5C842] bg-[#F5C842] !text-[#0A1628]" : "bg-transparent"}`;
  return <NwcaToolLayout title="College Logo Library" eyebrow="Coaching resources" sourceDate="December 28, 2026 · read-only"
    description="Institutional athletics marks for college wrestling graphics, rankings and coaching news. Browse current programs or the dropped and closed archive, preview light and dark variants, then copy an image link or download its original PNG.">
    <section aria-label="Logo library filters" className="border border-white/15 bg-[#17214B]/40 p-4 md:p-6">
      <div role="group" aria-label="Program list" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={view === "active"} onClick={() => updateFilter("view", "active")} className={pressedClass(view === "active")}>Current programs</button>
        <button type="button" aria-pressed={view === "archive"} onClick={() => updateFilter("view", "archive")} className={pressedClass(view === "archive")}>Dropped &amp; closed</button>
      </div>
      <div className="mt-5 grid items-end gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
        <label htmlFor="logo-search" className="block text-sm font-medium">Search school, state or alias
          <span className="relative mt-2 block"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-white/60" />
            <input id="logo-search" type="search" value={query} onChange={event => updateFilter("query", event.target.value)} placeholder="Search the logo library" className={`${toolInputClass} pl-10`} />
          </span>
        </label>
        <div><p className="mb-2 text-sm font-medium">Preview background</p><div role="group" aria-label="Preview background" className="flex gap-2">
          <button type="button" aria-pressed={background === "light"} className={pressedClass(background === "light")} onClick={() => updateFilter("background", "light")}>Light</button>
          <button type="button" aria-pressed={background === "dark"} className={pressedClass(background === "dark")} onClick={() => updateFilter("background", "dark")}>Dark</button>
        </div></div>
      </div>
      {view === "active" && <div role="group" aria-label="Division" className="mt-4 flex flex-wrap gap-2">{LOGO_DIVISIONS.map(([key, label]) =>
        <button key={key} type="button" aria-pressed={division === key} onClick={() => updateFilter("division", key)} className={`${pressedClass(division === key)} px-3 py-2 tracking-normal`}>{label}</button>
      )}</div>}
      {view === "active" && division === "NCWA" && <p className="mt-3 text-xs leading-relaxed text-white/70">As in the original library, NCWA includes every school with an NCWA designation, including archived institutions. Archived schools remain labeled.</p>}
      <p className="mt-4 text-xs leading-relaxed text-white/65">Read-only public snapshot, not a live status or approval service. Logos remain trademarks of their institutions and are provided for NWCA editorial use (rankings, coaching news and event graphics).</p>
    </section>

    <PublicDataState loading={loading} error={error} />
    {data && !error && <>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3">
        <p role="status" aria-live="polite" className="text-sm text-white/80"><strong className="text-white">{rows.length.toLocaleString()}</strong> {rows.length === 1 ? "school" : "schools"}{rows.length > 0 && <> · Showing {start + 1}–{Math.min(start + PAGE_SIZE, rows.length)}</>}</p>
        <button type="button" className={toolButtonClass} disabled={rows.length === 0} onClick={() => downloadCsv("nwca-logos-2026-12-28.csv", ["School", "State", "Category", "Divisions", "NCWA divisions", "Public note"], rows.map(school => [school.school, school.state, school.category, school.divisions.join(" | "), school.ncwa_divisions.join(" | "), school.note]))}>
          <Download className="h-4 w-4" aria-hidden="true" />Export filtered list
        </button>
      </div>
      {data.missingAssetReferences > 0 && <p className="mb-5 border-l-2 border-[#F5C842] pl-3 text-xs leading-relaxed text-white/70">Some original image files are absent from the approved transferred asset map. Those schools stay searchable with an unavailable-image notice; no images are loaded from the former app.</p>}
      {rows.length === 0 ? <div className="border border-white/15 p-10 text-center">
        <h2 className="font-condensed text-2xl font-bold">No schools match</h2><p className="mt-2 text-sm text-white/70">Clear the search, switch program lists or choose another division.</p>
        <button type="button" className={`${toolButtonClass} mt-4`} onClick={() => setSearchParams({})}>Reset filters</button>
      </div> : <>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{visible.map(school => <LogoCard key={school.slug} school={school} background={background} view={view} />)}</div>
        {pages > 1 && <nav aria-label="Logo results pages" className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <button type="button" disabled={currentPage === 1} className={toolButtonClass} onClick={() => setPage(currentPage - 1)}><ArrowLeft aria-hidden="true" className="h-4 w-4" />Previous</button>
          <span className="text-sm text-white/75">Page {currentPage} of {pages}</span>
          <button type="button" disabled={currentPage === pages} className={toolButtonClass} onClick={() => setPage(currentPage + 1)}>Next<ArrowRight aria-hidden="true" className="h-4 w-4" /></button>
        </nav>}
      </>}
    </>}
  </NwcaToolLayout>;
}
