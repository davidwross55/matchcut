import assert from 'node:assert/strict';
import { selectCredits, indexProfile } from '../src/model.js';
const combined = { cast: [
  { id: 1, media_type: 'movie', title: 'Real Film', release_date: '2010-05-01', character: 'Lead', vote_count: 500, genre_ids: [18], popularity: 5 },
  { id: 2, media_type: 'movie', title: 'Doc', release_date: '2012-01-01', character: 'Self', vote_count: 500, genre_ids: [99] },
  { id: 3, media_type: 'tv', name: 'Talk Show', first_air_date: '2011-01-01', character: 'Self', episode_count: 50, genre_ids: [10767] },
  { id: 4, media_type: 'movie', title: 'Obscure', release_date: '2013-01-01', character: 'X', vote_count: 1, genre_ids: [18] },
], crew: [] };
const out = selectCredits(combined, 'Acting');
const ids = out.map((c) => c.id);
assert.ok(ids.includes('m1'), 'keeps real film');
assert.ok(!ids.includes('m2'), 'drops Self');
assert.ok(!ids.includes('t3'), 'drops talk show');
assert.ok(ids.includes('m4'), 'keeps a low-vote film, flagged as minor');
assert.equal(out.find((c) => c.id === 'm4').minor, true);
assert.equal(out.find((c) => c.id === 'm1').minor, false, 'film above the vote floor is not minor');
{
  // minor films are capped separately and never push regular films out
  const { RULES } = await import('../src/config.js');
  const many = Array.from({ length: RULES.maxMinor + 5 }, (_, i) => ({ id: 1000 + i, media_type: 'movie', title: 'Short ' + i, release_date: '2015-01-01', character: 'X', vote_count: i % RULES.minVotesFilm }));
  const res = selectCredits({ cast: [...combined.cast, ...many], crew: [] }, 'Acting');
  assert.equal(res.filter((c) => c.minor).length, RULES.maxMinor, 'minor list capped at maxMinor');
  assert.ok(res.some((c) => c.id === 'm1'), 'regular film survives a flood of minor ones');
}
const prof = indexProfile({ id: 9, name: 'A', dept: 'Acting', photo: null, works: [
  { id: 'a', kind: 'film', title: 'A', d: 2000, lanes: { cast: [{ id: 5, name: 'P' }], dir: [], wri: [], dp: [], mu: [] }, ppl: [[5,'P',null,'Co-star']] },
  { id: 'b', kind: 'film', title: 'B', d: 2001, lanes: { cast: [{ id: 5, name: 'P' }], dir: [], wri: [], dp: [], mu: [] }, ppl: [[5,'P',null,'Co-star']] } ] });
assert.equal(new Set(prof.byPerson.get(5).map((x) => x.wid)).size, 2);
console.log('model tests passed');

/* ---------- franchise collapse: projects, not films ---------- */
import { projectKey, projectsWith, buildProfile } from '../src/model.js';

assert.equal(projectKey({ id: 'm1', collection: { id: 33514, name: 'Twilight Collection' } }), 'c33514');
assert.equal(projectKey({ id: 'm1', collection: null }), 'm1');
assert.equal(projectKey({ id: 't7' }), 't7');

{
  const film = (id, title, date, votes) => ({ id, media_type: 'movie', title, release_date: date, character: 'Edward', vote_count: votes });
  const combined = {
    cast: [
      film(10, 'Twilight', '2008-11-20', 900),
      film(11, 'New Moon', '2009-11-20', 900),
      film(12, 'Eclipse', '2010-06-30', 900),
      film(20, 'Remember Me', '2010-03-12', 900),
      { id: 30, media_type: 'tv', name: 'A Show', first_air_date: '2012-01-01', character: 'Guy', episode_count: 10, genre_ids: [18], credit_id: 'cr30' },
    ],
    crew: [],
  };
  const KS = { id: 501, name: 'Kristen Stewart', profile_path: null, character: 'Bella', popularity: 9 };
  const BROSNAN = { id: 502, name: 'Pierce Brosnan', profile_path: null, character: 'Charles', popularity: 5 };
  const twilight = { id: 33514, name: 'Twilight Collection' };
  const details = {
    10: { belongs_to_collection: twilight, production_companies: [{ id: 491, name: 'Summit Entertainment', logo_path: '/x.png' }], credits: { cast: [KS], crew: [] } },
    11: { belongs_to_collection: twilight, production_companies: [], credits: { cast: [KS], crew: [] } },
    12: { belongs_to_collection: twilight, production_companies: [], credits: { cast: [KS], crew: [] } },
    20: { belongs_to_collection: null, production_companies: [], credits: { cast: [KS, BROSNAN], crew: [] } },
  };
  const calls = [];
  const prof = await buildProfile({
    person: { id: 1, name: 'Root', known_for_department: 'Acting', profile_path: null },
    combined,
    fetchers: {
      movie: async (i) => (calls.push('movie:' + i), details[i]),
      tv: async (i) => (calls.push('tv:' + i), { production_companies: [{ id: 49, name: 'HBO' }], aggregate_credits: { cast: [{ ...KS, roles: [{ character: 'Bella' }] }], crew: [] } }),
      tvCredit: async () => ({ media: { seasons: [{ air_date: '2012-01-01', season_number: 1 }] } }),
    },
  });

  assert.equal(calls.length, 5, 'one details+credits call per work');
  const tw = prof.workById.get('m10');
  assert.deepEqual(tw.collection, { id: 33514, name: 'Twilight Collection' }, 'work carries its collection');
  assert.deepEqual(tw.companies, [{ id: 491, name: 'Summit Entertainment' }], 'companies are trimmed to id + name');
  assert.equal(prof.workById.get('m20').collection, null);
  assert.equal(prof.workById.get('t30').collection, null, 'TV has no collection');
  assert.deepEqual(prof.workById.get('t30').companies, [{ id: 49, name: 'HBO' }]);

  const all = new Set(prof.works.map((w) => w.id));
  const ks = projectsWith(prof, 501, all);
  assert.equal(ks.length, 3, 'three Twilight films + one film + one show = 3 projects');
  assert.deepEqual(ks.map((g) => g.key), ['c33514', 'm20', 't30'], 'projects ordered by first appearance');
  assert.equal(ks[0].name, 'Twilight', 'collection label drops the "Collection" suffix');
  assert.equal(ks[0].apps.length, 3);
  assert.equal(ks[0].isCollection, true);
  assert.deepEqual([ks[0].first, ks[0].last], [2008, 2010]);

  const filmsOnly = new Set(prof.works.filter((w) => w.kind !== 'tv').map((w) => w.id));
  assert.equal(projectsWith(prof, 501, filmsOnly).length, 2, 'hidden TV does not count');
  assert.equal(projectsWith(prof, 502, all).length, 1);
  assert.equal(projectsWith(prof, 999, all).length, 0, 'unknown person has no projects');
}

console.log('project tests passed');

/* ---------- closest collaborators strip ---------- */
import { closestCollaborators } from '../src/model.js';

{
  const saga = { id: 77, name: 'Saga Collection' };
  const W = (id, d, ppl, extra = {}) => ({
    id, kind: 'film', title: id, d, collection: null, companies: [], ppl,
    lanes: { cast: [], dir: [], wri: [], dp: [], mu: [] }, ...extra,
  });
  const as = (id, name) => [id, name, null, 'as Someone', id === 1 ? 1 : 2];
  const dir = (id, name) => [id, name, null, 'Director'];
  const works = [
    W('m1', 2000, [as(1, 'Ann'), as(2, 'Burst'), as(4, 'Saga Only'), as(6, 'Long'), dir(20, 'Dee')], { collection: saga }),
    W('m2', 2001, [as(1, 'Ann'), as(2, 'Burst'), as(4, 'Saga Only'), dir(20, 'Dee'), [21, 'Writer Wes', null, 'Writer']], { collection: saga }),
    W('m3', 2002, [as(1, 'Ann'), as(4, 'Saga Only'), dir(20, 'Dee'), [21, 'Writer Wes', null, 'Writer']], { collection: saga }),
    W('m4', 2005, [as(1, 'Ann'), as(3, 'Mid'), dir(22, 'Eve')]),
    W('m5', 2006, [as(1, 'Ann'), as(2, 'Burst'), dir(20, 'Dee')]),
    W('m6', 2010, [as(3, 'Mid'), as(6, 'Long'), as(8, 'Telly'), dir(22, 'Eve'), [23, 'Cam', null, 'Director of Photography']]),
    W('t9', 2012, [as(8, 'Telly'), [23, 'Cam', null, 'Director of Photography']], { kind: 'tv' }),
  ];
  const prof = indexProfile({ id: 100, name: 'Root', dept: 'Acting', photo: null, works });
  const all = new Set(works.map((w) => w.id));
  const noTv = new Set(works.filter((w) => w.kind !== 'tv').map((w) => w.id));
  const names = (slots) => slots.map((p) => (p ? p.name : null));

  const slots = closestCollaborators(prof, all);
  // Ann: saga + m4 + m5 = 3 projects. Long: 2 projects over 10y. Mid: 2 over 5y. Burst: 2 over 6y (saga 2000 → m5 2006).
  // Telly: 2 with TV. Saga Only: 3 films but 1 project -> not qualified.
  assert.deepEqual(names(slots), ['Dee', 'Cam', 'Ann', 'Long', 'Burst', 'Mid'], 'actor root: director, cinematographer, then top 4 cast by projects then span');
  assert.deepEqual(slots.slice(2).map((p) => p.label), ['Actress', 'Actor', 'Actor', 'Actor'], 'cast tiles: Actress for TMDB gender 1, otherwise Actor');
  assert.deepEqual([slots[2].projects, slots[2].first, slots[2].last], [3, 2000, 2006]);
  assert.deepEqual([slots[0].label, slots[0].projects], ['Director', 2], 'saga counts once for the director');
  assert.equal(slots[1].label, 'Cinematographer');
  assert.ok(!names(slots).includes('Saga Only'), 'one franchise is one project');

  const slotsNoTv = closestCollaborators(prof, noTv);
  assert.deepEqual(names(slotsNoTv), ['Dee', null, 'Ann', 'Long', 'Burst', 'Mid'], 'hiding TV drops the DP who needed it; the slot stays empty');
}

console.log('strip tests passed');

/* ---------- produced-by lane ---------- */
import { pickStudio } from '../src/studios.js';
assert.deepEqual(pickStudio([{ id: 491, name: 'Summit Entertainment' }, { id: 174, name: 'Warner Bros. Pictures' }, { id: 41077, name: 'A24' }]), { id: 174, name: 'Warner Bros. Pictures' }, 'first allowlisted company in TMDB order');
assert.equal(pickStudio([{ id: 491, name: 'Summit Entertainment' }]), null);
assert.equal(pickStudio(undefined), null);
console.log('studio tests passed');

/* ---------- hero facts: age and project count ---------- */
import { lifeSpan, projectCount } from '../src/model.js';
{
  const today = new Date(2026, 11, 3); // 3 Dec 2026, local time
  assert.deepEqual(lifeSpan('1986-05-13', null, today), { label: 'Age', value: '40' }, 'living, birthday already passed this year');
  assert.deepEqual(lifeSpan('1949-12-12', null, today), { label: 'Age', value: '76' }, 'living, birthday later this month');
  assert.deepEqual(lifeSpan('1980-12-03', null, today), { label: 'Age', value: '46' }, 'living, birthday today');
  assert.deepEqual(lifeSpan('1951-03-10', '2023-06-01', today), { label: 'Lived', value: '1951–2023 (72)' }, 'deceased after birthday');
  assert.deepEqual(lifeSpan('1951-09-10', '2023-06-01', today), { label: 'Lived', value: '1951–2023 (71)' }, 'deceased before birthday that year');
  assert.equal(lifeSpan(null, null, today), null, 'no birthday -> omitted');
  assert.equal(lifeSpan('', '2020-01-01', today), null, 'deathday without birthday -> omitted');
  assert.equal(lifeSpan('1970', null, today), null, 'malformed birthday -> omitted');
  assert.deepEqual(lifeSpan('1960-01-01', 'garbage', today), { label: 'Age', value: '66' }, 'malformed deathday is ignored');

  const coll = { id: 33514, name: 'Twilight Collection' };
  const works = [
    { id: 'm1', kind: 'film', collection: coll },
    { id: 'm2', kind: 'film', collection: coll },
    { id: 'm3', kind: 'film', collection: coll },
    { id: 'm4', kind: 'film', collection: null },
    { id: 'm5', kind: 'film', collection: null, minor: true },
    { id: 't6', kind: 'tv', collection: null },
    { id: 't7', kind: 'tv' },
  ];
  assert.equal(projectCount(works), 5, 'franchise counts once; minor film and both TV shows count');
  assert.equal(projectCount(works.filter((w) => w.kind === 'tv')), 2, 'TV shows are each their own project');
  assert.equal(projectCount([]), 0);
}
console.log('hero tests passed');

/* ---------- strip slots depend on the root ---------- */
import { sideRoles, pickLanes, visibleCast } from '../src/model.js';
{
  const W = (id, d, ppl) => ({ id, kind: 'film', title: id, d, collection: null, companies: [], ppl, lanes: { cast: [], dir: [], wri: [], dp: [], mu: [] } });
  const crew = (id, name, job) => [id, name, null, job, 2];
  const D = crew(20, 'Dir', 'Director');
  const P = crew(21, 'Dop', 'Director of Photography');
  const C = crew(22, 'Comp', 'Original Music Composer');
  const E = crew(23, 'Ed', 'Editor');
  const A = [30, 'Ava', null, 'as X', 1];
  const B = [31, 'Bo', null, 'as Y', 2];
  // everyone shares 2 projects with the root (m1, m2); m3 adds a third for nobody
  const base = [W('m1', 2001, [D, P, C, E, A, B]), W('m2', 2005, [D, P, C, E, A, B]), W('m3', 2009, [])];
  const slotsFor = (dept, works = base) => {
    const prof = indexProfile({ id: 100, name: 'Root', dept, photo: null, works });
    return closestCollaborators(prof, new Set(works.map((w) => w.id))).map((p) => (p ? p.label + ':' + p.name : null));
  };

  assert.deepEqual(sideRoles('Acting'), ['dir', 'dp']);
  assert.deepEqual(sideRoles('Directing'), ['dp', 'mu']);
  assert.deepEqual(sideRoles('Camera'), ['dir', 'ed']);
  assert.deepEqual(sideRoles('Writing'), ['dir', 'dp'], 'any other root uses the actor layout');
  assert.deepEqual(sideRoles(undefined), ['dir', 'dp']);

  assert.deepEqual(slotsFor('Acting'), ['Director:Dir', 'Cinematographer:Dop', 'Actress:Ava', 'Actor:Bo', null, null], 'actor root: director over cinematographer; unfilled cast slots stay null');
  assert.deepEqual(slotsFor('Directing'), ['Cinematographer:Dop', 'Composer:Comp', 'Actress:Ava', 'Actor:Bo', null, null], 'director root: cinematographer over composer');
  assert.deepEqual(slotsFor('Camera'), ['Director:Dir', 'Editor:Ed', 'Actress:Ava', 'Actor:Bo', null, null], 'cinematographer root: director over editor');
  assert.deepEqual(slotsFor('Writing'), slotsFor('Acting'));

  // missing qualifiers: drop someone to a single shared project and the next slot moves up
  const without = (row) => [W('m1', 2001, [D, P, C, E, A, B]), W('m2', 2005, [D, P, C, E, A, B].filter((x) => x !== row)), W('m3', 2009, [])];
  assert.deepEqual(slotsFor('Acting', without(D)).slice(0, 2), ['Cinematographer:Dop', null], 'actor root, no director: cinematographer moves up');
  assert.deepEqual(slotsFor('Directing', without(P)).slice(0, 2), ['Composer:Comp', null], 'director root, no cinematographer: composer moves up');
  assert.deepEqual(slotsFor('Camera', without(D)).slice(0, 2), ['Editor:Ed', null], 'cinematographer root, no director: editor moves up');
  assert.deepEqual(slotsFor('Camera', without(E)).slice(0, 2), ['Director:Dir', null], 'cinematographer root, no editor: bottom slot empty');
  const nobody = [W('m1', 2001, [D, P, C, E, A, B]), W('m2', 2005, [])];
  assert.deepEqual(slotsFor('Acting', nobody), [null, null, null, null, null, null], 'nobody qualifies: six empty slots');
  assert.ok(!slotsFor('Acting').some((s) => s && s.startsWith('Editor')), 'editors only appear for a cinematographer root');
}

/* ---------- co-stars: collapsed is always a prefix of expanded ---------- */
{
  const { RULES } = await import('../src/config.js');
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (const size of [0, 3, 5, 6, 14, 15, 16, 29, 30, 45]) {
    for (let trial = 0; trial < 5; trial++) {
      const cast = Array.from({ length: size }, (_, i) => ({ id: i + 1, name: 'P' + (i + 1), character: 'C', popularity: Math.round(rand() * 50) }));
      if (size) cast.splice(Math.floor(rand() * size), 0, { id: 999, name: 'Root', character: 'Me', popularity: 100 });
      const { lanes } = pickLanes('movie', { cast, crew: [] }, 999);
      const expanded = visibleCast(lanes.cast, true);
      const collapsed = visibleCast(lanes.cast, false);
      const ids = (l) => l.map((p) => p.id);
      assert.deepEqual(ids(collapsed), ids(expanded).slice(0, collapsed.length), `collapsed is a prefix of expanded (size ${size})`);
      assert.equal(collapsed.length, Math.min(RULES.castCollapsed, size));
      assert.equal(expanded.length, Math.min(RULES.castExpanded, size));
      assert.ok(!ids(lanes.cast).includes(999), 'root never listed');
      const pool = new Set(cast.filter((p) => p.id !== 999).slice(0, RULES.castPool).map((p) => p.id));
      assert.ok(lanes.cast.every((p) => pool.has(p.id)), 'only the first castPool billed are considered');
      const pops = lanes.cast.map((p) => cast.find((c) => c.id === p.id).popularity);
      assert.deepEqual(pops, [...pops].sort((a, b) => b - a), 'ordered by popularity');
    }
  }
}
console.log('slot and co-star tests passed');

/* ---- popularity order and studio counts (addendum) ---- */
{
  const { popularityScores, studioCounts, selectCredits: sel } = await import('../src/model.js');
  const picked = sel(combined, 'Acting').find((w) => w.id === 'm1');
  assert.equal(picked.pop, 5, 'selectCredits keeps popularity');
  const W = [
    { id: 'm1', pop: 10, votes: 1, collection: { id: 7 } },
    { id: 'm2', pop: 50, votes: 1, collection: { id: 7 } },
    { id: 'm3', pop: 30, votes: 1, collection: null },
    { id: 'm4', pop: null, votes: 900, collection: null },
  ];
  const sc = popularityScores(W);
  assert.deepEqual(sc.get('m1'), { proj: 50, own: 10 }, 'franchise film ranks by the collection best');
  assert.equal(sc.get('m2').proj, 50);
  assert.equal(sc.get('m3').proj, 30);
  assert.equal(sc.get('m4').own, 900, 'falls back to vote_count without popularity');
  const order = [...W].sort((a, b) => sc.get(b.id).proj - sc.get(a.id).proj || sc.get(b.id).own - sc.get(a.id).own).map((w) => w.id);
  assert.deepEqual(order, ['m4', 'm2', 'm1', 'm3'], 'franchise films stay adjacent');

  const A24a = { id: 41077, name: 'A24' };
  const A24b = { id: 293354, name: 'A24' };
  const counts = studioCounts([
    { id: 'm1', collection: null, studio: A24a },
    { id: 'm2', collection: null, studio: A24b },
    { id: 'm3', collection: { id: 9 }, studio: { id: 174, name: 'Warner Bros. Pictures' } },
    { id: 'm4', collection: { id: 9 }, studio: { id: 17, name: 'Warner Bros. Entertainment' } },
    { id: 'm5', collection: null, studio: null },
  ]);
  assert.equal(counts.get('A24'), 2, 'both A24 ids count as one studio');
  assert.equal(counts.get('Warner Bros.'), 1, 'a franchise counts once');
  console.log('popularity and studio count tests passed');
}

/* ---- ranked connections (drawer stepper) ---- */
{
  const { rankedConnections, indexProfile: ip } = await import('../src/model.js');
  const mk = (id, d, ppl, collection = null) => ({ id, kind: 'film', title: id, d, lanes: { cast: [], dir: [], wri: [], dp: [], mu: [] }, ppl, collection, companies: [] });
  const P = (id, name, role = 'as X') => [id, name, null, role, 2];
  const prof = ip({ id: 1, name: 'Root', works: [
    mk('m1', 2001, [P(2, 'Ann'), P(3, 'Bob'), P(4, 'Cy')]),
    mk('m2', 2005, [P(2, 'Ann'), P(3, 'Bob')]),
    mk('m3', 2010, [P(2, 'Ann'), P(4, 'Cy')]),
    mk('m4', 2020, [P(3, 'Bob'), P(5, 'Dee')], { id: 9 }),
    mk('m5', 2021, [P(5, 'Dee')], { id: 9 }),
  ] });
  const vis = new Set(['m1', 'm2', 'm3', 'm4', 'm5']);
  const r = rankedConnections(prof, vis);
  // Ann and Bob tie on 3 projects; Bob's most recent shared year (2020) beats Ann's (2010). Dee's two films are one franchise.
  assert.deepEqual(r.map((x) => x.name), ['Bob', 'Ann', 'Cy'], 'by projects, then most recent year; a franchise counts once');
  assert.deepEqual(r.map((x) => x.projects), [3, 3, 2]);
  assert.equal(r[0].last, 2020);
  console.log('ranked connections tests passed');
}
