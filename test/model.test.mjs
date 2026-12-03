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
assert.ok(!ids.includes('m4'), 'drops low-vote film');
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
