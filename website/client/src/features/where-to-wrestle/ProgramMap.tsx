import { useEffect, useMemo, useRef, useState } from "react";
import { geoAlbersUsa, geoCircle, geoPath, type ExtendedFeature, type ExtendedFeatureCollection, type GeoGeometryObjects } from "d3-geo";
import { feature } from "topojson-client";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { migrationAsset, toolButtonClass } from "@/components/NwcaToolLayout";
import { DIVISIONS, FIPS, STATE_NAMES, matrixCount, parseTag, type Catalog, type Filters, type Near, type SchoolResult } from "./domain";

export type StatesTopology = Parameters<typeof feature>[0];
type StateFeature = ExtendedFeature<GeoGeometryObjects, { name?: string }>;
const W = 975, H = 610;
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const path = geoPath();
const projectedPath = geoPath(projection);
type Transform = { k: number; x: number; y: number };
const identity: Transform = { k: 1, x: 0, y: 0 };
function fitBounds(bounds: [[number, number], [number, number]], max = 8): Transform {
  const [[x0, y0], [x1, y1]] = bounds;
  if (![x0, y0, x1, y1].every(Number.isFinite)) return identity;
  const k = Math.max(1, Math.min(max, .82 / Math.max((x1 - x0) / W, (y1 - y0) / H)));
  return { k, x: W / 2 - (x0 + x1) / 2 * k, y: H / 2 - (y0 + y1) / 2 * k };
}
function point(result: SchoolResult) {
  // Albers can project a point just north of the border even though the source
  // topology has no Canadian shape. Keep it explicitly outside the US map.
  if (!Object.values(FIPS).includes(result.school.state)) return null;
  return projection([result.school.lon, result.school.lat]);
}

export default function ProgramMap({ topology, catalog, filters, results, onState, onSchool, onNear, picking }: {
  topology: StatesTopology; catalog: Catalog; filters: Filters; results: SchoolResult[];
  onState: (code: string) => void; onSchool: (slug: string) => void; onNear: (near: Near) => void; picking: boolean;
}) {
  const [transform, setTransform] = useState<Transform>(identity);
  const [layer, setLayer] = useState("both");
  const drag = useRef<{ pointer: number; x: number; y: number; start: Transform } | null>(null);
  const moved = useRef(false);
  const states = useMemo(() => (feature(topology, topology.objects.states) as unknown as ExtendedFeatureCollection<StateFeature>).features, [topology]);
  const counts = states.map(state => matrixCount(catalog, FIPS[String(state.id).padStart(2, "0")], filters));
  const max = Math.max(1, ...counts);
  const pins = useMemo(() => results.map(result => ({ result, xy: point(result) })).filter(p => p.xy !== null), [results]);
  const offMap = results.filter(result => !point(result));
  const ring = useMemo(() => filters.near ? geoCircle().center([filters.near.lon, filters.near.lat]).radius(filters.radiusMiles / 3958.8 * 180 / Math.PI).precision(2)() : null, [filters.near, filters.radiusMiles]);
  const origin = filters.near ? projection([filters.near.lon, filters.near.lat]) : null;

  useEffect(() => {
    if (!filters.state) { setTransform(identity); return; }
    const selected = states.find(state => FIPS[String(state.id).padStart(2, "0")] === filters.state);
    if (selected) setTransform(fitBounds(path.bounds(selected)));
  }, [filters.state, states]);
  useEffect(() => {
    if (!filters.school) return;
    const school = catalog.schools.find(s => s.slug === filters.school);
    const xy = school ? projection([school.lon, school.lat]) : null;
    if (xy) setTransform({ k: 4, x: W / 2 - xy[0] * 4, y: H / 2 - xy[1] * 4 });
  }, [filters.school, catalog.schools]);
  useEffect(() => {
    if (ring) setTransform(fitBounds(projectedPath.bounds(ring)));
  }, [ring]);

  function zoom(factor: number) {
    setTransform(t => {
      const k = Math.max(1, Math.min(14, t.k * factor));
      return { k, x: W / 2 - (W / 2 - t.x) / t.k * k, y: H / 2 - (H / 2 - t.y) / t.k * k };
    });
  }
  function chooseState(state: StateFeature) {
    const code = FIPS[String(state.id).padStart(2, "0")];
    if (code && !picking) onState(code);
  }
  const zoomLogos = transform.k >= 3.2 && layer !== "states" ? pins.filter(({ xy }) => {
    const x = xy![0] * transform.k + transform.x, y = xy![1] * transform.k + transform.y;
    return x >= -20 && x <= W + 20 && y >= -20 && y <= H + 20;
  }).slice(0, 150) : [];

  return <section aria-label="Program map" className="border border-white/20 bg-[#101c36]">
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/15 p-3 print:hidden">
      <label className="text-xs text-white/80">Map layers<select aria-label="Map layers" value={layer} onChange={e => setLayer(e.target.value)} className="ml-2 border border-white/30 bg-[#17214B] p-2 text-white"><option value="both">States + schools</option><option value="states">States only</option><option value="schools">Schools only</option></select></label>
      <div className="flex gap-1"><button className={toolButtonClass} aria-label="Zoom in" onClick={() => zoom(1.6)}><Plus size={16} /></button><button className={toolButtonClass} aria-label="Zoom out" onClick={() => zoom(1 / 1.6)}><Minus size={16} /></button><button className={toolButtonClass} onClick={() => setTransform(identity)}><RotateCcw size={14} />Reset map</button></div>
    </div>
    <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="US wrestling map. Select states, or use the state and school lists below. Drag to pan; plus and minus to zoom. Arrow keys pan. Zero resets." tabIndex={0}
      className={`w-full touch-none focus-visible:outline-2 focus-visible:outline-[#F5C842] ${picking ? "cursor-crosshair" : "cursor-grab"}`}
      onKeyDown={e => {
        if (e.target !== e.currentTarget) return;
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "0"].includes(e.key)) e.preventDefault();
        if (e.key === "+" || e.key === "=") zoom(1.6);
        if (e.key === "-") zoom(1 / 1.6);
        if (e.key === "0") setTransform(identity);
        if (e.key.startsWith("Arrow")) setTransform(t => ({ ...t, x: t.x + (e.key === "ArrowLeft" ? 40 : e.key === "ArrowRight" ? -40 : 0), y: t.y + (e.key === "ArrowUp" ? 40 : e.key === "ArrowDown" ? -40 : 0) }));
      }}
      onPointerDown={e => { moved.current = false; if (picking || e.button !== 0) return; drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, start: transform }; }}
      onPointerMove={e => {
        const d = drag.current;
        if (!d || d.pointer !== e.pointerId) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 5) return;
        moved.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        setTransform({ ...d.start, x: d.start.x + (e.clientX - d.x) / rect.width * W, y: d.start.y + (e.clientY - d.y) / rect.height * H });
      }}
      onPointerUp={e => { drag.current = null; if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }}
      onPointerCancel={() => { drag.current = null; }}
      onClickCapture={e => { if (moved.current) { e.stopPropagation(); moved.current = false; } }}
      onClick={e => {
        if (!picking) return;
        const matrix = e.currentTarget.getScreenCTM();
        if (!matrix) return;
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
        const ll = projection.invert?.([(p.x - transform.x) / transform.k, (p.y - transform.y) / transform.k]);
        if (ll && ll.every(Number.isFinite)) onNear({ lat: ll[1], lon: ll[0], label: "Dropped map pin" });
      }}>
      <title>College wrestling schools and state program totals</title>
      <g transform={`translate(${transform.x},${transform.y}) scale(${transform.k})`}>
        {states.map((state, i) => {
          const code = FIPS[String(state.id).padStart(2, "0")];
          const intensity = Math.sqrt(counts[i] / max);
          const fill = layer === "schools" ? "#17214B" : counts[i] ? `rgb(${25 + Math.round(30 * intensity)},${45 + Math.round(50 * intensity)},${90 + Math.round(95 * intensity)})` : "#111c34";
          return <path key={String(state.id)} d={path(state) || ""} fill={fill} stroke={filters.state === code ? "#F5C842" : "#72829e"} strokeWidth={filters.state === code ? 2.5 : .7} vectorEffect="non-scaling-stroke" role="button" tabIndex={picking ? -1 : 0} aria-pressed={filters.state === code} aria-label={`${state.properties?.name || code}: ${counts[i]} state matrix programs. Select state.`} className="focus:fill-[#42598a] hover:stroke-[#F5C842] focus:outline-none"
            onClick={e => { if (!picking) { e.stopPropagation(); chooseState(state); } }} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); chooseState(state); } }}><title>{state.properties?.name || code}: {counts[i]} matrix programs (division/gender filters only)</title></path>;
        })}
        {ring && <path d={projectedPath(ring) || ""} fill="#C41E3A" fillOpacity={.12} stroke="#fb7185" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
        {layer !== "states" && pins.map(({ result, xy }) => {
          const division = parseTag(result.tags[0]).division;
          const color = DIVISIONS.find(d => d.id === division)?.color;
          return <circle key={result.school.slug} cx={xy![0]} cy={xy![1]} r={(filters.school === result.school.slug ? 7 : 4) / Math.sqrt(transform.k)} fill={color} stroke={filters.school === result.school.slug ? "white" : "#0A1628"} strokeWidth={1} vectorEffect="non-scaling-stroke" className="cursor-pointer hover:stroke-white" aria-label={result.school.name}
            onClick={e => { if (!picking) { e.stopPropagation(); onSchool(result.school.slug); } }}><title>{result.school.name} — {result.school.city}, {result.school.state}</title></circle>;
        })}
        {zoomLogos.map(({ result, xy }) => {
          const url = migrationAsset(result.school.logo), width = 26 / transform.k;
          return url ? <g key={result.school.slug} pointerEvents="none"><rect x={xy![0] - width / 2} y={xy![1] - width - 3 / transform.k} width={width} height={width} fill="white" rx={2 / transform.k} /><image href={url} x={xy![0] - width * .42} y={xy![1] - width * .92 - 3 / transform.k} width={width * .84} height={width * .84} preserveAspectRatio="xMidYMid meet" /></g> : null;
        })}
        {origin && <g pointerEvents="none"><circle cx={origin[0]} cy={origin[1]} r={8 / Math.sqrt(transform.k)} fill="white" /><circle cx={origin[0]} cy={origin[1]} r={4 / Math.sqrt(transform.k)} fill="#C41E3A" /></g>}
      </g>
    </svg>
    <p className="border-t border-white/10 px-4 py-3 text-xs leading-relaxed text-white/70">{picking ? "Click a location on the map to set the radius center. " : "Drag to pan; use zoom controls to see school logos. "}State shading uses the separate NWCA state matrix and division/gender filters only, not search or radius. Pins and the school list use all filters. Distances are estimated straight-line miles, not road travel.</p>
    {offMap.length > 0 && <div className="border-t border-white/10 p-3 text-xs"><p className="mb-2 text-white/70">Outside this map (still included in results):</p>{offMap.map(({ school }) => <button key={school.slug} className="mr-3 underline hover:text-[#F5C842]" onClick={() => onSchool(school.slug)}>{school.name} ({STATE_NAMES[school.state] || school.state})</button>)}</div>}
  </section>;
}
