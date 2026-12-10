import { loadGuideIndexFromDir } from '../src/lib/guide-loader';
import {
  getAssetsDir,
  getContentDir,
  readAssetsManifest,
  readGuideSourceConfig,
  syncGuideContent,
} from '../src/lib/guide-store';

async function main() {
  const source = readGuideSourceConfig();
  console.log(`[sync-guides] Syncing guides from ${source.repo}@${source.branch}...`);
  const res = await syncGuideContent();
  const contentDir = getContentDir();
  const assetManifest = readAssetsManifest();
  const index = loadGuideIndexFromDir(contentDir, {
    repo: source.repo,
    branch: source.branch,
    commit: res.commit,
    assetsDir: getAssetsDir(),
    assetManifest,
  });
  const ruCount = index.byLocale.ru.totalPages;
  console.log(
    `[sync-guides] Done: ${index.totalPages} EN pages${ruCount > 0 ? ` + ${ruCount} RU pages` : ''} across ${index.totalSections} sections, ` +
      `${res.assetFiles} image assets (commit=${res.commit ? res.commit.slice(0, 7) : 'local'}).`
  );
}

main().catch((err) => {
  console.error('[sync-guides] Fatal error:', err);
  process.exit(1);
});
