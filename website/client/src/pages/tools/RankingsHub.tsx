import NwcaToolLayout, { PublicDataState, useMigrationData } from "@/components/NwcaToolLayout";
import RankingsArchive from "@/features/rankings/RankingsArchive";
import type { RankingCatalog } from "@/features/rankings/domain";

export default function RankingsHub() {
  const { data, error, loading } = useMigrationData<RankingCatalog>("rankings/catalog.json");
  return <NwcaToolLayout title="College Wrestling Rankings" eyebrow="The national picture" description="Explore published team and individual polls, original weight classes and decades of ranking history across collegiate wrestling. Select an exact release, search the table, and download publication-ready results." sourceDate="December 28, 2026 · 22:26:41 UTC · Read only">
    <PublicDataState loading={loading} error={error} />
    {!loading && !error && data && (data.releases.length ? <RankingsArchive catalog={data} /> : <p role="status" className="border border-white/20 p-8 text-white/75">No public ranking releases are available in this snapshot.</p>)}
  </NwcaToolLayout>;
}
