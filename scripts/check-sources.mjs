#!/usr/bin/env node
/**
 * Prints the latest commit of the configured guide content repo (from guide-source.json) as JSON:
 *   { "fingerprint": "<sha256>", "repo": "...", "branch": "...", "sha": "<40-char sha>" }
 *
 * Used by .github/workflows/sync.yml to trigger Vercel redeploys only when content actually changed.
 * Uses `git ls-remote`, so it needs no GitHub API token and has zero REST API rate limit.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cfgFile = fileURLToPath(new URL('../guide-source.json', import.meta.url));
const { repo, branch } = JSON.parse(readFileSync(cfgFile, 'utf8'));

if (!repo || !branch) {
  throw new Error('guide-source.json must specify repo and branch');
}

const repoUrl = `https://github.com/${repo}.git`;
let out = '';
for (let attempt = 1; attempt <= 3 && !out; attempt++) {
  try {
    out = execFileSync('git', ['ls-remote', repoUrl, `refs/heads/${branch}`], {
      encoding: 'utf8',
      timeout: 60_000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }).trim();
  } catch (err) {
    if (attempt === 3) throw err;
  }
}

const sha = out.split(/\s+/)[0];
if (!/^[0-9a-f]{40}$/.test(sha || '')) {
  throw new Error(`Could not resolve ${repoUrl} ${branch} (got: ${JSON.stringify(out)})`);
}

const fingerprint = createHash('sha256').update(`${repo}@${branch} ${sha}`).digest('hex');

process.stdout.write(JSON.stringify({ fingerprint, repo, branch, sha }, null, 2) + '\n');
