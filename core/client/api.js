export async function fetchHealth() {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Failed to reach DebugSage API');
  }
  return res.json();
}

export async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = payload?.error?.message || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return payload;
}
