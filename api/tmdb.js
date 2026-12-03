/*
 * TMDB proxy (Vercel Function, Node.js runtime, web-standard handler).
 *
 * The browser calls /api/tmdb/<path>?<query>. vercel.json rewrites that to /api/tmdb?path=<path>&<query>,
 * because Vercel documents one function + rewrites for this, not catch-all [...path] files outside Next.js.
 * We forward GET requests to https://api.themoviedb.org/3/<path>?<query> with the server-only
 * TMDB_TOKEN (TMDB "API Read Access Token") as a Bearer header, and return TMDB's JSON and status.
 */

const UPSTREAM = 'https://api.themoviedb.org/3/';
const PREFIX = '/api/tmdb/';

/* Only these endpoints are reachable. Everything else is a 404. */
const ALLOWED = [/^person\//, /^movie\//, /^tv\//, /^search\/person$/, /^search\/company$/, /^credit\//, /^collection\//];
/* Each segment must look like a TMDB path part (ids, names like combined_credits, hex credit ids). */
const SEGMENT = /^[A-Za-z0-9_-]+$/;

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

/* Returns the TMDB path (no leading slash) or null when it is not allowed. */
export function tmdbPath(url) {
  let raw = url.searchParams.get('path');
  if (raw === null && url.pathname.startsWith(PREFIX)) raw = url.pathname.slice(PREFIX.length);
  if (!raw) return null;
  let path;
  try {
    path = decodeURIComponent(raw);
  } catch {
    return null;
  }
  path = path.replace(/^\/+|\/+$/g, '');
  const segments = path.split('/');
  if (!segments.every((s) => SEGMENT.test(s))) return null; // rejects '', '.', '..', encoded tricks
  if (!ALLOWED.some((re) => re.test(path))) return null;
  return path;
}

export async function GET(request) {
  const url = new URL(request.url);
  const path = tmdbPath(url);
  if (!path) return json(404, { error: 'Not found' });

  const token = process.env.TMDB_TOKEN;
  if (!token) return json(500, { error: 'TMDB_TOKEN is not configured' });

  const query = new URLSearchParams(url.searchParams);
  query.delete('path'); // added by the rewrite
  query.delete('api_key'); // the server's credentials are the only ones used
  const qs = query.toString();

  let upstream;
  try {
    upstream = await fetch(UPSTREAM + path + (qs ? '?' + qs : ''), {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    });
  } catch {
    return json(502, { error: 'TMDB unreachable' });
  }

  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
      'Cache-Control': upstream.ok ? 'public, s-maxage=86400, stale-while-revalidate' : 'no-store',
    },
  });
}
