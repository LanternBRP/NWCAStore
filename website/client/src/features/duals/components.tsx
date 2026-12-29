import type { ReactNode } from "react";
import { Link } from "wouter";
import { ExternalLink, MapPin, Users } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { migrationAsset, toolButtonClass, toolInputClass } from "@/components/NwcaToolLayout";
import { dualsHref, rankingLabel } from "./model";
import type { Catalog, Division, EventTeam, Schedule } from "./types";

export const panelClass = "border border-white/15 bg-[#17214B]/30 p-5 md:p-6";
export const headingClass = "font-display text-3xl uppercase md:text-4xl";
export function Section({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return <section className={`${panelClass} ${className}`}><h2 className={`${headingClass} mb-5`}>{title}</h2>{children}</section>;
}
export function Empty({ children = "No records match these filters." }: { children?: ReactNode }) {
  return <p role="status" className="border border-dashed border-white/25 p-6 text-white/75">{children}</p>;
}
export function External({ href, children, className = toolButtonClass }: { href: string; children: ReactNode; className?: string }) {
  if (!href) return null;
  return <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}<ExternalLink aria-label="opens external site" className="ml-1 inline h-3.5 w-3.5 shrink-0" /></a>;
}
export function Photo({ asset, alt, className = "" }: { asset: string; alt: string; className?: string }) {
  const src = migrationAsset(asset);
  return src ? <img src={src} alt={alt} loading="lazy" className={className} /> : null;
}
export function SelectField({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return <label className="block text-sm text-white/80"><span className="mb-2 block">{label}</span><select aria-label={label} className={toolInputClass} value={value} onChange={e => onChange(e.target.value)}>{children}</select></label>;
}
export function DivisionFilter({ divisions, value, onChange, all = true }: { divisions: Division[]; value: string; onChange: (value: string) => void; all?: boolean }) {
  return <SelectField label="Division" value={value} onChange={onChange}>{all && <option value="all">All divisions</option>}{divisions.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</SelectField>;
}
export function Pager({ page, count, size, onChange }: { page: number; count: number; size: number; onChange: (page: number) => void }) {
  const total = Math.max(1, Math.ceil(count / size));
  if (total < 2) return null;
  return <nav aria-label="Results pages" className="mt-6 flex flex-wrap items-center justify-between gap-4"><button className={toolButtonClass} disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button><p className="text-sm text-white/70">Page {page} of {total} · {count} records</p><button className={toolButtonClass} disabled={page >= total} onClick={() => onChange(page + 1)}>Next</button></nav>;
}
export function ScheduleTable({ schedule, division }: { schedule: Schedule; division: Division }) {
  if (!schedule || (!schedule.days.length && !schedule.weighIns.length)) return <Empty>No schedule is available in this snapshot.</Empty>;
  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-2">{schedule.weighIns.map((w, i) => <div key={i} className="border-l-2 border-[#F5C842] bg-white/5 p-4"><p className="font-bold">{w.day} weigh-in · {w.time}</p><p className="mt-1 text-sm text-white/75">{w.detail}</p></div>)}</div>
    <p className="text-sm text-[#F5C842]">All times Central · Published schedule snapshot, subject to change.</p>
    {schedule.days.map(day => <div key={day.day} className="overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm"><caption className="pb-3 text-left font-bold text-base">{division.short} · {day.day}</caption><thead className="bg-[#17214B]"><tr>{["Time (Central)", "Round", "Mats"].map(h => <th scope="col" className="p-3" key={h}>{h}</th>)}</tr></thead><tbody>{day.rows.map((row, i) => <tr key={i} className="border-b border-white/10"><td className="whitespace-nowrap p-3">{row.time}</td><td className="p-3">{row.round}</td><td className="p-3">{row.mats}</td></tr>)}</tbody></table></div>)}
    {schedule.notes.map((note, i) => <p key={i} className="text-sm text-white/70">{note}</p>)}
  </div>;
}
export function TeamProfile({ team, catalog }: { team: EventTeam; catalog: Catalog }) {
  const ranks = catalog.rankings.divisions[team.division.id];
  const r = team.ranking;
  const facts: [string, ReactNode][] = [["Head coach", team.coach], ["Coach tenure (seasons)", team.coachYears], ["Assistant coaches", team.assistants.join(", ")], ["Location", team.city], ["Conference", team.conference], ["Mascot", team.mascot], ["Program founded", team.founded], ["2026 national finish", team.finish2026], ["2026 National Duals finish", team.duals2026]];
  return <>
    <div className="flex items-center gap-4"><Photo asset={team.logo} alt="" className="h-20 w-20 bg-white p-2 object-contain" /><div><DialogTitle className="pr-5 font-display text-3xl uppercase">{team.name}</DialogTitle><DialogDescription className="mt-2 text-white/70">{team.division.name} · Public team profile, December 28, 2026 snapshot</DialogDescription></div></div>
    <p className="text-[#F5C842]">{rankingLabel(r)}{r?.record && ` · Record ${r.record}`}{r?.points && ` · ${r.points} points`}{r?.previous && ` · Previous ${r.previous}`}{r?.firstPlace ? ` · ${r.firstPlace} first-place votes` : ""}{r?.rv !== undefined && ` · ${r.rv} receiving-votes points`}</p>
    <dl className="grid gap-3 text-sm sm:grid-cols-2">{facts.map(([label, value]) => <div key={label}><dt className="text-white/60">{label}</dt><dd className="mt-0.5 font-medium">{value !== "" && value !== undefined ? value : "Not supplied"}</dd></div>)}</dl>
    <div className="space-y-2 border-t border-white/15 pt-4 text-sm"><p>Season {catalog.rankings.season} · Snapshot captured {new Date(catalog.rankings.updated).toUTCString()}</p>{(["team", "national", "regional"] as const).map(scope => {
      const release = ranks[scope];
      return release ? <p key={scope} className="text-white/70"><strong className="capitalize text-white">{scope}</strong>: {release.source} · {release.type} · {release.week} · {release.date}{release.url && <> · <External href={release.url} className="text-[#F5C842] underline">Source</External></>}</p> : null;
    })}</div>
    {team.division.individualRankings === false ? <p className="text-sm text-white/70">Individual rankings are not supplied for this event division.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[470px] text-left text-sm"><caption className="pb-2 text-left font-bold">Ranked wrestlers in the public snapshot</caption><thead><tr>{["Wt.", "Wrestler", "National", "Regional", "Region"].map(h => <th key={h} scope="col" className="border-b border-white/20 p-2">{h}</th>)}</tr></thead><tbody>{r?.wrestlers.map((w, i) => <tr key={i} className="border-b border-white/10"><td className="p-2">{w.weight}</td><td className="p-2">{w.name}</td><td className="p-2">{w.nat ?? "—"}</td><td className="p-2">{w.reg ?? "—"}</td><td className="p-2">{w.region || "—"}</td></tr>)}</tbody></table>{!r?.wrestlers.length && <p className="py-3 text-sm text-white/65">No ranked-wrestler records were supplied for this team.</p>}</div>}
    {team.division.id === "d3w" && <p className="text-sm text-white/65">The source uses the all-NCAA women’s ranking feed for Division III women; this is not a separate D3-only ranking.</p>}
    <Link href="/rankings" className={toolButtonClass}>NWCA rankings archive</Link>
  </>;
}
export function TeamCard({ team, catalog }: { team: EventTeam; catalog: Catalog }) {
  return <Dialog><DialogTrigger asChild><button className="group flex w-full items-center gap-4 border border-white/15 bg-[#17214B]/30 p-4 text-left transition-colors hover:border-[#F5C842] focus-visible:outline-2 focus-visible:outline-[#F5C842]">
    <Photo asset={team.logo} alt="" className="h-16 w-16 shrink-0 bg-white p-2 object-contain" /><span className="min-w-0 flex-1"><span className="block text-xs text-[#F5C842]">{team.division.short} · {rankingLabel(team.ranking)}</span><span className="mt-1 block font-bold group-hover:text-[#F5C842]">{team.name}</span><span className="mt-1 flex items-center gap-1 text-xs text-white/65"><MapPin className="h-3 w-3 shrink-0" />{team.city || "Location not supplied"}</span><span className="mt-2 block text-xs underline text-white/75">View team profile</span></span>
  </button></DialogTrigger><DialogContent className="max-h-[88dvh] overflow-y-auto rounded-none border-white/25 bg-[#0A1628] text-white sm:max-w-3xl"><TeamProfile team={team} catalog={catalog} /></DialogContent></Dialog>;
}
export function Sponsors({ catalog }: { catalog: Catalog }) {
  return <Section title="Championship partners"><div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(catalog.sponsors).map(([tier, list]) => <div key={tier}><h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-[#F5C842]">{tier}</h3>{list.map(s => <div className="mb-4" key={s.name}>{s.url ? <External href={s.url} className="block text-sm text-white hover:text-[#F5C842]"><Photo asset={s.logo} alt={s.name} className="mb-2 h-16 max-w-full object-contain object-left" />{s.name}</External> : <><Photo asset={s.logo} alt={s.name} className="h-16 max-w-full object-contain" />{s.name}</>}</div>)}</div>)}</div></Section>;
}
export function DivisionCards({ catalog }: { catalog: Catalog }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{catalog.divisions.map(d => <Link href={dualsHref("teams", { div: d.id })} key={d.id} className="group overflow-hidden border border-white/15 bg-[#17214B]/30 hover:border-[#F5C842]"><Photo asset={d.photo} alt={`${d.name} wrestling`} className="h-40 w-full object-cover" /><div className="p-4"><h3 className="font-display text-2xl uppercase group-hover:text-[#F5C842]">{d.name}</h3><p className="mt-2 flex items-center gap-2 text-sm text-white/75"><Users className="h-4 w-4" />{catalog.teams[d.id].length} teams · View profiles</p></div></Link>)}</div>;
}
