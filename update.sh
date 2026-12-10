#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

# Pull latest site engine code
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  git fetch origin
  git pull --ff-only
fi

npm install --no-audit --no-fund

# Load VDS production env (NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_META_URL, etc.)
if [ -r /etc/denizenm-guide/env ]; then
  set -a
  # shellcheck disable=SC1091
  . /etc/denizenm-guide/env
  set +a
fi

# Cap Node heap during build so our 1 vCPU / ~1.9 GiB RAM VDS stays comfortable alongside denizenm-meta
export NODE_OPTIONS="${NODE_OPTIONS:-} --max-old-space-size=768"

# `npm run build` automatically runs `prebuild` (`npm run sync-guides`) before `next build`
npm run build

# Pre-compress immutable static assets for Nginx brotli_static / gzip_static when available
if [ -d .next/static ]; then
  if command -v brotli >/dev/null 2>&1; then
    find .next/static -type f \( -name '*.js' -o -name '*.css' -o -name '*.svg' -o -name '*.json' \) -exec brotli -f -k -q 11 {} +
  fi
  if command -v gzip >/dev/null 2>&1; then
    find .next/static -type f \( -name '*.js' -o -name '*.css' -o -name '*.svg' -o -name '*.json' \) -exec gzip -f -k -9 {} +
  fi
fi

# Preserve service user (`denizenm`) and Nginx (`www-data`) permissions under strict VDS umask (0027)
if [ "$(id -u)" -eq 0 ] && id -u denizenm >/dev/null 2>&1; then
  mkdir -p cache public/guide-assets
  chgrp -R denizenm .next node_modules public guide-source.json package.json next.config.mjs 2>/dev/null || true
  chmod -R g+rX .next node_modules public
  chmod g+r guide-source.json package.json next.config.mjs 2>/dev/null || true
  chown -R denizenm:denizenm cache public/guide-assets
  chmod 750 cache
  chmod -R g+rX cache
  if [ -d .next/server/route-cache ]; then
    chown -R denizenm:denizenm .next/server/route-cache
  fi
  # Nginx (`www-data`, not in `denizenm` group) serves `.next/static` and `public/` directly
  chmod a+rx . .next public
  chmod -R a+rX .next/static public

  if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet denizenm-guide.service; then
    systemctl restart denizenm-guide.service
    if [ -d /var/cache/nginx/denizenm_guide ]; then
      find /var/cache/nginx/denizenm_guide -mindepth 1 -delete 2>/dev/null || true
    fi
    if systemctl is-active --quiet nginx.service; then
      systemctl reload nginx.service
    fi
  fi
fi
