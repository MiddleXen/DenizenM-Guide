import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import AdmZip from 'adm-zip';
import type { GuideIndex } from './guide-types';
import { loadGuideIndexFromDir } from './guide-loader';
import { safeResolveInside } from './util';

export interface GuideSourceConfig {
  repo: string;
  branch: string;
  archiveUrl: string;
}

interface SyncStateFile {
  repo: string;
  branch: string;
  commit: string | null;
  syncedAt: string;
}

const DEFAULT_SOURCE: GuideSourceConfig = {
  repo: 'MiddleXen/DenizenM-Guide-Content',
  branch: 'main',
  archiveUrl: 'https://github.com/MiddleXen/DenizenM-Guide-Content/archive/main.zip',
};

const MAX_ARCHIVE_BYTES = 120 * 1024 * 1024; // 120 MiB cap for downloaded content zip
const MAX_EXTRACTED_FILES = 5000;
const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_ASSET_EXT_RE = /\.(png|jpe?g|gif|webp|svg|avif|ico)$/i;
const VALID_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const VALID_BRANCH_RE = /^[A-Za-z0-9_./-]+$/;

const globalStore = globalThis as unknown as {
  __denizenmGuideIndex?: GuideIndex | null;
  __denizenmGuideLoadPromise?: Promise<GuideIndex> | null;
  __denizenmGuideReloadPromise?: Promise<GuideIndex> | null;
  __denizenmGuideLastReloadAt?: number;
};

export function readGuideSourceConfig(): GuideSourceConfig {
  const cfgPath = path.join(process.cwd(), 'guide-source.json');
  try {
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<GuideSourceConfig>;
      const repo =
        process.env.GUIDE_SOURCE_REPO ||
        (typeof parsed.repo === 'string' && parsed.repo.trim() ? parsed.repo.trim() : DEFAULT_SOURCE.repo);
      const branch =
        process.env.GUIDE_SOURCE_BRANCH ||
        (typeof parsed.branch === 'string' && parsed.branch.trim() ? parsed.branch.trim() : DEFAULT_SOURCE.branch);
      const archiveUrl =
        process.env.GUIDE_ARCHIVE_URL ||
        (typeof parsed.archiveUrl === 'string' && parsed.archiveUrl.trim()
          ? parsed.archiveUrl.trim()
          : `https://github.com/${repo}/archive/${branch}.zip`);
      return { repo, branch, archiveUrl };
    }
  } catch (err) {
    console.warn('[guide-store] Failed to read guide-source.json:', err);
  }
  return DEFAULT_SOURCE;
}

export function getContentDir(): string {
  if (process.env.GUIDE_CONTENT_DIR && process.env.GUIDE_CONTENT_DIR.trim()) {
    return path.resolve(process.env.GUIDE_CONTENT_DIR.trim());
  }
  return path.join(process.cwd(), 'cache', 'content');
}

export function getAssetsDir(): string {
  return path.join(process.cwd(), 'public', 'guide-assets');
}

export function getSyncStatePath(): string {
  return path.join(process.cwd(), 'cache', 'sync-state.json');
}

export function getAssetsManifestPath(): string {
  return path.join(process.cwd(), 'cache', 'assets-manifest.json');
}

export function readAssetsManifest(): Set<string> | null {
  try {
    const p = getAssetsManifestPath();
    if (!fs.existsSync(p)) return null;
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as unknown;
    if (!Array.isArray(parsed)) return null;
    return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    return null;
  }
}

async function writeAssetsManifest(assetPaths: Iterable<string>, stamp: string): Promise<void> {
  const sorted = Array.from(new Set(assetPaths)).sort();
  const manifestPath = getAssetsManifestPath();
  const tmpManifest = `${manifestPath}.tmp-${stamp}`;
  await fsp.writeFile(tmpManifest, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
  await fsp.chmod(tmpManifest, 0o644).catch(() => {});
  await fsp.rename(tmpManifest, manifestPath);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readSyncState(): SyncStateFile | null {
  try {
    const p = getSyncStatePath();
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, 'utf8')) as SyncStateFile;
  } catch {
    return null;
  }
}

async function downloadBoundedToFile(res: Response, destPath: string, maxBytes: number): Promise<void> {
  const cl = Number(res.headers.get('content-length') || 0);
  if (Number.isFinite(cl) && cl > maxBytes) {
    throw new Error(`Archive exceeds maximum size (${maxBytes} bytes)`);
  }
  if (!res.body) {
    await fsp.writeFile(destPath, Buffer.alloc(0));
    return;
  }
  const reader = res.body.getReader();
  const ws = fs.createWriteStream(destPath, { mode: 0o600 });
  let streamErr: Error | null = null;
  ws.on('error', (err) => {
    streamErr = err;
  });

  let total = 0;
  try {
    while (true) {
      if (streamErr) throw streamErr;
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`Archive stream exceeded maximum size (${maxBytes} bytes)`);
      }
      if (!ws.write(value)) {
        await new Promise<void>((resolve, reject) => {
          const onDrain = () => {
            ws.off('error', onError);
            resolve();
          };
          const onError = (err: Error) => {
            ws.off('drain', onDrain);
            reject(err);
          };
          ws.once('drain', onDrain);
          ws.once('error', onError);
        });
      }
    }
    if (streamErr) throw streamErr;
    await new Promise<void>((resolve, reject) => {
      const onFinish = () => {
        ws.off('error', onError);
        resolve();
      };
      const onError = (err: Error) => {
        ws.off('finish', onFinish);
        reject(err);
      };
      ws.once('finish', onFinish);
      ws.once('error', onError);
      ws.end();
    });
  } catch (err) {
    ws.destroy();
    await fsp.rm(destPath, { force: true }).catch(() => {});
    throw err;
  } finally {
    reader.releaseLock();
  }
}

const STALE_ARTIFACT_AGE_MS = 5 * 60 * 1000;

async function cleanupStaleCacheArtifacts(cacheDir: string): Promise<void> {
  if (!fs.existsSync(cacheDir)) return;
  const now = Date.now();
  try {
    const entries = await fsp.readdir(cacheDir, { withFileTypes: true });
    for (const entry of entries) {
      if (
        entry.name.startsWith('.content-staging-') ||
        entry.name.startsWith('.guide-assets-staging-') ||
        entry.name.startsWith('.archive-') ||
        entry.name.startsWith('content.old-') ||
        entry.name.startsWith('sync-state.json.tmp-') ||
        entry.name.startsWith('assets-manifest.json.tmp-')
      ) {
        const full = path.join(cacheDir, entry.name);
        try {
          const st = await fsp.stat(full);
          if (now - st.mtimeMs < STALE_ARTIFACT_AGE_MS) continue;
        } catch {
          continue;
        }
        await fsp.rm(full, { recursive: true, force: true }).catch(() => {});
      }
    }
  } catch {
    // non-fatal cleanup
  }
}

async function readBoundedBuffer(res: Response, maxBytes: number): Promise<Buffer> {
  const cl = Number(res.headers.get('content-length') || 0);
  if (Number.isFinite(cl) && cl > maxBytes) {
    throw new Error(`Archive exceeds maximum size (${maxBytes} bytes)`);
  }
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`Archive stream exceeded maximum size (${maxBytes} bytes)`);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

/**
 * Fetches the remote branch HEAD SHA via git's smart-HTTP ref listing (zero REST API rate limit).
 */
export async function fetchRemoteBranchHead(repo: string, branch: string): Promise<string> {
  if (!VALID_REPO_RE.test(repo) || repo.includes('..') || !VALID_BRANCH_RE.test(branch) || branch.includes('..')) {
    throw new Error('Invalid repository or branch identifier');
  }
  const url = `https://github.com/${repo}.git/info/refs?service=git-upload-pack`;
  const ref = `refs/heads/${branch}`;
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'git/2.45 denizenm-guide-sync' },
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        throw new Error(`${repo}: HTTP ${res.status}`);
      }
      const buf = await readBoundedBuffer(res, 2 * 1024 * 1024);
      const text = buf.toString('utf8');
      for (const line of text.split('\n')) {
        const m = /([0-9a-f]{40}) (\S+)/.exec(line);
        if (m && m[2].replace(/\0.*$/, '') === ref) return m[1];
      }
      throw new Error(`${repo}: branch ref '${ref}' not found`);
    } catch (err) {
      lastErr = err;
      if (attempt < 3) {
        await sleep(1000 * attempt);
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function copyDirContents(
  srcDir: string,
  dstDir: string,
  filter?: (relPath: string) => boolean,
  collectedPaths?: string[]
): Promise<number> {
  let count = 0;
  async function walk(curSrc: string, relBase: string) {
    const entries = await fsp.readdir(curSrc, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const srcPath = path.join(curSrc, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(srcPath, rel);
      } else if (entry.isFile()) {
        if (filter && !filter(rel)) continue;
        const target = safeResolveInside(dstDir, rel);
        if (!target) continue;
        await fsp.mkdir(path.dirname(target), { recursive: true, mode: 0o755 });
        const buf = await fsp.readFile(srcPath);
        await fsp.writeFile(target, buf, { mode: 0o644 });
        collectedPaths?.push(rel);
        count++;
      }
    }
  }
  if (fs.existsSync(srcDir)) {
    await walk(srcDir, '');
  }
  return count;
}

async function chmodTreeReadable(dir: string): Promise<void> {
  if (!fs.existsSync(dir)) return;
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  await fsp.chmod(dir, 0o755).catch(() => {});
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await chmodTreeReadable(full);
    } else if (entry.isFile()) {
      await fsp.chmod(full, 0o644).catch(() => {});
    }
  }
}

async function swapDirectoryAtomic(stagingDir: string, targetDir: string): Promise<void> {
  const backupDir = `${targetDir}.old-${Date.now()}`;
  const hadTarget = fs.existsSync(targetDir);
  if (hadTarget) {
    await fsp.rename(targetDir, backupDir);
  }
  try {
    await fsp.rename(stagingDir, targetDir);
  } catch (err) {
    if (hadTarget && fs.existsSync(backupDir) && !fs.existsSync(targetDir)) {
      await fsp.rename(backupDir, targetDir).catch(() => {});
    }
    throw err;
  }
  if (hadTarget) {
    await fsp.rm(backupDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function syncDirInPlace(stagingDir: string, targetDir: string): Promise<void> {
  await fsp.mkdir(targetDir, { recursive: true, mode: 0o755 });
  await fsp.chmod(targetDir, 0o755).catch(() => {});

  const wantedFiles = new Set<string>();

  async function copyWalk(curSrc: string, relBase: string): Promise<void> {
    const entries = await fsp.readdir(curSrc, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(curSrc, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      const dstPath = safeResolveInside(targetDir, rel);
      if (!dstPath) continue;
      if (entry.isDirectory()) {
        await fsp.mkdir(dstPath, { recursive: true, mode: 0o755 });
        await fsp.chmod(dstPath, 0o755).catch(() => {});
        await copyWalk(srcPath, rel);
      } else if (entry.isFile()) {
        wantedFiles.add(rel);
        await fsp.mkdir(path.dirname(dstPath), { recursive: true, mode: 0o755 });
        // Avoid fsp.copyFile (libuv invokes fchown which is blocked under systemd @privileged seccomp).
        // Moving across same-FS staging -> target or atomic write+rename keeps strict seccomp happy.
        try {
          await fsp.rename(srcPath, dstPath);
          await fsp.chmod(dstPath, 0o644).catch(() => {});
        } catch {
          const tmpFile = `${dstPath}.tmp-${process.pid}`;
          try {
            const buf = await fsp.readFile(srcPath);
            await fsp.writeFile(tmpFile, buf, { mode: 0o644 });
            await fsp.chmod(tmpFile, 0o644).catch(() => {});
            await fsp.rename(tmpFile, dstPath);
          } catch (writeErr) {
            await fsp.unlink(tmpFile).catch(() => {});
            throw writeErr;
          }
        }
      }
    }
  }

  async function pruneWalk(curDst: string, relBase: string): Promise<boolean> {
    const entries = await fsp.readdir(curDst, { withFileTypes: true });
    let hasRemaining = false;
    for (const entry of entries) {
      const dstPath = path.join(curDst, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        const subHas = await pruneWalk(dstPath, rel);
        if (!subHas) {
          await fsp.rm(dstPath, { recursive: true, force: true }).catch(() => {});
        } else {
          hasRemaining = true;
        }
      } else if (entry.isFile()) {
        if (!wantedFiles.has(rel)) {
          await fsp.unlink(dstPath).catch(() => {});
        } else {
          hasRemaining = true;
        }
      }
    }
    return hasRemaining;
  }

  await copyWalk(stagingDir, '');
  await pruneWalk(targetDir, '');
}

/**
 * Syncs Markdown guides and image assets from either a local directory (`GUIDE_CONTENT_DIR`)
 * or the configured GitHub repository archive (`guide-source.json`).
 * Safe against Zip Slip, oversized entries, and mid-sync failures (staged inside cache/, then swapped/synced).
 */
export async function syncGuideContent(): Promise<{
  commit: string | null;
  markdownFiles: number;
  assetFiles: number;
}> {
  const source = readGuideSourceConfig();
  const assetsDir = getAssetsDir();
  const cacheDir = path.join(process.cwd(), 'cache');
  await fsp.mkdir(cacheDir, { recursive: true });
  await cleanupStaleCacheArtifacts(cacheDir);

  // Local directory override mode (great for offline dev & testing)
  if (process.env.GUIDE_CONTENT_DIR && process.env.GUIDE_CONTENT_DIR.trim()) {
    const localDir = path.resolve(process.env.GUIDE_CONTENT_DIR.trim());
    const localStamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const assetsStaging = path.join(cacheDir, `.guide-assets-staging-${localStamp}`);
    await fsp.mkdir(assetsStaging, { recursive: true, mode: 0o755 });
    let assetFiles = 0;
    const collectedAssets: string[] = [];
    try {
      assetFiles = await copyDirContents(
        localDir,
        assetsStaging,
        (rel) => ALLOWED_ASSET_EXT_RE.test(rel),
        collectedAssets
      );
      await chmodTreeReadable(assetsStaging);
      await syncDirInPlace(assetsStaging, assetsDir);
      await writeAssetsManifest(collectedAssets, localStamp);
    } finally {
      await fsp.rm(assetsStaging, { recursive: true, force: true }).catch(() => {});
    }
    return { commit: null, markdownFiles: -1, assetFiles };
  }

  // Fetch branch HEAD SHA first (best-effort; archive download still proceeds if ref check fails transiently)
  let remoteCommit: string | null = null;
  try {
    remoteCommit = await fetchRemoteBranchHead(source.repo, source.branch);
  } catch (err) {
    console.warn('[guide-store] Could not fetch branch HEAD before archive sync:', err);
  }

  const candidateUrls = remoteCommit
    ? [`https://github.com/${source.repo}/archive/${remoteCommit}.zip`, source.archiveUrl]
    : [source.archiveUrl];

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tmpZipPath = path.join(cacheDir, `.archive-${stamp}.zip`);
  const contentDir = getContentDir();
  const contentStaging = path.join(cacheDir, `.content-staging-${stamp}`);
  const assetsStaging = path.join(cacheDir, `.guide-assets-staging-${stamp}`);

  let markdownFiles = 0;
  let assetFiles = 0;
  const collectedAssets: string[] = [];

  try {
    let downloaded = false;
    let lastDownloadErr: unknown = null;
    for (let attempt = 1; attempt <= 3 && !downloaded; attempt++) {
      const targetUrl = candidateUrls[Math.min(attempt - 1, candidateUrls.length - 1)];
      try {
        const res = await fetch(targetUrl, {
          headers: { 'User-Agent': 'denizenm-guide-sync/1.0' },
          cache: 'no-store',
          signal: AbortSignal.timeout(90_000),
        });
        if (!res.ok) {
          throw new Error(`Failed to download guide archive (${targetUrl}): HTTP ${res.status}`);
        }
        await downloadBoundedToFile(res, tmpZipPath, MAX_ARCHIVE_BYTES);
        downloaded = true;
      } catch (err) {
        lastDownloadErr = err;
        await fsp.rm(tmpZipPath, { force: true }).catch(() => {});
        if (attempt < 3) {
          console.warn(
            `[guide-store] Archive download attempt ${attempt}/3 failed (${(err as Error)?.message || err}); retrying...`
          );
          await sleep(1500 * attempt);
        }
      }
    }
    if (!downloaded) {
      throw lastDownloadErr instanceof Error ? lastDownloadErr : new Error(String(lastDownloadErr));
    }

    const zip = new AdmZip(tmpZipPath);
    const entries = zip.getEntries();

    if (entries.length > MAX_EXTRACTED_FILES) {
      throw new Error(`Archive contains too many entries (${entries.length})`);
    }

    await fsp.mkdir(contentStaging, { recursive: true, mode: 0o755 });
    await fsp.mkdir(assetsStaging, { recursive: true, mode: 0o755 });

    // GitHub archive zip wraps everything in `<repo>-<ref>/...`
    for (const entry of entries) {
      if (entry.isDirectory) continue;
      const rawName = entry.entryName.replace(/\\/g, '/');
      const slashIdx = rawName.indexOf('/');
      if (slashIdx === -1) continue;
      const relPath = rawName.slice(slashIdx + 1);
      if (!relPath || relPath.startsWith('.') || relPath.includes('/.')) continue;

      const isMdOrConfig =
        relPath.toLowerCase().endsWith('.md') ||
        relPath.toLowerCase() === 'guide.yaml';
      const isAsset = ALLOWED_ASSET_EXT_RE.test(relPath);

      if (!isMdOrConfig && !isAsset) continue;

      const data = entry.getData();
      if (data.byteLength > MAX_SINGLE_FILE_BYTES) {
        throw new Error(`Archive file too large: ${relPath}`);
      }

      if (isMdOrConfig) {
        const dest = safeResolveInside(contentStaging, relPath);
        if (!dest) continue;
        await fsp.mkdir(path.dirname(dest), { recursive: true, mode: 0o755 });
        await fsp.writeFile(dest, data);
        await fsp.chmod(dest, 0o644).catch(() => {});
        if (relPath.toLowerCase().endsWith('.md')) markdownFiles++;
      } else if (isAsset) {
        const dest = safeResolveInside(assetsStaging, relPath);
        if (!dest) continue;
        await fsp.mkdir(path.dirname(dest), { recursive: true, mode: 0o755 });
        await fsp.writeFile(dest, data);
        await fsp.chmod(dest, 0o644).catch(() => {});
        collectedAssets.push(relPath);
        assetFiles++;
      }
    }

    if (markdownFiles === 0) {
      throw new Error('Downloaded guide archive contained 0 Markdown files; aborting swap.');
    }

    await chmodTreeReadable(contentStaging);
    await chmodTreeReadable(assetsStaging);
    await swapDirectoryAtomic(contentStaging, contentDir);
    await syncDirInPlace(assetsStaging, assetsDir);
    await fsp.rm(assetsStaging, { recursive: true, force: true }).catch(() => {});
    await writeAssetsManifest(collectedAssets, stamp);

    // GitHub zip comment often contains the exact 40-char commit SHA even if ref lookup failed
    const zipComment = zip.getZipComment().trim();
    const finalCommit = remoteCommit || (/^[0-9a-f]{40}$/i.test(zipComment) ? zipComment.toLowerCase() : null);

    const state: SyncStateFile = {
      repo: source.repo,
      branch: source.branch,
      commit: finalCommit,
      syncedAt: new Date().toISOString(),
    };
    const tmpState = `${getSyncStatePath()}.tmp-${stamp}`;
    await fsp.writeFile(tmpState, JSON.stringify(state, null, 2) + '\n', 'utf8');
    await fsp.rename(tmpState, getSyncStatePath());

    return { commit: finalCommit, markdownFiles, assetFiles };
  } catch (err) {
    await fsp.rm(contentStaging, { recursive: true, force: true }).catch(() => {});
    await fsp.rm(assetsStaging, { recursive: true, force: true }).catch(() => {});
    throw err;
  } finally {
    await fsp.rm(tmpZipPath, { force: true }).catch(() => {});
  }
}

export function getLastReloadAt(): number {
  return globalStore.__denizenmGuideLastReloadAt || 0;
}

export function isReloadInFlight(): boolean {
  return Boolean(globalStore.__denizenmGuideReloadPromise);
}

/**
 * Loads (and caches in memory) the parsed GuideIndex.
 * If local content has not been synced yet, automatically syncs once on first boot.
 */
export async function getGuideIndex(): Promise<GuideIndex> {
  if (globalStore.__denizenmGuideIndex) {
    return globalStore.__denizenmGuideIndex;
  }
  if (globalStore.__denizenmGuideLoadPromise) {
    return globalStore.__denizenmGuideLoadPromise;
  }

  globalStore.__denizenmGuideLoadPromise = (async () => {
    const source = readGuideSourceConfig();
    const contentDir = getContentDir();
    const isLocalOverride = Boolean(process.env.GUIDE_CONTENT_DIR && process.env.GUIDE_CONTENT_DIR.trim());
    if (
      isLocalOverride ||
      (!fs.existsSync(path.join(contentDir, 'index.md')) && !fs.existsSync(path.join(contentDir, 'guides')))
    ) {
      await syncGuideContent();
    }
    const syncState = readSyncState();
    const assetManifest = readAssetsManifest();
    const index = loadGuideIndexFromDir(contentDir, {
      repo: syncState?.repo || source.repo,
      branch: syncState?.branch || source.branch,
      commit: isLocalOverride ? null : syncState?.commit || null,
      assetsDir: assetManifest ? null : getAssetsDir(),
      assetManifest,
    });
    globalStore.__denizenmGuideIndex = index;
    return index;
  })().finally(() => {
    globalStore.__denizenmGuideLoadPromise = null;
  });

  return globalStore.__denizenmGuideLoadPromise;
}

/**
 * Syncs fresh content from GitHub (or GUIDE_CONTENT_DIR) and atomically swaps the in-memory GuideIndex.
 * Singleflight-protected so concurrent webhooks/timers never race.
 */
export async function reloadGuideIndex(): Promise<GuideIndex> {
  if (globalStore.__denizenmGuideReloadPromise) {
    return globalStore.__denizenmGuideReloadPromise;
  }

  globalStore.__denizenmGuideReloadPromise = (async () => {
    const source = readGuideSourceConfig();
    const syncRes = await syncGuideContent();
    const contentDir = getContentDir();
    const assetManifest = readAssetsManifest();
    const index = loadGuideIndexFromDir(contentDir, {
      repo: source.repo,
      branch: source.branch,
      commit: syncRes.commit,
      assetsDir: assetManifest ? null : getAssetsDir(),
      assetManifest,
    });
    globalStore.__denizenmGuideIndex = index;
    globalStore.__denizenmGuideLastReloadAt = Date.now();
    return index;
  })().finally(() => {
    globalStore.__denizenmGuideReloadPromise = null;
  });

  return globalStore.__denizenmGuideReloadPromise;
}
