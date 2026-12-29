import { Link } from "wouter";
import { Printer } from "lucide-react";
import { toolButtonClass } from "@/components/NwcaToolLayout";
import { eventTeams, rankingLabel } from "./model";
import { External, Photo, ScheduleTable, Section, Sponsors } from "./components";
import type { Catalog } from "./types";

export default function Program({ catalog }: { catalog: Catalog }) {
  const teams = eventTeams(catalog);
  return <div className="duals-print space-y-6">
    <style>{`@media print {
      body:has(.duals-print) { background: white !important; color: black !important; }
      body:has(.duals-print) nav, body:has(.duals-print) footer, .duals-print-hide { display: none !important; }
      .duals-print, .duals-print * { color: black !important; border-color: #bbb !important; background: white !important; }
      .duals-program-section { break-before: page; }
      .duals-print tr, .duals-print .duals-program-team { break-inside: avoid; }
      .duals-print table { min-width: 0 !important; }
      .duals-print a { text-decoration: none; }
    }`}</style>
    <Section title="2027 native event program">
      <div className="duals-print-hide mb-5 space-y-4"><p className="text-sm text-white/75">Accessible scroll and print edition generated from the December 28, 2026 public snapshot. This is a native data-based program, not the original 113-page illustrated flipbook. Flip animation, page thumbnails, original ad artwork and PDF download are not included; their embedded QR destinations and legacy links require review/regeneration.</p><button className={toolButtonClass} onClick={() => window.print()}><Printer className="h-4 w-4" />Print / save native program</button><nav aria-label="Program contents" className="flex flex-wrap gap-3 text-sm text-[#F5C842]"><a className="underline" href="#duals-welcome">Welcome</a>{catalog.divisions.map(d => <a className="underline" href={`#program-${d.id}`} key={d.id}>{d.short}</a>)}<a className="underline" href="#duals-program-history">Results history</a><a className="underline" href="#duals-program-partners">Partners</a></nav></div>
      <h3 className="font-display text-3xl uppercase">{catalog.event.name}</h3><p className="mt-3 text-lg text-[#F5C842]">{catalog.event.datesLabel} · {catalog.event.venue} · {catalog.event.city}</p><p className="mt-2">{teams.length} teams · {catalog.divisions.length} divisions · All schedule times Central</p><p className="mt-3 text-sm">Public read-only snapshot · December 28, 2026. No approved 2027 bracket was supplied. The scheduled publication calendar does not make a bracket available.</p>
    </Section>
    <section id="duals-welcome" className="scroll-mt-24"><Section title={catalog.program.welcome.title}><div className="space-y-4 text-sm leading-relaxed text-white/85">{catalog.program.welcome.paragraphs.map((p, i) => <p key={i}>{p}</p>)}{catalog.program.welcome.signers.map(s => <p key={s.name}><strong>{s.name}</strong> · {s.title}</p>)}</div></Section></section>
    {catalog.divisions.map(d => <section id={`program-${d.id}`} className="duals-program-section scroll-mt-24 space-y-6" key={d.id}>
      <Section title={d.name}><p className="mb-4 text-sm">{catalog.teams[d.id].length} teams · Format: {d.bracket.note}</p><p className="mb-4 text-xs text-white/65">Rankings season {catalog.rankings.season} · Team release {catalog.rankings.divisions[d.id].team?.date || "not supplied"}. Rankings are not tournament seeds.</p>
        <div className="grid gap-4 md:grid-cols-2">{teams.filter(t => t.division.id === d.id).map(t => <article key={t.slug} className="duals-program-team border border-white/15 p-4"><div className="mb-3 flex items-center gap-3"><Photo asset={t.logo} alt="" className="h-12 w-12 bg-white p-1 object-contain" /><h4 className="font-bold">{t.name} <span className="text-[#F5C842]">{rankingLabel(t.ranking)}</span></h4></div><dl className="space-y-1 text-sm"><div><dt className="inline text-white/60">Head coach: </dt><dd className="inline">{t.coach || "Not supplied"}{t.coachYears ? ` · ${t.coachYears} seasons` : ""}</dd></div><div><dt className="inline text-white/60">Assistants: </dt><dd className="inline">{t.assistants.join(", ") || "Not supplied"}</dd></div><div><dt className="inline text-white/60">Location: </dt><dd className="inline">{t.city || "Not supplied"}</dd></div><div><dt className="inline text-white/60">Founded: </dt><dd className="inline">{t.founded || "Not supplied"}</dd></div><div><dt className="inline text-white/60">2026 nationals / National Duals: </dt><dd className="inline">{t.finish2026 || "—"} / {t.duals2026 || "—"}</dd></div></dl></article>)}</div>
      </Section><Section title={`${d.short} schedule`}><ScheduleTable schedule={catalog.schedule[d.id]} division={d} /></Section>
    </section>)}
    <section id="duals-program-history" className="duals-program-section scroll-mt-24"><Section title="Results history">{catalog.history.years.map(y => <section key={y.year} className="mb-6"><h3 className="mb-3 font-display text-2xl">{y.year}</h3><div className="grid gap-4 sm:grid-cols-2">{y.divisions.map(d => <div key={d.division} className="text-sm"><h4 className="mb-1 font-bold">{d.division}</h4><ol className="list-inside list-decimal space-y-1">{d.places.map((p, i) => <li key={i}>{p}</li>)}</ol></div>)}</div></section>)}<Link href="/duals?view=bracket-archive" className={`${toolButtonClass} duals-print-hide`}>Explore scored historical brackets</Link></Section></section>
    <section id="duals-program-partners" className="duals-program-section scroll-mt-24 space-y-6"><Sponsors catalog={catalog} /><Section title="Program advertisers"><p className="mb-4 text-sm text-white/65">Public sponsor destinations from the original program. Advertisements are listed as text until artwork/QR review is complete.</p><div className="grid gap-3 sm:grid-cols-2">{catalog.program.advertisers.map((a, i) => <External key={i} href={a.url} className="text-sm text-[#F5C842] underline">{a.sponsor}</External>)}</div></Section></section>
    <p className="text-xs text-white/60">{catalog.photoCredit}. Rankings and historical results retain their source dates; this edition is not a live feed.</p>
  </div>;
}
