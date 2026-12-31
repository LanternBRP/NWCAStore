import { useEffect, useState } from "react";
import { Check, Copy, Download, ImageOff } from "lucide-react";
import { migrationAsset, toolButtonClass, toolInputClass } from "@/components/NwcaToolLayout";
import { logoDivisionLabels, logoDownloadName, logoPreviewKey, type LogoBackground, type LogoSchool, type LogoView } from "./catalog";

export default function LogoCard({ school, background, view }: {
  school: LogoSchool; background: LogoBackground; view: LogoView;
}) {
  const src = migrationAsset(logoPreviewKey(school, background));
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  useEffect(() => { setFailed(false); setCopied(false); setManualLink(""); setDownloadError(""); }, [src]);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const available = Boolean(src) && !failed;

  async function copyLink() {
    const absolute = new URL(src, window.location.origin).href;
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(absolute);
      setCopied(true);
      setManualLink("");
    } catch {
      setManualLink(absolute);
    }
  }

  async function downloadImage() {
    setDownloading(true);
    setDownloadError("");
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error("Image download failed");
      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) throw new Error("Image unavailable");
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = logoDownloadName(school, background);
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError("The PNG could not be downloaded. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  const labels = logoDivisionLabels(school, view);
  return <article className="flex min-w-0 flex-col border border-white/15 bg-[#17214B]/40">
    <div className={`flex aspect-[4/3] items-center justify-center p-6 ${background === "dark" ? "bg-[#0A1628] text-white/60" : "bg-white text-slate-600"}`}>
      {available
        ? <img src={src} alt={`${school.school} logo`} loading="lazy" decoding="async" className="h-full w-full object-contain" onError={() => setFailed(true)} />
        : <div className="flex flex-col items-center gap-2 text-center text-sm"><ImageOff aria-hidden="true" className="h-8 w-8" /><span>Image unavailable in this snapshot</span></div>}
    </div>
    <div className="flex-1 space-y-2 border-t border-white/15 p-4">
      <h2 className="font-condensed text-xl font-bold leading-tight">{school.school}</h2>
      {(school.category === "closed" || school.category === "dropped") && <span className="inline-block border border-[#F5C842]/50 px-2 py-0.5 text-xs uppercase tracking-wider text-[#F5C842]">{school.category}</span>}
      {labels.length > 0 && <p className="text-xs leading-relaxed text-white/75">{labels.join(" · ")}</p>}
      {school.state && <p className="text-xs text-white/65">{school.state}</p>}
      {school.note && <p className="text-sm leading-relaxed text-white/80">{school.note}</p>}
    </div>
    <div className="space-y-3 px-4 pb-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copyLink} disabled={!available} className={`${toolButtonClass} flex-1 px-2 tracking-normal`} aria-label={`Copy image link for ${school.school}`}>
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}{copied ? "Copied" : "Copy link"}
        </button>
        <button type="button" onClick={downloadImage} disabled={!available || downloading} className={`${toolButtonClass} flex-1 px-2 tracking-normal`} aria-label={`Download ${school.school} PNG`}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />{downloading ? "Saving…" : "Download"}
        </button>
      </div>
      {copied && <p role="status" className="text-xs text-[#F5C842]">Image link copied.</p>}
      {manualLink && <label className="block text-xs text-white/80">Clipboard unavailable. Select and copy this image link:
        <input aria-label={`Image link for ${school.school}`} readOnly value={manualLink} onFocus={event => event.currentTarget.select()} className={`${toolInputClass} mt-2 text-xs`} />
      </label>}
      {downloadError && <p role="alert" className="text-xs text-[#F5C842]">{downloadError}</p>}
    </div>
  </article>;
}
