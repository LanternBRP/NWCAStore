import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { RefreshCw, ArrowRight } from "lucide-react";
import NavBar from "@/components/NavBar";
import Footer from "@/components/Footer";
import assetManifest from "@/lib/migration-assets.json";

const assets: Record<string, string> = assetManifest;
const cache = new Map<string, unknown>();

export function migrationAsset(value: string | null | undefined): string {
  if (!value) return "";
  const clean = value.split("?")[0];
  if (assets[clean]) return assets[clean];
  if (clean.startsWith("https://logos.nwcatech.org/")) {
    return assets[`logos/${clean.slice("https://logos.nwcatech.org/".length)}`] || "";
  }
  if (clean.startsWith("/manus-storage/")) return value;
  return "";
}

export function useMigrationData<T>(file: string) {
  const [data, setData] = useState<T | null>(() => (cache.get(file) as T) || null);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    setError("");
    if (cache.has(file)) {
      setData(cache.get(file) as T);
      return;
    }
    setData(null);
    const controller = new AbortController();
    fetch(`/nwca-data/${file}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("The data could not be loaded. Please try again.");
        return response.json() as Promise<T>;
      })
      .then(value => {
        cache.set(file, value);
        if (current) setData(value);
      })
      .catch(reason => {
        if (current && reason.name !== "AbortError") setError(reason.message);
      });
    return () => { current = false; controller.abort(); };
  }, [file]);
  return { data, error, loading: data === null && !error };
}

export function PublicDataState({ loading, error }: { loading: boolean; error: string }) {
  if (error) return <div role="alert" className="border border-white/20 bg-white/5 p-6 text-white"><p>{error}</p><button onClick={() => window.location.reload()} className="mt-3 underline text-[#F5C842]">Try again</button></div>;
  if (loading) return <div role="status" className="flex items-center gap-3 py-14 text-white/75"><RefreshCw className="h-5 w-5 animate-spin" /> Loading NWCA records…</div>;
  return null;
}

export function migrationCsvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function downloadCsv(name: string, columns: string[], rows: unknown[][]) {
  const csv = [columns, ...rows].map(row => row.map(migrationCsvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const toolInputClass = "w-full rounded-none border border-white/20 bg-[#17243a] px-3 py-2.5 text-sm text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-[#F5C842]";
export const toolButtonClass = "inline-flex items-center justify-center gap-2 border border-white/25 px-4 py-2.5 font-condensed text-xs font-bold uppercase tracking-widest text-white transition-colors hover:border-[#F5C842] hover:text-[#F5C842] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F5C842] disabled:opacity-40";

export default function NwcaToolLayout({ title, eyebrow, description, children, sourceDate = "December 28, 2026" }: {
  title: string; eyebrow: string; description: string; children: ReactNode; sourceDate?: string;
}) {
  return <div className="nwca-tool-shell min-h-screen bg-[#0A1628] text-white">
    <style>{`@media print {
      .nwca-tool-shell nav, .nwca-tool-shell footer, .nwca-tool-shell button { display: none !important; }
      .nwca-tool-shell, .nwca-tool-shell main, .nwca-tool-shell header, .nwca-tool-shell section, .nwca-tool-shell article { background: white !important; color: black !important; }
      .nwca-tool-shell main * { color: black !important; border-color: #ccc !important; text-shadow: none !important; }
      .nwca-tool-shell .container { max-width: 100% !important; padding-left: 0 !important; padding-right: 0 !important; }
      .nwca-tool-shell a { text-decoration: none; }
    }`}</style>
    <NavBar solid />
    <main id="main-content">
      <header className="border-b border-white/10 bg-gradient-to-br from-[#17214B] via-[#101e37] to-[#0A1628]">
        <div className="container py-10 md:py-14">
          <Link href="/" className="font-condensed text-xs uppercase tracking-widest text-white/70 hover:text-[#F5C842]">Home</Link>
          <div className="mt-6 flex items-center gap-3"><span className="h-0.5 w-8 bg-[#C41E3A]" /><p className="font-condensed text-xs uppercase tracking-[0.2em] text-[#F5C842]">{eyebrow}</p></div>
          <h1 className="mt-3 font-display text-5xl uppercase leading-none md:text-7xl">{title}</h1>
          <p className="mt-4 max-w-3xl font-body text-sm leading-relaxed text-white/75 md:text-base">{description}</p>
          <p className="mt-5 font-condensed text-[11px] uppercase tracking-widest text-white/60">Data snapshot · {sourceDate}</p>
        </div>
      </header>
      <div className="container py-8 md:py-10">{children}</div>
      <div className="container pb-10"><Link href="/tools" className="inline-flex items-center gap-2 font-condensed text-xs uppercase tracking-widest text-white hover:text-[#F5C842]">Explore NWCA tools <ArrowRight className="h-4 w-4" /></Link></div>
    </main>
    <Footer />
  </div>;
}
