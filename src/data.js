import { DEMO } from './config.js';
import * as T from './tmdb.js';
import { buildProfile } from './model.js';
import * as M from './mock.js';

const profiles = new Map();

export async function search(q) {
  if (DEMO) return M.search(q);
  const rows = await T.searchPeople(q);
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    dept: p.known_for_department,
    photo: p.profile_path || null,
    known: (p.known_for || []).map((k) => k.title || k.name).slice(0, 2),
  }));
}

export async function getProfile(id, onProgress) {
  const key = String(id);
  if (profiles.has(key)) return profiles.get(key);
  let prof;
  if (DEMO) {
    prof = M.profile(key);
  } else {
    const [person, combined] = await Promise.all([T.api('/person/' + key), T.api('/person/' + key + '/combined_credits')]);
    prof = await buildProfile({
      person,
      combined,
      onProgress,
      fetchers: {
        movieCredits: (i) => T.api('/movie/' + i + '/credits'),
        tvCredits: (i) => T.api('/tv/' + i + '/aggregate_credits'),
        tvCredit: (c) => T.api('/credit/' + c),
      },
    });
  }
  profiles.set(key, prof);
  return prof;
}

export function cachedProfile(id) {
  return profiles.get(String(id)) || null;
}
