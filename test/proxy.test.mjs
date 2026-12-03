import assert from 'node:assert/strict';
import { GET, tmdbPath } from '../api/tmdb.js';

const calls = [];
let reply = () => new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json;charset=utf-8' } });
globalThis.fetch = async (url, init) => (calls.push({ url: String(url), init }), reply());
process.env.TMDB_TOKEN = 'server-secret';

const viaRewrite = (path, qs = '') => new Request('https://app.test/api/tmdb?path=' + encodeURIComponent(path) + (qs ? '&' + qs : ''));
const direct = (pathAndQs) => new Request('https://app.test/api/tmdb/' + pathAndQs);

// allowlist
for (const ok of ['person/11288', 'person/11288/combined_credits', 'movie/8966', 'tv/1399', 'search/person', 'search/company', 'credit/52fe4e', 'collection/33514'])
  assert.equal(tmdbPath(new URL('https://x/api/tmdb?path=' + ok)), ok, 'allows ' + ok);
for (const bad of ['', 'account/1', 'search/movie', 'search/personx', 'person', 'configuration', 'person/../account', 'person/%2e%2e/account', 'person/1?x', 'movie//1', '../../etc'])
  assert.equal(tmdbPath(new URL('https://x/api/tmdb?path=' + encodeURIComponent(bad))), null, 'rejects ' + JSON.stringify(bad));
assert.equal(tmdbPath(new URL('https://x/api/tmdb/person/5/combined_credits')), 'person/5/combined_credits', 'falls back to the URL pathname');

// forwards GET with server token, query string, same status and JSON
let res = await GET(viaRewrite('movie/8966', 'append_to_response=credits&language=en-US'));
assert.equal(res.status, 200);
assert.deepEqual(await res.json(), { ok: true });
assert.equal(calls.at(-1).url, 'https://api.themoviedb.org/3/movie/8966?append_to_response=credits&language=en-US', 'path param stripped, query kept');
assert.equal(calls.at(-1).init.headers.Authorization, 'Bearer server-secret');
assert.equal(res.headers.get('cache-control'), 'public, s-maxage=86400, stale-while-revalidate');

res = await GET(direct('search/person?query=Bill%20Nighy&include_adult=false'));
assert.equal(calls.at(-1).url, 'https://api.themoviedb.org/3/search/person?query=Bill+Nighy&include_adult=false');

// a client-supplied api_key is never forwarded
await GET(viaRewrite('person/1', 'api_key=leak'));
assert.ok(!calls.at(-1).url.includes('api_key'));

// disallowed path: 404, TMDB never called
const n = calls.length;
res = await GET(viaRewrite('account/1'));
assert.equal(res.status, 404);
assert.equal(calls.length, n, 'no upstream call for a blocked path');
assert.equal(res.headers.get('cache-control'), 'no-store');

// upstream errors keep their status and are not cached
reply = () => new Response('{"status_message":"not found"}', { status: 404, headers: { 'content-type': 'application/json' } });
res = await GET(viaRewrite('person/999999999'));
assert.equal(res.status, 404);
assert.deepEqual(await res.json(), { status_message: 'not found' });
assert.equal(res.headers.get('cache-control'), 'no-store');

reply = () => { throw new Error('network'); };
assert.equal((await GET(viaRewrite('person/1'))).status, 502);

delete process.env.TMDB_TOKEN;
assert.equal((await GET(viaRewrite('person/1'))).status, 500, 'missing server token');

console.log('proxy tests passed');
