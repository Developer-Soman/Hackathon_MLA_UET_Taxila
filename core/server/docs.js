import { safeFetch } from './http.js';

export const ALLOWED_DOC_HOSTS = [
  'react.dev',
  'nodejs.org',
  'developer.mozilla.org',
  'expressjs.com',
  'vitejs.dev',
  'ai.google.dev',
  'typescriptlang.org',
  'docs.python.org',
  'github.com',
];

export function isAllowedDocUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_DOC_HOSTS.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return false;
  }
}

export async function verifyDocLink(rawUrl) {
  if (!isAllowedDocUrl(rawUrl)) {
    return { url: rawUrl, verified: false, reason: 'not_allowlisted' };
  }
  try {
    const res = await safeFetch(rawUrl, {
      allowedHosts: ALLOWED_DOC_HOSTS,
      method: 'HEAD',
      timeoutMs: 5000,
      maxBytes: 64 * 1024,
    });
    return { url: rawUrl, verified: res.ok, status: res.status };
  } catch {
    return { url: rawUrl, verified: false, reason: 'unreachable' };
  }
}
