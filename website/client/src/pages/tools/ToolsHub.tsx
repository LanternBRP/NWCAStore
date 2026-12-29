import { Link } from "wouter";
import { ArrowUpRight, Award, Building2, Flag, Images, MapPin, Trophy } from "lucide-react";
import NwcaToolLayout from "@/components/NwcaToolLayout";

const tools = [
  { path: "/rankings", number: "01", title: "College rankings", label: "The competitive picture", text: "Explore team and individual polls by division, season and release.", icon: Trophy },
  { path: "/awards", number: "02", title: "Awards archive", label: "Recognizing achievement", text: "Find the coaches, wrestlers and programs honored throughout NWCA history.", icon: Award },
  { path: "/grow/where-to-wrestle", number: "03", title: "Where to wrestle", label: "Find your next opportunity", text: "Search men's and women's collegiate programs by division, school and location.", icon: MapPin },
  { path: "/grow/state-map", number: "04", title: "State profiles", label: "Wrestling, state by state", text: "Explore participation, associations and state representative contacts.", icon: Building2 },
  { path: "/duals", number: "05", title: "National Duals", label: "One event. Every division.", text: "Find championship teams, the schedule and event information.", icon: Flag },
  { path: "/logos", number: "06", title: "College logo library", label: "Represent the program", text: "Search and download college wrestling program logos, including the archive.", icon: Images },
];

export default function ToolsHub() {
  return <NwcaToolLayout title="Wrestling resources" eyebrow="NWCA tools" description="The programs, people and results shaping wrestling. Explore the NWCA's research and reference tools in one place.">
    <div className="grid gap-px border border-white/15 bg-white/15 md:grid-cols-2">
      {tools.map(tool => <Link key={tool.path} href={tool.path} className="group relative bg-[#0d1b30] p-7 transition-colors hover:bg-[#152641] md:p-9">
        <div className="flex items-center justify-between"><tool.icon className="h-7 w-7 text-[#C41E3A]" /><span className="font-condensed text-xs tracking-widest text-white/40">{tool.number}</span></div>
        <p className="mt-8 font-condensed text-[11px] uppercase tracking-[0.16em] text-[#F5C842]">{tool.label}</p>
        <h2 className="mt-2 font-display text-3xl uppercase text-white md:text-4xl">{tool.title}</h2>
        <p className="mt-3 max-w-lg font-body text-sm leading-relaxed text-white/70">{tool.text}</p>
        <span className="mt-6 inline-flex items-center gap-2 font-condensed text-xs uppercase tracking-widest text-white group-hover:text-[#F5C842]">Explore <ArrowUpRight className="h-4 w-4" /></span>
      </Link>)}
    </div>
  </NwcaToolLayout>;
}
