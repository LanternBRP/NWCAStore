// Public school logo lookup against the migrated, same-origin catalog.
// Ranking releases use short names ("Grand View (Iowa)", "NC State"), so names are
// normalized, matched exactly, and ties between same-named schools are broken by division.

export type LogoSchool = { slug:string; school:string; state?:string; divisions:string[]; logo:string; logo_on_light?:string; logo_on_dark?:string };



// Ranking name (lowercase, punctuation and "(state)" removed) -> logo slug, for names the automatic match cannot resolve.
const ALIASES:Record<string,string> = {
  "ramapo":"ramapo-college-of-new-jersey","cal state northridge":"california-state-university-northridge","csun":"california-state-university-northridge","cal baptist":"california-baptist-university","cbu":"california-baptist-university","lourdes ohio":"lourdes-university","njcu":"new-jersey-city-university",
  // Logo audit 2026-12-09: names used in NCWA rankings.
  "rpi":"rensselaer-polytechnic-institute","life ncwa":"life-university","williamson":"williamson-college-of-the-trades",
  // Added with the Nov 2026 logo library update (D2 departed programs, NCWA clubs).
  "american int":"american-international-college","cheyney state":"cheyney-university","long island post":"liu-post",
  "lowell":"umass-lowell","mass lowell":"umass-lowell","massachusetts lowell":"umass-lowell","northeast missouri":"truman-state-university",
  "ana g mendez":"ana-g-mendez-university","apprentice":"apprentice-school","lsu":"louisiana-state-university","m i t":"mit","mit":"mit",
  "puerto rico rio piedras":"upr-rio-piedras","rensselaer polytechnic":"rensselaer-polytechnic-institute","san jose state":"san-jose-state-university",
  "texas":"university-of-texas","texas arlington":"ut-arlington","treasure valley cc":"treasure-valley-community-college",
  "williamson trade":"williamson-college-of-the-trades","santa rosa jc":"santa-rosa-junior-college","us naval academy":"united-states-naval-academy",
  "southeastern iowa":"southeastern-community-college-iowa","la torre morningside":"morningside-university",
  "embry riddle":"embry-riddle-aeronautical-university",
  "nc state":"north-carolina-state-university",
  "penn":"university-of-pennsylvania",
  "penn college":"pennsylvania-college-of-technology",
  "tcnj":"the-college-of-new-jersey",
  "nyu":"new-york-university",
  "jwu":"johnson-wales-university",
  "uscga":"united-states-coast-guard-academy",
  "coast guard":"united-states-coast-guard-academy",
  "penn tech":"pennsylvania-college-of-technology",
  "vtsu castleton":"vermont-state-university-castleton",
  "castleton":"vermont-state-university-castleton",
  "st johns":"saint-john-s-university",
  "saint johns":"saint-john-s-university",
  "st john fisher":"st-john-fisher-university",
  "psu behrend":"penn-state-behrend",
  "stevens":"stevens-institute-of-technology",
  "rit":"rochester-institute-of-technology",
  "msoe":"milwaukee-school-of-engineering",
  "new college":"new-college-of-florida",
  "pitt johnstown":"university-of-pittsburgh-at-johnstown",
  "umary":"university-of-mary",
  "bridgewater":"bridgewater-state-university",
  "navy":"united-states-naval-academy",
  "little rock":"university-of-arkansas-at-little-rock",
  "cal poly":"california-polytechnic-state-university",
  "siu edwardsville":"southern-illinois-university-edwardsville",
  "army":"united-states-military-academy-west-point",
  "army west point":"united-states-military-academy-west-point",
  "air force":"united-states-air-force-academy",
  "vmi":"virginia-military-institute",
  "colorado mines":"colorado-school-of-mines",
  "nm highlands":"new-mexico-highlands-university",
  "new mexico highlands":"new-mexico-highlands-university",
  "southwest mn":"southwest-minnesota-state-university",
  "minn moorhead":"minnesota-state-university-moorhead",
  "msu moorhead":"minnesota-state-university-moorhead",
  "msac":"mt-san-antonio-college",
  "mt sac":"mt-san-antonio-college",
  "santa rosa":"santa-rosa-junior-college",
  "sac city":"sacramento-city-college",
  "sacramento city":"sacramento-city-college",
  "modesto":"modesto-junior-college",
  "elac":"east-los-angeles-college",
  "cor":"college-of-the-redwoods",
  "delta":"san-joaquin-delta-college",
  "wpi":"worcester-polytechnic-institute",
  "usmma":"united-states-merchant-marine-academy",
  "unc pembroke":"university-of-north-carolina-at-pembroke",
  "colorado pueblo":"colorado-state-university-pueblo",
  "csu pueblo":"colorado-state-university-pueblo",
};

// Logos kept on this site for schools not in the logo library (e.g. dropped programs). Name (lowercase, like ALIASES) -> path.
const LOCAL_LOGOS:Record<string,string> = {
  // Fallbacks for schools missing from the logo library. Empty since 2026-12-09 (Cal Baptist, Lourdes, NJCU moved to the library).
};

// Abbreviations that only make sense inside one organization or division (e.g. "SCC" in 3C2A, "NC" in D3).
// Keys are lowercase with punctuation removed, like ALIASES; looked up by division, then by organization.
const SCOPED_ALIASES:Record<string,Record<string,string>> = {
  "3C2A": {
    "scc":"sacramento-city-college","sr":"santa-rosa-junior-college","sa":"santa-ana-college","fcc":"fresno-city-college","fresno":"fresno-city-college",
    "cer":"cerritos-college","bak":"bakersfield-college","bakerfield":"bakersfield-college","mod":"modesto-junior-college","pal":"palomar-college",
    "msa":"mt-san-antonio-college","rh":"rio-hondo-college","vv":"victor-valley-college","cue":"cuesta-college","east la":"east-los-angeles-college",
    "ela":"east-los-angeles-college","mp":"moorpark-college","sha":"shasta-college","las":"lassen-college","lassen community college":"lassen-college",
    "sie":"sierra-college","cha":"chabot-college","sky":"skyline-college","wh":"lemoore-college","west hills":"lemoore-college",
    "del":"san-joaquin-delta-college","sj delta":"san-joaquin-delta-college","redwood":"college-of-the-redwoods","imperial":"imperial-valley-college",
  },
  "NJCAA": {
    "colorado nw":"colorado-northwestern-community-college","northwest wyoming":"northwest-college","nw wyoming":"northwest-college",
    "ne oklahoma":"northeastern-oklahoma-a-m","northeast oklahoma":"northeastern-oklahoma-a-m","neo":"northeastern-oklahoma-a-m",
    "niagara":"suny-niagara-community-college","northern oklahoma tonkawa":"northern-oklahoma-college","niacc":"north-iowa-area-community-college",
    "sw michigan":"southwestern-michigan-college","southwest michigan":"southwestern-michigan-college",
    "northwest kansas tech":"fort-hays-tech-northwest","nw kansas tech":"fort-hays-tech-northwest","fort hays tech nw":"fort-hays-tech-northwest",
    "fort hays nwkt":"fort-hays-tech-northwest","fort hayes tech":"fort-hays-tech-northwest",
    "onandaga":"onondaga-community-college","onandega":"onondaga-community-college","itasca":"minnesota-north-college-itasca",
    "mn north itasca":"minnesota-north-college-itasca","southeast nebraska":"southeast-community-college","southeastern ne":"southeast-community-college",
    "swocc":"southwestern-oregon-community-college","ekkswirth":"ellsworth-community-college","northeast jc":"northeastern-junior-college",
    "iowa ceentral":"iowa-central-community-college","ridegwater":"ridgewater-college",
  },
  "NCAA D2 Men": {
    "adams state colo":"adams-state-university",
    "csu mines":"colorado-school-of-mines",
    "central missouri state":"university-of-central-missouri","central missouir":"university-of-central-missouri",
    "colorado st pueblo":"colorado-state-university-pueblo","southern colorado":"colorado-state-university-pueblo",
    "east stroudsberg":"east-stroudsburg-university","east stroudsburg state":"east-stroudsburg-university",
    "findla":"university-of-findlay",
    "fort hay state":"fort-hays-state","fort hayes state":"fort-hays-state",
    "msu moohead":"minnesota-state-university-moorhead","minn st moorhead":"minnesota-state-university-moorhead","minn state moorhead":"minnesota-state-university-moorhead","minnesota state moorhed":"minnesota-state-university-moorhead","moorhead state":"minnesota-state-university-moorhead",
    "mankato state":"minnesota-state-university","minn st mankato":"minnesota-state-university","minn state mankato":"minnesota-state-university","minnesota state mankato":"minnesota-state-university","minn state":"minnesota-state-university",
    "n m highalnds":"new-mexico-highlands-university",
    "north carolina pembrok":"university-of-north-carolina-at-pembroke","pembroke state":"university-of-north-carolina-at-pembroke",
    "parkside":"university-of-wisconsin-parkside","wisconsin parkide":"university-of-wisconsin-parkside",
    "pittsburgh johnson":"university-of-pittsburgh-at-johnstown","pittsburgh johnston":"university-of-pittsburgh-at-johnstown",
    "sw minnesota state":"southwest-minnesota-state-university","southwest minn state":"southwest-minnesota-state-university","southwest minn st":"southwest-minnesota-state-university","southwest state":"southwest-minnesota-state-university",
    "san francisco st":"san-francisco-state-university","san franciso state":"san-francisco-state-university","san fransisco state":"san-francisco-state-university",
    "simon frasier":"simon-fraser-university",
    "mesa state":"colorado-mesa-university",
    "st cloud state":"st-cloud-state-university","stcloud state":"st-cloud-state-university","st cloud stat":"st-cloud-state-university",
    "u mary":"university-of-mary",
    "uindy":"university-of-indianapolis",
    "west libert state":"west-liberty-university","west liberty state":"west-liberty-university",
    "western st colorado":"western-colorado-university","western state colo":"western-colorado-university","western state colorado":"western-colorado-university","western state":"western-colorado-university",
    "wheeling jesuit":"wheeling-university","wheeling jesuit w va":"wheeling-university","wheeling w va jesuit":"wheeling-university",
  },
  "NCAA NC Women": {
    "adam state":"adams-state-university",
    "colorad mesa":"colorado-mesa-university",
    "fort haysstate university":"fort-hays-state",
    "otterbien":"otterbein-university",
    "texas womans university":"texas-woman-s-university",
    "wisconsin steven s point":"university-of-wisconsin-stevens-point",
    "wlliam jewell":"william-jewell-college",
  },
  "NAIA Women": {
    "northwestern ia":"northwestern-college-iowa",
  },
  "NCAA D3 Men": {
    "uw ww":"university-of-wisconsin-whitewater","ww":"university-of-wisconsin-whitewater","uwww":"university-of-wisconsin-whitewater","uw w":"university-of-wisconsin-whitewater",
    "uw l":"university-of-wisconsin-la-crosse","uw lax":"university-of-wisconsin-la-crosse","uwl lax":"university-of-wisconsin-la-crosse",
    "uw p":"university-of-wisconsin-platteville","uw plat":"university-of-wisconsin-platteville","uw platt":"university-of-wisconsin-platteville",
    "uw e":"university-of-wisconsin-eau-claire","uwe":"university-of-wisconsin-eau-claire","uw eau":"university-of-wisconsin-eau-claire","uw ec":"university-of-wisconsin-eau-claire","uw eau cl":"university-of-wisconsin-eau-claire","uw eauclaire":"university-of-wisconsin-eau-claire","eau claire":"university-of-wisconsin-eau-claire",
    "uw sp":"university-of-wisconsin-stevens-point",
    "uw osh":"university-of-wisconsin-oshkosh","uw o":"university-of-wisconsin-oshkosh","oshkosh":"university-of-wisconsin-oshkosh",
    "brockport":"suny-brockport","brock":"suny-brockport",
    "muhl":"muhlenberg-college",
    "wart":"wartburg-college","watrburg":"wartburg-college",
    "w and j":"washington-and-jefferson","wash and jeff":"washington-and-jefferson",
    "milikin":"millikin-university","mlkn":"millikin-university",
    "scran":"university-of-scranton",
    "mt st joseph":"mount-st-joseph-university","mount st joseph":"mount-st-joseph-university","m st j":"mount-st-joseph-university","mt s j":"mount-st-joseph-university","mstj":"mount-st-joseph-university",
    "alfred st":"alfred-state-college",
    "lyco":"lycoming-college","lyomcing":"lycoming-college",
    "dv":"delaware-valley-university","dvc":"delaware-valley-university","deleware valley":"delaware-valley-university",
    "aug":"augsburg-university","augs":"augsburg-university",
    "uscg":"united-states-coast-guard-academy","usgca":"united-states-coast-guard-academy","coast guard academy":"united-states-coast-guard-academy","u s coast guard academy":"united-states-coast-guard-academy","united state coast guard":"united-states-coast-guard-academy","united state coast guard academy":"united-states-coast-guard-academy",
    "urs":"ursinus-college",
    "roa":"roanoke-college","roanaoke":"roanoke-college",
    "merchant marine":"united-states-merchant-marine-academy",
    "bv":"buena-vista-university","bvu":"buena-vista-university",
    "cw":"concordia-university-wisconsin","con wis":"concordia-university-wisconsin","conc wis":"concordia-university-wisconsin","conc wisc":"concordia-university-wisconsin","concordia wi":"concordia-university-wisconsin","concordia w":"concordia-university-wisconsin","concordia wisc":"concordia-university-wisconsin","concorida wis":"concordia-university-wisconsin",
    "ycp":"york-college-pa",
    "concordia mn":"concordia-college-moorhead","concorida moor":"concordia-college-moorhead","concordia moorehead":"concordia-college-moorhead","con moor":"concordia-college-moorhead",
    "cort":"suny-cortland",
    "chi":"university-of-chicago",
    "ablion":"albion-college",
    "wesyleyan":"wesleyan-university-ct","weslayn":"wesleyan-university-ct","wes":"wesleyan-university-ct",
    "cast":"vermont-state-university-castleton","castelton":"vermont-state-university-castleton","vtsu cast":"vermont-state-university-castleton","vtsu vtsu castleton":"vermont-state-university-castleton",
    "mcd":"mcdaniel-college","mcdnaiel":"mcdaniel-college",
    "whe":"wheaton-college","wheat":"wheaton-college",
    "ohio w":"ohio-wesleyan-university","ohio weslayan":"ohio-wesleyan-university","ohio weslyan":"ohio-wesleyan-university",
    "nebraska wes":"nebraska-wesleyan-university","ne wes":"nebraska-wesleyan-university","nebr wesleyan":"nebraska-wesleyan-university","nebraska weslyan":"nebraska-wesleyan-university",
    "n central":"north-central-college","north cent":"north-central-college",
    "get":"gettysburg-college","getty":"gettysburg-college","gettysb":"gettysburg-college","gettsyburg":"gettysburg-college",
    "fer":"ferrum-college",
    "elmurst":"elmhurst-university","elm":"elmhurst-university",
    "dbq":"university-of-dubuque","ud":"university-of-dubuque",
    "heid":"heidelberg-university","heideberg":"heidelberg-university","heidelebrg":"heidelberg-university","heidlberg":"heidelberg-university",
    "spri":"springfield-college","spr":"springfield-college",
    "il wesleyan":"illinois-wesleyan-university",
    "st john fish":"st-john-fisher-university","sjf":"st-john-fisher-university","sjfu":"st-john-fisher-university",
    "kcp":"king-s-college-pa",
    "lora":"loras-college","loas college":"loras-college",
    "luth":"luther-college",
    "simp":"simpson-college",
    "mount u":"university-of-mount-union","mt u":"university-of-mount-union",
    "uo":"university-of-olivet",
    "otterbien":"otterbein-university",
    "nor":"norwich-university",
    "ps behrend":"penn-state-behrend",
    "pitt bradford":"university-of-pittsburgh-at-bradford",
    "roger willaims":"roger-williams-university",
    "wnec":"western-new-england-university",
    "shen":"shenandoah-university",
    "svu":"southern-virginia-university",
    "svc":"saint-vincent-college",
    "steven s":"stevens-institute-of-technology",
    "willimington":"wilmington-college",
    "wabasah":"wabash-college",
    "john hopkins":"johns-hopkins-university",
    "tri":"trinity-college",
    "hunt":"hunter-college",
    "cathage":"carthage-college",
    "suny osw":"suny-oswego",
    "oneota":"suny-oneonta",
    "central colllege":"central-college","ctrl":"central-college",
    "uwl":"university-of-wisconsin-la-crosse","uwec":"university-of-wisconsin-eau-claire","uwsp":"university-of-wisconsin-stevens-point",
    "uww":"university-of-wisconsin-whitewater","uwp":"university-of-wisconsin-platteville","uwo":"university-of-wisconsin-oshkosh",
    "onu":"ohio-northern-university","cga":"united-states-coast-guard-academy","jcu":"john-carroll-university","rwu":"roger-williams-university",
    "wne":"western-new-england-university","wneu":"western-new-england-university","bw":"baldwin-wallace-university","bwu":"baldwin-wallace-university",
    "etown":"elizabethtown-college","vtsu":"vermont-state-university-castleton","vtsu cas":"vermont-state-university-castleton",
    "ncc":"north-central-college","nc":"north-central-college","sju":"saint-john-s-university","conc moor":"concordia-college-moorhead",
    "concordia moor":"concordia-college-moorhead","wash and lee":"washington-and-lee-university","wlu":"washington-and-lee-university",
    "ric":"rhode-island-college","umu":"university-of-mount-union","cwru":"case-western-reserve","case":"case-western-reserve",
    "usm":"university-of-southern-maine","oswego":"suny-oswego","cortland":"suny-cortland","nec":"new-england-college",
    "avu":"averett-university","alv":"alvernia-university","mules":"muhlenberg-college","rc":"roanoke-college",
    "dvu":"delaware-valley-university","oneonta":"suny-oneonta","suny oneo":"suny-oneonta","w and l":"washington-and-lee-university",
    "owu":"ohio-wesleyan-university","hu":"heidelberg-university","kings":"king-s-college-pa","king s":"king-s-college-pa",
    "suny cort":"suny-cortland","suny brock":"suny-brockport","concordia wis":"concordia-university-wisconsin","bsu":"bridgewater-state-university",
    "st vincent college":"saint-vincent-college","st vincent":"saint-vincent-college","msj":"mount-st-joseph-university","il wes":"illinois-wesleyan-university",
    "jhu":"johns-hopkins-university","muh":"muhlenberg-college","ott":"otterbein-university","manch":"manchester-university","nwu":"nebraska-wesleyan-university",
  },
};

// Ranking division -> logo library division labels, in preference order.
const DIVISION_HINTS:Record<string,string[]> = {
  "NCAA D1 Men":["Division I Men"],
  "NCAA D1 Mid-Major Men":["Division I Men"],
  "NCAA D2 Men":["Division II Men"],
  "NCAA D3 Men":["Division III Men"],
  "NCAA NC Women":["Division I Women","Division II Women","Division III Women"],
  "NCAA D3 Women":["Division III Women"],
  "NAIA Men":["NAIA Men"],"NAIA Women":["NAIA Women"],
  "NJCAA Men":["NJCAA Men"],"NJCAA Women":["NJCAA Women"],
  "3C2A Men":["3C2A Men"],"3C2A Women":["3C2A Women"],
  // NCWA clubs share names with their schools' varsity programs, so search the whole library.
  "NCWA Men":["Division I Men","Division II Men","Division III Men","NAIA Men","NJCAA Men","Division I Women","Division II Women","Division III Women","NAIA Women","NJCAA Women"],
  "NCWA Women":["Division I Women","Division II Women","Division III Women","NAIA Women","NJCAA Women","Division I Men","Division II Men","Division III Men","NAIA Men","NJCAA Men"],
};

const STOP = new Set(["university","college","of","the","at"]);
export function normalizeSchool(name:string) {
  return name.toLowerCase()
    .replace(/&/g," and ").replace(/\bst\.\s/g,"saint ")
    .replace(/\([^)]*\)/g," ")              // "(Iowa)", "(16)", "(tie)"
    .replace(/[^a-z0-9 ]/g," ")
    .split(/\s+/).filter(w=>w&&!STOP.has(w)).join(" ");
}

export function buildLogoIndex(schools:LogoSchool[]) {
  const byName = new Map<string,LogoSchool[]>();
  const bySlug = new Map<string,LogoSchool>();
  for (const s of schools) {
    bySlug.set(s.slug,s);
    const key = normalizeSchool(s.school);
    byName.set(key,[...(byName.get(key)||[]),s]);
  }
  // Short names ("Indian Hills", "Iowa Central") -> the one school in this division whose name starts with them
  // ("Indian Hills Community College"). Two-year words are ignored on both sides. Ambiguous -> no logo.
  const TWO_YEAR = /\b(community|junior|technical|tech|cc|jc|state college)\b/g;
  const bare = (k:string) => k.replace(TWO_YEAR," ").replace(/\s+/g," ").trim();
  const prefixMatch = (key:string, division:string) => {
    const hints = DIVISION_HINTS[division]||[]; const k = bare(key); if (!k || !hints.length) return;
    const pool = schools.filter(s=>hints.some(h=>s.divisions.includes(h)));
    const exact = pool.filter(s=>bare(normalizeSchool(s.school))===k); if (exact.length===1) return exact[0];
    const starts = pool.filter(s=>{const n=bare(normalizeSchool(s.school));return n.startsWith(k+" ");});
    return starts.length===1 ? starts[0] : undefined;
  };
  return (name:string|undefined, division:string):LogoSchool|undefined => {
    if (!name) return;
    // Aliases match the full name first, so "Penn College" isn't shortened to "Penn" before lookup.
    const full = name.toLowerCase().replace(/&/g," and ").replace(/\([^)]*\)/g," ").replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(Boolean).join(" ");
    const scoped = SCOPED_ALIASES[division]?.[full] || SCOPED_ALIASES[division.split(" ")[0]]?.[full];
    if (scoped && bySlug.get(scoped)) return bySlug.get(scoped);
    if (LOCAL_LOGOS[full]) return {slug:full.replace(/ /g,"-"),school:name,divisions:[],logo:LOCAL_LOGOS[full]};
    if (ALIASES[full]) return bySlug.get(ALIASES[full]);
    let key = normalizeSchool(name);
    if (division.startsWith("NCWA")) key = key.replace(/ (wc|club)$/,"");
    if (ALIASES[key]) return bySlug.get(ALIASES[key]);
    const uw = key.match(/^uw (.+)$/);
    if (uw) { const hit = bySlug.get(`university-of-wisconsin-${uw[1].replace(/ /g,"-")}`); if (hit) return hit; }
    const found = byName.get(key);
    if (!found?.length) return prefixMatch(key, division);
    if (found.length===1) return found[0];
    // "(GA)" / "(Ga.)" in the ranking name names the state.
    const state = name.match(/\(([A-Za-z]{2})\.?\)/)?.[1].toUpperCase();
    if (state) { const m = found.filter(s=>s.state===state); if (m.length===1) return m[0]; }
    const hints = DIVISION_HINTS[division]||[];
    for (const hint of hints) { const m = found.filter(s=>s.divisions.includes(hint)); if (m.length===1) return m[0]; }
    return; // still ambiguous: show no logo rather than the wrong one
  };
}
