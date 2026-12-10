import { AppError } from './errors.js';

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_BYTES = 512 * 1024;

export async function safeFetch(
  rawUrl,
  {
    allowedHosts = [],
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_BYTES,
    method = 'GET',
  } = {}
) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError(400, 'INVALID_URL', 'Invalid URL provided.');
  }

  if (parsed.protocol !== 'https:') {
    throw new AppError(400, 'HTTPS_REQUIRED', 'Only HTTPS URLs are allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  const isAllowed = allowedHosts.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  );
  if (!isAllowed) {
    throw new AppError(403, 'HOST_NOT_ALLOWED', `Host ${host} is not allow-listed.`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(parsed.toString(), {
      method,
      signal: controller.signal,
      redirect: 'manual',
    });

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > maxBytes) {
      throw new AppError(413, 'RESPONSE_TOO_LARGE', 'Remote response exceeds size limit.');
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) {
      throw new AppError(413, 'RESPONSE_TOO_LARGE', 'Remote response exceeds size limit.');
    }

    return {
      status: response.status,
      ok: response.ok,
      text: new TextDecoder().decode(buffer),
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err?.name === 'AbortError') {
      throw new AppError(504, 'UPSTREAM_TIMEOUT', 'Remote request timed out.');
    }
    throw new AppError(502, 'UPSTREAM_ERROR', 'Failed to fetch remote resource.');
  } finally {
    clearTimeout(timer);
  }
}
