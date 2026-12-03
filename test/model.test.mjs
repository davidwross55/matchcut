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
  const as = (id, name) => [id, name, null, 'as Someone'];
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
  const row = (rows, key) => rows.find((r) => r.key === key);

  const rows = closestCollaborators(prof, all);
  // Ann: saga + m4 + m5 = 3 projects. Long: 2 projects over 10y. Mid: 2 over 5y. Burst: 2 over 6y (saga 2000 → m5 2006).
  // Telly: 2 with TV. Saga Only: 3 films but 1 project -> not qualified.
  assert.deepEqual(rows.map((r) => [r.key, r.n]), [['dir', 1], ['dp', 1], ['cast', 4]], 'director, cinematographer, four co-stars; no music row');
  const cast = row(rows, 'cast');
  assert.equal(cast.label, 'Co-star');
  assert.deepEqual(cast.people.map((p) => p.name), ['Ann', 'Long', 'Burst', 'Mid'], 'ranked by projects, then span of years; top 4');
  assert.deepEqual([cast.people[0].projects, cast.people[0].first, cast.people[0].last], [3, 2000, 2006]);
  assert.ok(!rows.flatMap((r) => r.people).some((p) => p.name === 'Saga Only'), 'one franchise is one project');

  const dirs = row(rows, 'dir');
  assert.equal(dirs.label, 'Director');
  assert.deepEqual(dirs.people.map((p) => [p.name, p.projects]), [['Dee', 2]], 'top 1 director; saga counts once');
  assert.equal(row(rows, 'dp').people[0].name, 'Cam', 'DP qualifies with the TV show visible');
  assert.equal(row(rows, 'mu'), undefined, 'music row removed');

  const rowsNoTv = closestCollaborators(prof, noTv);
  assert.deepEqual(row(rowsNoTv, 'dp').people, [], 'hiding TV drops a collaborator who needed it to reach 2; the empty slot row is still returned');
  assert.ok(!row(rowsNoTv, 'cast').people.some((p) => p.name === 'Telly'));

  const dirProf = indexProfile({ id: 100, name: 'Root', dept: 'Directing', photo: null, works });
  assert.equal(row(closestCollaborators(dirProf, all), 'cast').label, 'Starring', 'non-actor root labels the cast row Starring');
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
