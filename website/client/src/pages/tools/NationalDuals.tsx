import { lazy, Suspense } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { CalendarDays, MapPin, Ticket, Tv, ShoppingBag, FileText, Download } from "lucide-react";
import NwcaToolLayout, { useMigrationData, PublicDataState, downloadCsv, toolButtonClass, toolInputClass } from "@/components/NwcaToolLayout";
import { DivisionCards, DivisionFilter, Empty, External, Pager, Photo, ScheduleTable, Section, SelectField, Sponsors, TeamCard } from "@/features/duals/components";
import { centralDate, dualsHref, eventTeams, filterTeams, parseView, rankingLabel, views } from "@/features/duals/model";
import { HistoricalBrackets, ResultsArchive } from "@/features/duals/Archives";
import type { Catalog } from "@/features/duals/types";

const Program = lazy(() => import("@/features/duals/Program"));
const labels: Record<string, string> = {
  overview: "Event overview", teams: "Teams", schedule: "Schedule", brackets: "2027 brackets",
  archives: "Results history", "bracket-archive": "Historic brackets", program: "Program",
  watch: "Watch", store: "Apparel", "clear-bag": "Bag policy", media: "Media", news: "News",
};

function ReleaseCalendar({ catalog }: { catalog: Catalog }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[580px] text-left text-sm"><caption className="mb-3 text-left text-white/75">Published release calendar · Central time · Approval required separately</caption><thead className="bg-[#17214B]"><tr><th scope="col" className="p-3">Division</th><th scope="col" className="p-3">Scheduled release</th><th scope="col" className="p-3">Snapshot status</th></tr></thead><tbody>{catalog.releaseCalendar.map(r => <tr key={r.division} className="border-b border-white/10"><th scope="row" className="p-3 font-medium">{catalog.divisions.find(d => d.id === r.division)?.name || r.division}</th><td className="p-3">{centralDate(r.at)}</td><td className="p-3 text-[#F5C842]">No approved payload supplied</td></tr>)}</tbody></table></div>;
}
function Overview({ catalog }: { catalog: Catalog }) {
  return <div className="space-y-8">
    <section className="grid overflow-hidden border border-white/15 bg-[#17214B]/30 md:grid-cols-2"><div className="p-6 md:p-8"><p className="text-xs font-bold uppercase tracking-widest text-[#F5C842]">NWCA / USMC · Presented by Cliff Keen, Resilite &amp; Theraworx Protect</p><h2 className="mt-4 font-display text-4xl uppercase md:text-5xl">Seven divisions.<br />One championship stage.</h2><p className="mt-5 flex items-center gap-2"><CalendarDays className="h-5 w-5 text-[#F5C842]" />{catalog.event.datesLabel}</p><p className="mt-3 flex items-center gap-2"><MapPin className="h-5 w-5 text-[#F5C842]" />{catalog.event.venue} · {catalog.event.city}</p><p className="mt-3 text-sm text-white/70">Hosted by {catalog.event.host}. The supplied public field contains {eventTeams(catalog).length} teams across {catalog.divisions.length} divisions.</p><div className="mt-6 flex flex-wrap gap-3"><External href={catalog.event.ticketsUrl}><Ticket className="h-4 w-4" />Tickets · UNI ticket vendor</External><Link href={dualsHref("schedule")} className={toolButtonClass}>Event schedule</Link><Link href={dualsHref("program")} className={toolButtonClass}><FileText className="h-4 w-4" />Native program</Link></div></div><figure className="flex flex-col"><Photo asset="duals/img/m-dome-wide.jpg" alt="Wrestling at the National Duals in the UNI-Dome" className="h-full min-h-64 w-full object-cover" /><figcaption className="p-2 text-right text-[10px] text-white/60">{catalog.photoCredit}</figcaption></figure></section>
    <section><div className="mb-5 flex flex-wrap items-end justify-between gap-3"><h2 className="font-display text-3xl uppercase">The 2027 field</h2><Link href={dualsHref("teams")} className="text-sm text-[#F5C842] underline">Browse all 113 public team profiles</Link></div><DivisionCards catalog={catalog} /></section>
    <Section title="Bracket release calendar"><p className="mb-4 text-sm text-white/75">The calendar is published event information, not an approved bracket. This snapshot contains no 2027 bracket payload and does not unlock automatically as time passes.</p><ReleaseCalendar catalog={catalog} /></Section>
    <div className="grid gap-5 md:grid-cols-2"><Section title="Follow every mat"><p className="mb-5 text-sm text-white/75">Source-configured FloWrestling coverage is an external provider service. Subscription, availability and event access are managed by FloWrestling, not this site.</p><External href={catalog.event.watchAllUrl}><Tv className="h-4 w-4" />FloWrestling · external watch provider</External></Section><Section title="Event apparel"><p className="mb-5 text-sm text-white/75">Official event apparel is offered through the configured external itemorder store. This is not the NWCA website cart or checkout.</p><External href={catalog.event.storeUrl}><ShoppingBag className="h-4 w-4" />Shop · external apparel vendor</External></Section></div>
    <Sponsors catalog={catalog} />
  </div>;
}
function Teams({ catalog, params, update }: { catalog: Catalog; params: URLSearchParams; update: (values: Record<string, string>) => void }) {
  const all = eventTeams(catalog);
  const division = catalog.divisions.some(d => d.id === params.get("div")) ? params.get("div")! : "all";
  const query = params.get("q") || "";
  const sort = params.get("sort") === "name" ? "name" : "rank";
  const filtered = filterTeams(all, division, query, sort);
  const size = 24;
  const requested = Number(params.get("page") || 1);
  const page = Math.max(1, Math.min(Number.isFinite(requested) ? Math.floor(requested) : 1, Math.max(1, Math.ceil(filtered.length / size))));
  return <div className="space-y-6"><Section title="Meet the teams"><p className="mb-5 text-sm text-white/75">113 public entries, not 116. Rankings below are the supplied {catalog.rankings.season} snapshot, captured {new Date(catalog.rankings.updated).toUTCString()}; they are not event seeds or live rankings.</p><div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"><DivisionFilter divisions={catalog.divisions} value={division} onChange={div => update({ div, page: "1" })} /><label className="block text-sm text-white/80"><span className="mb-2 block">Search teams, coaches or locations</span><input type="search" className={toolInputClass} value={query} onChange={e => update({ q: e.target.value, page: "1" })} placeholder="School, city, head coach…" /></label><SelectField label="Sort teams" value={sort} onChange={value => update({ sort: value, page: "1" })}><option value="rank">Ranked, receiving votes, then name</option><option value="name">School name A–Z</option></SelectField><button className={toolButtonClass} disabled={!filtered.length} onClick={() => downloadCsv("national-duals-teams.csv", ["Division", "School", "Coach", "City", "Conference", "Ranking", "Ranking snapshot"], filtered.map(t => [t.division.name, t.name, t.coach, t.city, t.conference, rankingLabel(t.ranking), catalog.rankings.updated]))}><Download className="h-4 w-4" />Filtered team CSV</button></div><p role="status" className="mt-4 text-sm text-[#F5C842]">{filtered.length} of {all.length} teams</p><p className="mt-2 text-xs text-white/65">NAIA Women contains 17 entries; its published configuration says 16-line championship format. All 17 are retained; no 17-team draw is invented.</p></Section>
      {!filtered.length ? <Empty /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filtered.slice((page - 1) * size, page * size).map(t => <TeamCard key={`${t.division.id}-${t.slug}`} team={t} catalog={catalog} />)}</div>}<Pager page={page} size={size} count={filtered.length} onChange={value => update({ page: String(value) })} /></div>;
}
function Schedules({ catalog, division, update }: { catalog: Catalog; division: string; update: (values: Record<string, string>) => void }) {
  const selected = catalog.divisions.some(d => d.id === division) ? division : "all";
  return <div className="space-y-6"><div className="max-w-md"><DivisionFilter divisions={catalog.divisions} value={selected} onChange={div => update({ div })} /></div>{catalog.divisions.filter(d => selected === "all" || d.id === selected).map(d => <Section title={`${d.name} schedule`} key={d.id}><ScheduleTable division={d} schedule={catalog.schedule[d.id]} /><div className="mt-5 flex flex-wrap gap-3"><External href={d.opcUrl}>TrackWrestling · external results</External><External href={d.bracketUrl}>FloWrestling · external event information</External><Link href={dualsHref("brackets", { div: d.id })} className={toolButtonClass}>2027 publication status</Link></div></Section>)}</div>;
}
function CurrentBrackets({ catalog, division }: { catalog: Catalog; division: string }) {
  return <div className="space-y-6"><Section title="2027 brackets not published in this snapshot"><p className="mb-4 text-[#F5C842]">{catalog.currentBrackets.reason}</p><p className="mb-5 text-sm text-white/75">No current seeds, matchups or results have been imported. A separately reviewed public publication is required before this read-only site can display a current draw. Future release dates do not count as approval.</p><div className="mb-6 flex flex-wrap gap-3"><Link href={dualsHref("schedule", { div: division })} className={toolButtonClass}>View published schedule</Link><Link href={dualsHref("bracket-archive")} className={toolButtonClass}>Explore historical scored brackets</Link></div><ReleaseCalendar catalog={catalog} /></Section><Section title="Published division formats"><div className="space-y-4">{catalog.divisions.filter(d => division === "all" || d.id === division).map(d => <article key={d.id}><h3 className="font-bold">{d.name} · {catalog.teams[d.id].length} teams</h3><p className="mt-1 text-sm text-white/70">{d.bracket.note}</p>{d.id === "naiaw" && <p className="mt-1 text-sm text-[#F5C842]">17 public entries vs. a 16-line format in source configuration; draw requires confirmation.</p>}</article>)}</div></Section></div>;
}
function Policy({ catalog }: { catalog: Catalog }) {
  return <Section title="UNI-Dome clear bag policy"><p className="mb-5 text-white/80">{catalog.clearBag.summary}</p><p className="mb-5 border-l-2 border-[#F5C842] pl-4 text-sm text-[#F5C842]">The supplied public policy is provisional: “{catalog.clearBag.note}” Confirm final venue rules before travel.</p><div className="grid gap-6 md:grid-cols-2"><div><h3 className="mb-3 font-bold">Allowed in the source policy</h3><ul className="list-disc space-y-3 pl-5 text-sm text-white/80">{catalog.clearBag.allowed.map(p => <li key={p}>{p}</li>)}</ul></div><div><h3 className="mb-3 font-bold">Not allowed in the source policy</h3><ul className="list-disc space-y-3 pl-5 text-sm text-white/80">{catalog.clearBag.notAllowed.map(p => <li key={p}>{p}</li>)}</ul></div></div></Section>;
}
function Media() {
  return <Section title="Media credentials · service unavailable"><p className="mb-4 text-[#F5C842]">This read-only migration does not accept media applications, credential changes, footage agreements or signatures.</p><p className="text-sm leading-relaxed text-white/75">The original credential submission, email recovery, private edit links and reviewer workflows require an authorized private backend. No form is provided here and no personal information is collected or stored. Current application availability, deadlines, detailed media/footage policy and coordinator details were not included in the approved public JSON snapshot; do not treat this page as an application or approved credential.</p></Section>;
}
function News({ catalog }: { catalog: Catalog }) {
  return <Section title="National Duals news"><Empty>The source news feed was dynamic and no public article-feed snapshot was supplied. There is no live news feed in this migration.</Empty><h3 className="mt-6 mb-3 font-bold">Available public recap sources</h3><div className="space-y-3">{catalog.recaps.map(r => <div key={r.year}><External href={r.recapUrl} className="text-sm text-[#F5C842] underline">{r.year} · {r.headline} · NWCA external source</External></div>)}</div></Section>;
}

export default function NationalDuals() {
  const state = useMigrationData<Catalog>("duals/catalog.json");
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const view = parseView(params.get("view"));
  const catalog = state.data;
  const update = (values: Record<string, string>) => {
    const next = new URLSearchParams(search);
    next.set("view", view);
    Object.entries(values).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    navigate(`/duals?${next.toString()}`, { replace: true });
  };
  const division = catalog?.divisions.some(d => d.id === params.get("div")) ? params.get("div")! : "all";
  return <NwcaToolLayout title="National Duals" eyebrow="2027 NWCA / USMC Championships" description="January 8–9, 2027 · UNI-Dome · Cedar Falls, Iowa. Explore the seven-division event, 113 public team profiles, schedule and historical results in a native, read-only snapshot." sourceDate="December 28, 2026 · rankings retain individual release dates">
    <nav aria-label="National Duals views" className="duals-print-hide mb-7 flex flex-wrap gap-2">{views.map(v => <Link href={dualsHref(v)} key={v} aria-current={view === v ? "page" : undefined} className={`${toolButtonClass} ${view === v ? "border-[#F5C842] bg-[#17214B] !text-[#F5C842]" : ""}`}>{labels[v]}</Link>)}</nav>
    <PublicDataState {...state} />
    {catalog && !catalog.divisions.length && <Empty>No public event divisions were supplied.</Empty>}
    {catalog && catalog.divisions.length > 0 && <>
      {view === "overview" && <Overview catalog={catalog} />}
      {view === "teams" && <Teams catalog={catalog} params={params} update={update} />}
      {view === "schedule" && <Schedules catalog={catalog} division={division} update={update} />}
      {view === "brackets" && <CurrentBrackets catalog={catalog} division={division} />}
      {view === "archives" && <ResultsArchive catalog={catalog} year={params.get("year") || "all"} division={params.get("histdiv") || "all"} update={update} />}
      {view === "bracket-archive" && <HistoricalBrackets year={params.get("year") || "2026"} division={params.get("div") || "all"} update={update} />}
      {view === "program" && <Suspense fallback={<p role="status">Loading native program…</p>}><Program catalog={catalog} /></Suspense>}
      {view === "watch" && <Section title="Watch · external provider"><p className="mb-5 text-white/75">{catalog.event.watchAllLabel}. FloWrestling handles streaming, subscriptions and availability. This snapshot does not include a native video player or live mat feed.</p><External href={catalog.event.watchAllUrl}><Tv className="h-4 w-4" />Continue to FloWrestling</External></Section>}
      {view === "store" && <Section title="Official event apparel · external vendor"><p className="mb-5 text-white/75">Browse the public event store supplied in the source configuration. Orders, availability and payments are handled by the external vendor, not this NWCA website cart.</p><External href={catalog.event.storeUrl}><ShoppingBag className="h-4 w-4" />Continue to itemorder apparel store</External></Section>}
      {view === "clear-bag" && <Policy catalog={catalog} />}
      {view === "media" && <Media />}
      {view === "news" && <News catalog={catalog} />}
      <p className="duals-print-hide mt-8 border-t border-white/15 pt-5 text-xs leading-relaxed text-white/60">Public snapshot only. Rankings, schedules, results and links do not refresh live. Current brackets require separate approval and republication. No staff login, submissions, email or administrative writes are available. {catalog.photoCredit}. Vendor links open external sites; service availability and transactions are not provided by this migration.</p>
    </>}
  </NwcaToolLayout>;
}
