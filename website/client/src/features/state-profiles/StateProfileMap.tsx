import { useMemo, useState } from "react";
import { STATE_PATHS } from "@/data/statePaths";
import { STATE_MAP, type StateData } from "@/data/stateWrestlingData";
import { type Catalog, type Layer, coverage, latestPositive, representatives } from "./domain";

const SMALL_LABELS: Record<string, [number, number]> = {
  CT: [799.6, 136.6], DE: [771.5, 184.2], DC: [751, 196.4], MD: [756.4, 197],
  MA: [822.8, 121.1], NH: [802.8, 88.4], NJ: [777.7, 168.3], RI: [816.9, 129.7], VT: [790, 88.9],
};
function center(abbr: string, path: string): [number, number] {
  if (SMALL_LABELS[abbr]) return SMALL_LABELS[abbr];
  const pairs = [...path.matchAll(/[ML]\s*(-?[\d.]+)[,\s]+(-?[\d.]+)/g)].map(match => [Number(match[1]), Number(match[2])]);
  if (!pairs.length) return [0, 0];
  const xs = pairs.map(pair => pair[0]), ys = pairs.map(pair => pair[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}
const MAP_ENTRIES = Object.entries(STATE_PATHS).map(([abbr, path]) => ({ abbr, path, label: center(abbr, path) }));

export function StateProfileMap({ catalog, selected, layer, matches, pick }: {
  catalog: Catalog; selected: string; layer: Layer; matches: StateData[]; pick: (abbr: string) => void;
}) {
  const [hovered, setHovered] = useState("");
  const matchCodes = useMemo(() => new Set(matches.map(state => state.abbr)), [matches]);
  const max = useMemo(() => layer === "b" || layer === "g" ? Math.max(1, ...Object.values(catalog.trends.s).map(series => latestPositive(series[layer], catalog.trends.years)?.value || 0)) : 1, [catalog, layer]);
  const sortedEntries = useMemo(() => [...MAP_ENTRIES].sort((a, b) => Number(a.abbr === selected) - Number(b.abbr === selected)), [selected]);
  const fill = (abbr: string) => {
    const state = STATE_MAP[abbr];
    const profile = catalog.profiles[state?.name];
    if (selected === abbr) return "#F5C842";
    if (layer === "sanctioned") return state?.girlsSanctioned === "sanctioned" ? "#C41E3A" : state?.girlsSanctioned === "emerging" ? "#4a6fa5" : "#26354c";
    if (layer === "champ") return state?.girlsStateChamp ? "#C41E3A" : "#26354c";
    if (!profile) return "#26354c";
    if (layer === "gaps") return coverage(profile) === 2 ? "#456DB5" : coverage(profile) === 1 ? "#9F7218" : "#9B354B";
    if (layer === "b" || layer === "g") {
      const latest = latestPositive(catalog.trends.s[state.name]?.[layer] || [], catalog.trends.years);
      if (!latest) return "#26354c";
      const factor = Math.sqrt(latest.value / max);
      return `rgb(${Math.round(28 + factor * 95)}, ${Math.round(48 + factor * 117)}, ${Math.round(89 + factor * 166)})`;
    }
    return "#456DB5";
  };
  const hoveredState = STATE_MAP[hovered];
  const hoveredProfile = hoveredState ? catalog.profiles[hoveredState.name] : undefined;
  const hoveredReps = representatives(hoveredProfile);
  const legend = layer === "gaps" ? [["#456DB5", "Boys & girls reps"], ["#9F7218", "One category covered"], ["#9B354B", "No reps"], ["#26354c", "No imported profile"]] : layer === "sanctioned" ? [["#C41E3A", "Sanctioned"], ["#4a6fa5", "Emerging"], ["#26354c", "Unsanctioned"]] : layer === "champ" ? [["#C41E3A", "Girls state championship"], ["#26354c", "No state championship"]] : layer === "b" || layer === "g" ? [["#1C3059", "Fewer participants"], ["#7BA5FF", "More participants"], ["#26354c", "No reported data / profile"]] : [["#456DB5", "Imported profile available"], ["#26354c", "No imported profile"]];
  return <section className="border border-white/15 bg-[#101E35] p-3 sm:p-5" aria-labelledby="sp-map-heading">
    <h2 id="sp-map-heading" className="font-condensed text-sm uppercase tracking-wider text-white/80">Select a state · keyboard or map</h2>
    <p className="mt-2 text-xs leading-relaxed text-white/65">{layer === "sanctioned" || layer === "champ" ? "Historical girls status · May 2025. Not a 2026 status layer." : layer === "b" || layer === "g" ? "Latest positive reported participation, 2016–2026. Each state’s actual year appears in its profile. Missing years are not zero." : "Public NWCA contact snapshot · December 28, 2026."} Search and coverage filters dim nonmatching states.</p>
    <svg viewBox="0 0 960 600" className="mt-2 h-auto w-full" role="group" aria-label="United States state profile selector. An equivalent state menu is above the map.">
      <title>NWCA state profiles map</title>
      {sortedEntries.map(({ abbr, path, label }) => {
        const state = STATE_MAP[abbr];
        if (!state) return null;
        const isSelected = abbr === selected, isHovered = abbr === hovered;
        const profile = catalog.profiles[state.name], reps = representatives(profile);
        const title = `${state.name}. ${profile ? `Boys reps: ${reps.b.map(p => p.name).join(", ") || "not yet assigned"}. Girls reps: ${reps.g.map(p => p.name).join(", ") || "not yet assigned"}.` : "No imported profile; historical data is available."}`;
        return <g key={abbr} opacity={matchCodes.has(abbr) || isSelected ? 1 : 0.23}>
          <path d={path} fill={fill(abbr)} stroke={isSelected || isHovered ? "#F5C842" : "#0A1628"} strokeWidth={isSelected || isHovered ? 2.5 : 1} tabIndex={0} role="button" aria-label={title} aria-pressed={isSelected}
            className="sp-map-state cursor-pointer transition-colors hover:stroke-[#F5C842] focus:stroke-[#F5C842] focus:outline-none"
            onClick={() => pick(isSelected ? "" : abbr)} onMouseEnter={() => setHovered(abbr)} onMouseLeave={() => setHovered("")} onFocus={() => setHovered(abbr)} onBlur={() => setHovered("")}
            onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(isSelected ? "" : abbr); } }}>
            <title>{title}</title>
          </path><text x={label[0]} y={label[1] + 3} textAnchor="middle" fontSize={SMALL_LABELS[abbr] ? 7 : 10} fill={isSelected ? "#0A1628" : "#ffffff"} fontWeight="700" className="pointer-events-none select-none">{abbr}</text>
        </g>;
      })}
    </svg>
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/80" aria-label="Map legend">{[...legend, ["#F5C842", "Selected state"]].map(([color, label]) => <li className="flex items-center gap-2" key={label}><span className="h-3 w-3 border border-white/20" style={{ backgroundColor: color }} aria-hidden="true" />{label}</li>)}</ul>
    <div className="mt-4 min-h-20 border-t border-white/15 pt-3 text-sm text-white/75" aria-live="polite">{hoveredState ? <><p className="font-semibold text-white">{hoveredState.name}</p>{hoveredProfile ? <p className="mt-1">Boys reps: {hoveredReps.b.map(p => p.name).join(", ") || "Not yet assigned"}<br />Girls reps: {hoveredReps.g.map(p => p.name).join(", ") || "Not yet assigned"}</p> : <p className="mt-1">No imported public profile. Select to view the historical snapshot.</p>}</> : <p>Hover over or focus a state to preview representative coverage. Use the state menu for small states and DC.</p>}</div>
  </section>;
}
