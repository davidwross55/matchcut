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
        movie: T.movieWithCredits,
        tv: T.tvWithCredits,
        tvCredit: (c) => T.api('/credit/' + c),
        season: T.seasonCredits,
      },
    });
  }
  logStudioGaps(prof);
  profiles.set(key, prof);
  return prof;
}

/* Dev aid for tuning src/studios.js: films whose producer came from the fallback (no allowlisted company). */
function logStudioGaps(prof) {
  const films = prof.works.filter((w) => w.kind === 'film');
  const fallback = films.filter((w) => w.studio && !w.studio.listed);
  const empty = films.filter((w) => !w.studio);
  console.info('[studios] ' + prof.name + ': ' + fallback.length + ' of ' + films.length + ' films use a fallback producer, ' + empty.length + ' have none on TMDB');
  if (fallback.length) console.table(fallback.map((w) => ({ film: w.title, shown: w.studio.name, companies: (w.companies || []).map((c) => c.id + ' ' + c.name).join(', ') })));
}
