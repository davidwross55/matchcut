#!/usr/bin/env node
/*
 * Builds src/topConnections.json for the homepage: the "Top connections" table and the real counts for the
 * featured pairs in src/featured.js. Run by hand when you want fresh numbers:
 *
 *   node scripts/build-top-connections.mjs
 *
 * Token: TMDB_TOKEN from the environment, else VITE_TMDB_TOKEN from .env (Read Access Token or v3 key). Never printed.
 *
 * Method
 * - SEEDS are names; each is resolved with /search/person (exact name, most popular match), so no ids are guessed.
 * - For each seed, /person/{id}/movie_credits lists their films. Kept: released films with at least MIN_VOTES votes,
 *   no documentaries, no "Self"/archive roles. Each kept film's /movie/{id}/credits is fetched once.
 * - A pair is a film's Director plus someone else on it as actor, composer, editor, cinematographer or writer
 *   (co-directors of the same film are not a pair). Count = distinct films (no franchise collapse).
 * - A pair is ranked only if one side is a seed, so every shared film was crawled (counts are complete for films
 *   with MIN_VOTES+ votes). Both people must have TMDB popularity >= RULES.topConnectionsMinPopularity.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES } from '../src/config.js';
import { FEATURED } from '../src/featured.js';
import { connectionWindows, rankWindow } from '../src/model.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/topConnections.json');
const MIN_VOTES = 50;
const PER_WINDOW = 40; // pairs kept per window in the JSON (the page shows 8)
const MIN_ROWS = 8; // a window needs this many qualifying pairs to get a button
const CONCURRENCY = 8;

const SEEDS = [
  // directors
  'Steven Spielberg', 'Martin Scorsese', 'Christopher Nolan', 'Quentin Tarantino', 'Tim Burton', 'Wes Anderson',
  'Joel Coen', 'David Fincher', 'Ridley Scott', 'Denis Villeneuve', 'Paul Thomas Anderson', 'Clint Eastwood',
  'Woody Allen', 'Spike Lee', 'Ron Howard', 'Robert Zemeckis', 'James Cameron', 'Peter Jackson', 'Guillermo del Toro',
  'Sofia Coppola', 'Francis Ford Coppola', 'Stanley Kubrick', 'Alfred Hitchcock', 'Steven Soderbergh',
  'Richard Linklater', 'Greta Gerwig', 'Ryan Coogler', 'Jordan Peele', 'Damien Chazelle', 'Edgar Wright',
  'Sam Raimi', 'David Lynch', 'Michael Mann', 'Guy Ritchie', 'Darren Aronofsky', 'Bong Joon Ho', 'Yorgos Lanthimos',
  'Taika Waititi', 'Kathryn Bigelow', 'Brian De Palma',
  // actors
  'Johnny Depp', 'Robert De Niro', 'Leonardo DiCaprio', 'Samuel L. Jackson', 'Jason Schwartzman', 'Bill Murray',
  'Tom Hanks', 'Meryl Streep', 'Denzel Washington', 'Michael Caine', 'Cate Blanchett', 'Michael B. Jordan',
  // composers, editors, cinematographers
  'John Williams', 'Hans Zimmer', 'Danny Elfman', 'Howard Shore', 'Alexandre Desplat', 'Thelma Schoonmaker',
  'Michael Kahn', 'Roger Deakins',
  // earlier eras, so the 1960s-1980s windows have enough pairs
  'Sergio Leone', 'Ennio Morricone', 'Billy Wilder', 'Jack Lemmon', 'Sidney Lumet', 'Robert Altman', 'Mike Nichols',
  'Blake Edwards', 'Henry Mancini', 'Don Siegel', 'John Carpenter', 'Federico Fellini', 'Nino Rota',
  'Ingmar Bergman', 'Akira Kurosawa', 'Toshiro Mifune', 'Bernard Herrmann', 'Jerry Goldsmith', 'John Hughes',
  'Mel Brooks', 'Gene Wilder', 'Burt Reynolds', 'Hal Needham', 'Walter Hill', 'John Landis', 'Ivan Reitman',
  'Rob Reiner', 'Barry Levinson', 'Oliver Stone', 'Sydney Pollack', 'Robert Redford', 'Paul Newman',
  'George Roy Hill', 'Peter Bogdanovich', 'John Cassavetes', 'Gena Rowlands', 'Woody Harrelson', 'Kevin Smith',
];

const PAIR_JOBS = {
  'Original Music Composer': 'Composer',
  Music: 'Composer',
  Editor: 'Editor',
  'Director of Photography': 'Cinematographer',
  Screenplay: 'Writer',
  Writer: 'Writer',
};
const SELF = /\b(self|himself|herself|themselves|archive)\b/i;

/* ---------- TMDB ---------- */
function token() {
  if (process.env.TMDB_TOKEN) return process.env.TMDB_TOKEN.trim();
  try {
    const m = readFileSync(join(ROOT, '.env'), 'utf8').match(/^VITE_TMDB_TOKEN=(.*)$/m);
    if (m && m[1].trim()) return m[1].trim();
  } catch {}
  console.error('No TMDB token: set TMDB_TOKEN or VITE_TMDB_TOKEN in .env');
  process.exit(1);
}
const TOKEN = token();
const bearer = TOKEN.startsWith('eyJ');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let calls = 0;
async function api(path, params = {}) {
  const q = new URLSearchParams(params);
  if (!bearer) q.set('api_key', TOKEN);
  const url = 'https://api.themoviedb.org/3' + path + '?' + q;
  for (let attempt = 0; attempt < 5; attempt++) {
    calls++;
    const r = await fetch(url, { headers: bearer ? { Authorization: 'Bearer ' + TOKEN } : {} });
    if (r.status === 429) {
      await wait(1000 * (attempt + 1));
      continue;
    }
    if (!r.ok) throw new Error(path + ' -> HTTP ' + r.status);
    return r.json();
  }
  throw new Error(path + ' -> rate limited');
}
async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
    }
  }));
}

/* ---------- crawl ---------- */
const people = new Map(); // id -> { name, popularity, gender }
const seen = (p) => {
  const cur = people.get(p.id);
  if (!cur || (p.popularity || 0) > cur.popularity) people.set(p.id, { name: p.name, popularity: p.popularity || 0, gender: p.gender || 0 });
};

const seeds = [];
await pool(SEEDS, CONCURRENCY, async (name) => {
  const res = await api('/search/person', { query: name });
  const exact = (res.results || []).filter((p) => p.name.toLowerCase() === name.toLowerCase());
  const p = exact.sort((a, b) => b.popularity - a.popularity)[0];
  if (!p) return console.warn('seed not found:', name);
  seeds.push(p.id);
  seen(p);
});
const seedSet = new Set(seeds);
for (const f of FEATURED) for (const s of [f.a, f.b]) if (!seedSet.has(s.id)) console.warn('featured person is not a seed (count may be incomplete):', s.name);
console.log('seeds resolved:', seeds.length, 'of', SEEDS.length);

const films = new Map(); // movie id -> year (collection id is read from the details call)
await pool(seeds, CONCURRENCY, async (id) => {
  const mc = await api('/person/' + id + '/movie_credits');
  const keep = (c) => c.release_date && (c.vote_count || 0) >= MIN_VOTES && !(c.genre_ids || []).includes(99);
  (mc.cast || []).filter((c) => keep(c) && !SELF.test(c.character || '')).forEach((c) => films.set(c.id, +c.release_date.slice(0, 4)));
  (mc.crew || []).filter((c) => keep(c) && (c.job === 'Director' || PAIR_JOBS[c.job])).forEach((c) => films.set(c.id, +c.release_date.slice(0, 4)));
});
console.log('films to fetch:', films.size);

const pairs = new Map(); // "lo-hi" -> { dir, other, films: Map(filmId -> year), roles: {role: n} }
let done = 0;
await pool([...films.keys()], CONCURRENCY, async (fid) => {
  let cr;
  try {
    const d = await api('/movie/' + fid, { append_to_response: 'credits' }); // same one call, plus the collection
    cr = d.credits || {};
    cr.collection = d.belongs_to_collection ? d.belongs_to_collection.id : 0;
  } catch (e) {
    return console.warn('skip film', fid, e.message);
  }
  const year = films.get(fid);
  const coll = cr.collection;
  const directors = (cr.crew || []).filter((c) => c.job === 'Director');
  const dirIds = new Set(directors.map((d) => d.id));
  const others = new Map(); // id -> role
  (cr.cast || []).forEach((c) => {
    if (SELF.test(c.character || '')) return;
    seen(c);
    if (!others.has(c.id)) others.set(c.id, c.gender === 1 ? 'Actress' : 'Actor');
  });
  (cr.crew || []).forEach((c) => {
    seen(c);
    const role = PAIR_JOBS[c.job];
    if (role && !others.has(c.id)) others.set(c.id, role);
  });
  directors.forEach((d) => {
    others.forEach((role, pid) => {
      if (dirIds.has(pid)) return; // co-directors are not a pair
      const key = Math.min(d.id, pid) + '-' + Math.max(d.id, pid);
      let p = pairs.get(key);
      if (!p) pairs.set(key, (p = { dir: d.id, other: pid, films: new Map(), roles: {} }));
      if (!p.films.has(fid)) {
        p.films.set(fid, [year, coll]);
        p.roles[role] = (p.roles[role] || 0) + 1;
      }
    });
  });
  if (++done % 250 === 0) console.log('  ', done, '/', films.size);
});

const roleOf = (p) => Object.entries(p.roles).sort((a, b) => b[1] - a[1])[0][0];
const summary = (p) => {
  const years = [...p.films.values()].map(([y]) => y);
  return { count: p.films.size, first: Math.min(...years), last: Math.max(...years) };
};
const who = (id) => ({ id, name: people.get(id)?.name || String(id) });

/* ---------- top connections ---------- */
const floor = RULES.topConnectionsMinPopularity;
/* For tuning the floor: the strongest pairs before it applies, with both popularities. */
console.log('before the popularity floor (' + floor + '):');
console.table(
  [...pairs.values()]
    .filter((p) => seedSet.has(p.dir) || seedSet.has(p.other))
    .sort((x, y) => y.films.size - x.films.size)
    .slice(0, 20)
    .map((p) => ({ pair: who(p.dir).name + ' × ' + who(p.other).name, n: p.films.size, pop: (people.get(p.dir)?.popularity || 0).toFixed(2) + ' / ' + (people.get(p.other)?.popularity || 0).toFixed(2) }))
);
/* Candidates: one side is a seed (so every shared film was crawled) and both clear the popularity floor. */
const candidates = [...pairs.values()]
  .filter((p) => seedSet.has(p.dir) || seedSet.has(p.other))
  .filter((p) => (people.get(p.dir)?.popularity || 0) >= floor && (people.get(p.other)?.popularity || 0) >= floor)
  .map((p) => ({ a: who(p.dir), b: who(p.other), roles: ['Director', roleOf(p)], films: [...p.films.values()].sort((x, y) => x[0] - y[0]) }));

/* Rank every window the page offers; keep the top PER_WINDOW pairs of each (union), and each window's size.
   The page re-ranks from the stored film years, so any window works without TMDB calls. */
const thisYear = new Date().getFullYear();
const keep = new Set();
const windows = {};
for (const w of connectionWindows(thisYear)) {
  const all = rankWindow(candidates, w);
  windows[w.id] = all.length;
  all.slice(0, PER_WINDOW).forEach((p) => keep.add(p.a.id + '-' + p.b.id));
}
const stored = candidates.filter((p) => keep.has(p.a.id + '-' + p.b.id));
const ranked = rankWindow(stored, connectionWindows(thisYear)[0], { limit: 8 });

/* ---------- featured pairs ---------- */
const featured = FEATURED.map((f) => {
  const p = pairs.get(Math.min(f.a.id, f.b.id) + '-' + Math.max(f.a.id, f.b.id));
  if (!p) {
    console.warn('no shared films found for', f.a.name, '+', f.b.name);
    return { a: f.a, b: f.b, roles: [], count: 0, first: null, last: null };
  }
  const other = roleOf(p);
  const roles = [f.a.id === p.dir ? 'Director' : other, f.b.id === p.dir ? 'Director' : other];
  const { count, first, last } = summary(p);
  return { a: f.a, b: f.b, roles, count, first, last };
});

const out = {
  generatedAt: new Date().toISOString().slice(0, 10),
  method: { minVotes: MIN_VOTES, minPopularity: floor, seeds: seeds.length, films: films.size, minRows: MIN_ROWS },
  featured,
  /* qualifying pairs per window (2+ shared films in the window); the page hides windows below minRows */
  windows,
  /* pairs: films are [year, collectionId or 0], oldest first */
  pairs: stored,
};
/* Pretty, but with each [year, collection] pair on one line so the file stays small. */
writeFileSync(OUT, JSON.stringify(out, null, 1).replace(/\[\s+(-?\d+),\s+(-?\d+)\s+\]/g, '[$1,$2]') + '\n');
console.log('TMDB calls:', calls);
console.log('featured:', featured.map((f) => f.a.name + ' + ' + f.b.name + ' = ' + f.count).join('; '));
console.log('pairs per window:', JSON.stringify(windows));
console.log('stored pairs:', stored.length);
console.table(ranked.map((r) => ({ rank: r.rank, pair: r.a.name + ' × ' + r.b.name, roles: r.roles.join(' + '), n: r.projects, years: r.first + '–' + r.last })));
console.log('wrote', OUT);
