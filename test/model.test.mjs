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
