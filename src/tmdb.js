import { TOKEN, BASE, IMG } from './config.js';

const cache = new Map();

export function api(path, params = {}) {
  const url = new URL(BASE + path, location.origin);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers = { Accept: 'application/json' };
  if (TOKEN.startsWith('eyJ')) headers.Authorization = 'Bearer ' + TOKEN;
  else if (TOKEN) url.searchParams.set('api_key', TOKEN);

  const key = url.pathname + url.search.replace(/[?&]api_key=[^&]*/, '');
  if (cache.has(key)) return cache.get(key);

  const p = fetch(url, { headers }).then(async (r) => {
    if (!r.ok) {
      const e = new Error('TMDB ' + r.status + ' on ' + path);
      e.status = r.status;
      throw e;
    }
    return r.json();
  });
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
}

export const img = (path, size = 'w185') => (path ? IMG + size + path : null);

export async function searchPeople(q) {
  const d = await api('/search/person', { query: q, include_adult: 'false' });
  return d.results.slice(0, 8);
}

/* One call per work: details (collection, production companies) plus credits. */
export const movieWithCredits = (id) => api('/movie/' + id, { append_to_response: 'credits' });
export const tvWithCredits = (id) => api('/tv/' + id, { append_to_response: 'aggregate_credits' });
/* People credited on one season (regular cast + season crew), for that season's column. */
export const seasonCredits = (id, n) => api('/tv/' + id + '/season/' + n + '/credits');
