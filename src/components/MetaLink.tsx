'use client';

import React, { useEffect, useState } from 'react';
import { resolveMetaUrlForHost } from '@/lib/companion-url';

interface MetaLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  defaultBaseUrl: string;
  path?: string;
}

/**
 * Domain-aware external link to DenizenM Meta:
 * - Renders `defaultBaseUrl` on SSR (matching Vercel or VDS build) with zero hydration mismatch.
 * - Reconciles against `window.location.hostname` on mount so `*.vercel.app` always links to
 *   `denizenm-meta.vercel.app` and `*.middlexen.dev` always links to `denizenm-meta.middlexen.dev`.
 */
export function MetaLink({
  defaultBaseUrl,
  path = '',
  target = '_blank',
  rel = 'noopener noreferrer',
  children,
  ...rest
}: MetaLinkProps) {
  const cleanDefault = defaultBaseUrl.replace(/\/+$/, '');
  const [baseUrl, setBaseUrl] = useState(cleanDefault);

  useEffect(() => {
    const resolved = resolveMetaUrlForHost(window.location.hostname, cleanDefault);
    if (resolved !== baseUrl) {
      setBaseUrl(resolved);
    }
  }, [cleanDefault, baseUrl]);

  const normalizedPath = path ? (path.startsWith('/') ? path : `/${path}`) : '';

  return (
    <a href={`${baseUrl}${normalizedPath}`} target={target} rel={rel} {...rest}>
      {children}
    </a>
  );
}
