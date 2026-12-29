import { Link } from "wouter";
import { createPortal } from "react-dom";
import { ExternalLink, Mail, Phone, ArrowRight } from "lucide-react";
import { toolButtonClass } from "@/components/NwcaToolLayout";
import { STATE_MAP, type StateData } from "@/data/stateWrestlingData";
import {
  type Catalog, type Gender, type Organization, type Profile, type Representative,
  DIVISIONS, NATIONAL, emailHref, phoneHref, formatPhone, safeUrl,
  representatives, organizations, latestPositive, trendSummary, trendPath,
} from "./domain";

const number = (value: number | null | undefined) => value != null && value > 0 ? value.toLocaleString("en-US") : "—";
const panel = "border border-white/15 bg-[#17214B]/35 p-5 md:p-6";
const heading = "font-display text-2xl uppercase text-white";

export function ExternalResource({ href, children }: { href?: string; children: React.ReactNode }) {
  const url = safeUrl(href);
  return url ? <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-words text-[#F5C842] underline decoration-white/30 underline-offset-4 hover:decoration-[#F5C842]">{children}<ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="sr-only"> (external, opens new tab)</span></a> : <span>{children}</span>;
}

function People({ people, role }: { people: Representative[]; role: string }) {
  return <div className="space-y-3"><h4 className="font-condensed text-sm uppercase tracking-wider text-white/70">{role}</h4>{people.length ? people.map(person => <div key={person.name} className="border-l-2 border-[#C41E3A] bg-white/5 p-3">
    <p className="font-semibold">{person.name}</p>
    {person.emails.map(email => <div key={email} className="mt-1 break-all text-sm">{emailHref(email) ? <a href={emailHref(email)} className="inline-flex items-center gap-2 text-[#F5C842] hover:underline"><Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{email}</a> : email}</div>)}
  </div>) : <div className="border border-dashed border-white/25 p-3 text-sm"><p>Not yet assigned in this snapshot.</p><a className="mt-2 inline-block text-[#F5C842] underline" href={`mailto:technology@nwca.cc?subject=${encodeURIComponent(`NWCA state representative: ${role}`)}`}>Interested? Contact NWCA</a></div>}</div>;
}

function OrganizationList({ rows, label }: { rows: Organization[]; label: string }) {
  return <div><h4 className="mb-3 font-condensed text-sm uppercase tracking-wider text-white/70">{label}</h4>{rows.length ? <ul className="space-y-3">{rows.map((org, i) => <li key={`${org[0]}-${i}`} className="border-l-2 border-white/20 pl-3">
    <p className="font-semibold">{org[0]}</p>
    {org[1] && <p className="mt-1 text-sm">{phoneHref(org[1]) ? <a href={phoneHref(org[1])} className="inline-flex items-center gap-2 text-[#F5C842] hover:underline"><Phone className="h-3 w-3" aria-hidden="true" />{formatPhone(org[1])}</a> : formatPhone(org[1])}</p>}
    {org[2] && <p className="mt-1 break-all text-sm"><ExternalResource href={org[2]}>Visit organization</ExternalResource><span className="sp-print-url"> {safeUrl(org[2])}</span></p>}
  </li>)}</ul> : <p className="text-sm text-white/65">None listed in this snapshot.</p>}</div>;
}

export function NationalResources() {
  return <section className={panel}><h3 className={heading}>National contacts & resources</h3><ul className="mt-4 space-y-3 text-sm">{NATIONAL.map(([label, url]) => <li key={label}>{url.startsWith("mailto:") ? <a href={url} className="text-[#F5C842] underline hover:decoration-[#F5C842]">{label} · {url.slice(7)}</a> : <ExternalResource href={url}>{label}</ExternalResource>}</li>)}</ul></section>;
}

export function Contacts({ profile }: { profile: Profile }) {
  const reps = representatives(profile), orgs = organizations(profile);
  return <>
    <section className={panel}><h3 className={heading}>NWCA state representatives</h3><div className="mt-4 grid gap-5 sm:grid-cols-2"><People people={reps.b} role="Boys state rep" /><People people={reps.g} role="Girls state rep" /></div><p className="mt-4 text-xs leading-relaxed text-white/60">Public NWCA directory snapshot · December 28, 2026. Confirm contact information with the organization.</p></section>
    <section className={panel}><h3 className={heading}>State organizations</h3><div className="mt-4 grid gap-6 sm:grid-cols-2"><OrganizationList rows={orgs.associations} label="State associations" /><OrganizationList rows={orgs.coaches} label="Coaches associations" /></div></section>
  </>;
}

function TrendChart({ values, years, label, gender }: { values: (number | null)[]; years: number[]; label: string; gender: Gender }) {
  const valid = values.filter((value): value is number => value !== null && value > 0);
  if (!valid.length) return <p className="py-8 text-sm text-white/65">No participation data reported.</p>;
  const max = Math.max(...valid), power = Math.pow(10, Math.floor(Math.log10(max)));
  const factor = max / power, top = (factor <= 1 ? 1 : factor <= 2 ? 2 : factor <= 5 ? 5 : 10) * power;
  const x = (i: number) => 54 + (354 * i / Math.max(1, years.length - 1));
  const y = (v: number) => 16 + 144 * (1 - v / top);
  const color = gender === "b" ? "#8BB4FF" : "#FF8CA4";
  return <svg className="mt-4 h-auto w-full" viewBox="0 0 430 192" role="img" aria-label={`${label}: participation ${years[0]}–${years.at(-1)}. Missing years are gaps; values in the table below.`}>
    <title>{label} participation trends</title><desc>Zero and null values indicate unreported or unavailable seasons, not zero participation. The line breaks at missing values.</desc>
    {[0, top / 2, top].map(tick => <g key={tick}><line x1="54" x2="408" y1={y(tick)} y2={y(tick)} stroke="#ffffff30" /><text x="48" y={y(tick) + 4} textAnchor="end" fill="#d1d5db" fontSize="10">{tick.toLocaleString("en-US")}</text></g>)}
    {years.map((year, i) => i % 2 === 0 || i === years.length - 1 ? <text key={year} x={x(i)} y="182" textAnchor="middle" fill="#d1d5db" fontSize="10">{year}</text> : null)}
    <path d={trendPath(values, x, y)} fill="none" stroke={color} strokeWidth="2.5" />
    {values.map((value, i) => value != null && value > 0 ? <circle key={years[i]} cx={x(i)} cy={y(value)} r="3.5" fill={color}><title>{years[i]}: {value.toLocaleString("en-US")}</title></circle> : null)}
  </svg>;
}

export function TrendNumbers({ catalog, name }: { catalog: Catalog; name: string }) {
  const series = catalog.trends.s[name];
  return series ? <div className="overflow-x-auto"><table className="sp-table w-full text-left text-sm"><caption className="sr-only">{name} reported participation by year, 2016–2026</caption><thead><tr><th scope="col">Year</th><th scope="col">Boys</th><th scope="col">Girls</th></tr></thead><tbody>{catalog.trends.years.map((year, i) => <tr key={year}><th scope="row">{year}</th><td>{number(series.b[i])}</td><td>{number(series.g[i])}</td></tr>)}</tbody></table></div> : <p>No imported participation series for this region.</p>;
}

export function Participation({ catalog, state }: { catalog: Catalog; state: StateData }) {
  const series = catalog.trends.s[state.name];
  return <section className={panel}><h3 className={heading}>Participation trends · 2016–2026</h3><p className="mt-2 text-sm text-white/65">NWCA participation workbooks · imported December 28, 2026. Latest reported values may precede 2026.</p>
    {series ? <><div className="mt-5 grid gap-6 md:grid-cols-2">{(["b", "g"] as const).map(gender => {
      const summary = trendSummary(series[gender], catalog.trends.years);
      return <div key={gender}><h4 className="font-condensed text-lg uppercase">{gender === "b" ? "Boys" : "Girls"}</h4><p className="mt-2 font-display text-4xl text-[#F5C842]">{number(summary?.latest.value)}</p><p className="mt-1 text-sm text-white/75">{summary ? `${summary.latest.year} reported participants${gender === "b" && summary.latest.year === 2026 && catalog.trends.nf.includes(state.name) ? " · NFHS" : ""}` : "No data reported"}</p>
        {summary && <p className="mt-2 text-xs leading-relaxed text-white/65">First: {number(summary.first.value)} ({summary.first.year}) · Change: {summary.change >= 0 ? "+" : ""}{summary.change.toLocaleString("en-US")}{summary.percent !== null ? ` (${summary.percent >= 0 ? "+" : ""}${summary.percent}%)` : ""} · Peak: {number(summary.peak.value)} ({summary.peak.year})</p>}
        <TrendChart values={series[gender]} years={catalog.trends.years} label={`${state.name} ${gender === "b" ? "boys" : "girls"}`} gender={gender} />
      </div>;
    })}</div><details className="mt-4 border-t border-white/15 pt-4"><summary className="cursor-pointer text-[#F5C842] hover:underline">Show yearly participation numbers</summary><TrendNumbers catalog={catalog} name={state.name} /></details></> : <p className="mt-4 text-white/70">No imported participation series for {state.name}.</p>}
    <p className="mt-4 text-xs leading-relaxed text-white/65">{catalog.trends.note}</p>
  </section>;
}

export function StateResources({ catalog, state, profile }: { catalog: Catalog; state: StateData; profile?: Profile }) {
  const college = catalog.college[state.abbr];
  return <section className={panel}><h3 className={heading}>Reports & next steps</h3><ul className="mt-4 space-y-3 text-sm">
    {profile?.b && <li><ExternalResource href={profile.b}>Original boys chart · NWCA SharePoint reference</ExternalResource></li>}
    {profile?.g && <li><ExternalResource href={profile.g}>Original girls chart · NWCA SharePoint reference</ExternalResource></li>}
    {profile?.tb && <li><ExternalResource href={profile.tb}>{profile.tb === profile.tg ? "State individual tournament (boys & girls)" : "State boys individual tournament"}</ExternalResource></li>}
    {profile?.tg && profile.tg !== profile.tb && <li><ExternalResource href={profile.tg}>State girls individual tournament</ExternalResource></li>}
  </ul>{profile && <p className="mt-3 text-xs text-white/60">Original chart files are not stored locally. External references may require permission or sign-in. Tournament links are shown only where supplied.</p>}
    <div className="mt-6 border-t border-white/15 pt-5"><h4 className="font-condensed text-lg uppercase">College wrestling · imported count snapshot</h4><p className="mt-1 text-xs leading-relaxed text-white/60">Source college.json · December 28, 2026 export; underlying count date and gender coverage are unspecified. These are division totals, not a live program directory.</p>
      {college ? <dl className="mt-4 grid grid-cols-3 gap-3">{Object.entries(DIVISIONS).map(([division, label]) => { const count = college[division as keyof typeof DIVISIONS]; return count != null ? <div key={division} className="border border-white/15 p-2"><dt className="text-xs text-white/70">{label}</dt><dd className="mt-1 font-display text-2xl">{count}</dd></div> : null; })}</dl> : <p className="mt-3 text-sm text-white/65">No college count entry supplied for this region.</p>}
      <Link className={`${toolButtonClass} mt-4`} href={`/grow/where-to-wrestle?state=${state.abbr}`}>Find college programs in {state.abbr}<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
    </div><div className="mt-6 border-t border-white/15 pt-5"><h4 className="font-condensed text-lg uppercase">Coaching careers</h4><p className="mt-2 text-sm leading-relaxed text-white/65">Visit NWCA’s career center for career information and contact options. This read-only profile does not provide a live jobs feed or posting service.</p><Link className={`${toolButtonClass} mt-3`} href="/grow/career-center">Career center<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></div>
  </section>;
}

export function Directory({ catalog, states, pick }: { catalog: Catalog; states: StateData[]; pick: (abbr: string) => void }) {
  return <div className="overflow-x-auto border border-white/15"><table className="sp-table w-full min-w-[850px] text-left text-sm"><caption className="p-4 text-left text-white/70">{states.length} matching states / regions · public directory snapshot, December 28, 2026</caption><thead><tr>{["State", "Boys state rep", "Girls state rep", "State association", "Coaches association"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{states.map(state => {
    const profile = catalog.profiles[state.name], reps = representatives(profile), orgs = organizations(profile);
    return <tr key={state.abbr}><th scope="row"><button className="text-left text-[#F5C842] underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-[#F5C842]" onClick={() => pick(state.abbr)}>{state.name} ({state.abbr})</button>{!profile && <p className="mt-1 text-xs font-normal text-white/60">No imported profile</p>}</th>
      {(["b", "g"] as const).map(gender => <td key={gender}>{reps[gender].length ? reps[gender].map(person => <div key={person.name} className="mb-3 last:mb-0"><p>{person.name}</p>{person.emails.map(email => <p className="mt-1 break-all text-xs" key={email}>{emailHref(email) ? <a className="text-[#F5C842] hover:underline" href={emailHref(email)}>{email}</a> : email}</p>)}</div>) : <span className="text-white/65">{profile ? "Not yet assigned" : "Not available"}</span>}</td>)}
      {[orgs.associations, orgs.coaches].map((rows, i) => <td key={i}>{rows.length ? rows.map((org, index) => <div key={`${org[0]}-${index}`} className="mb-3 last:mb-0"><p>{org[0]}</p>{org[1] && <p className="mt-1 text-xs">{formatPhone(org[1])}</p>}{org[2] && <p className="mt-1 text-xs"><ExternalResource href={org[2]}>Website</ExternalResource></p>}</div>) : <span className="text-white/65">None listed</span>}</td>)}
    </tr>;
  })}{!states.length && <tr><td colSpan={5} className="py-8 text-white/70">No states match. Clear your search or coverage filter.</td></tr>}</tbody></table></div>;
}

export function HistoricalSection({ states, pick }: { states: StateData[]; pick?: (abbr: string) => void }) {
  return <section className={panel}><h3 className={heading}>Historical school & sanctioning snapshot</h3><p className="mt-2 max-w-4xl text-sm leading-relaxed text-white/70">Participation and school counts: NFHS 2023–24. Girls sanctioning and state championship status: existing NWCA site snapshot, May 2025. These historical figures are not combined with the imported 2026 participation series. An em dash indicates no positive value in the existing snapshot.</p><div className="mt-5 overflow-x-auto"><table className="sp-table w-full min-w-[780px] text-left text-sm"><caption className="sr-only">Historical 2023–24 schools and participation, May 2025 girls status</caption><thead><tr>{["State", "Boys schools", "Boys athletes", "Girls schools", "Girls athletes", "Girls status (May 2025)", "Girls state champ (May 2025)"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{states.map(state => <tr key={state.abbr}><th scope="row">{pick ? <button className="text-left text-[#F5C842] underline hover:text-white" onClick={() => pick(state.abbr)}>{state.name}</button> : state.name}</th><td>{number(state.boysSchools)}</td><td>{number(state.boysParticipants)}</td><td>{number(state.girlsSchools)}</td><td>{number(state.girlsParticipants)}</td><td className="capitalize">{state.girlsSanctioned}</td><td>{state.girlsStateChamp ? "Yes" : "No"}</td></tr>)}</tbody></table>{!states.length && <p className="py-5 text-sm text-white/65">No matching historical rows.</p>}</div></section>;
}

export function PrintSheet({ catalog, selected, states }: { catalog: Catalog; selected?: StateData; states: StateData[] }) {
  if (typeof document === "undefined") return null;
  const profile = selected ? catalog.profiles[selected.name] : undefined;
  return createPortal(<section className="state-profiles-print" aria-hidden="true"><h1>NWCA · {selected ? `${selected.name} state profile` : "State representatives directory"}</h1><p>Read-only public snapshot · December 28, 2026 · Prepared {new Date().toLocaleDateString("en-US")} · Confirm contacts with the organization.</p>
    {selected ? <>{profile ? <Contacts profile={profile} /> : <p>No imported public profile for {selected.name}.</p>}<h2>Participation, 2016–2026</h2><TrendNumbers catalog={catalog} name={selected.name} /><p>{catalog.trends.note}</p><StateResources catalog={catalog} state={selected} profile={profile} /><HistoricalSection states={[STATE_MAP[selected.abbr]]} /><NationalResources /></> : <Directory catalog={catalog} states={states} pick={() => {}} />}
    <p>Source: public NWCA state profiles and participation workbooks; historical data labeled separately. Questions: technology@nwca.cc · 717-653-8009.</p>
  </section>, document.body);
}

export function LatestLabel({ catalog, state, gender }: { catalog: Catalog; state: StateData; gender: Gender }) {
  const latest = latestPositive(catalog.trends.s[state.name]?.[gender] || [], catalog.trends.years);
  return <>{latest ? `${latest.value.toLocaleString("en-US")} (${latest.year})` : "No reported data"}</>;
}
