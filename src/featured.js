/*
 * Homepage picks, edited by hand. Person ids were resolved once with TMDB /search/person (Dec 2026); don't guess them.
 * Counts for the featured pairs are not stored here: scripts/build-top-connections.mjs computes them from TMDB
 * credits and writes them to src/topConnections.json.
 */

/* Homepage tagline, between the title and the search. */
export const TAGLINE = 'Follow the people who keep making movies together.';

/* "Try" quick picks: a mix of seasoned names (vet) and rising ones (rising). */
export const TRY = [
  { id: 1032, name: 'Martin Scorsese', tier: 'vet' },
  { id: 5064, name: 'Meryl Streep', tier: 'vet' },
  { id: 45400, name: 'Greta Gerwig', tier: 'vet' },
  { id: 505710, name: 'Zendaya', tier: 'rising' },
  { id: 5292, name: 'Denzel Washington', tier: 'vet' },
  { id: 2326151, name: 'Paul Mescal', tier: 'rising' },
  { id: 2195140, name: 'Ayo Edebiri', tier: 'rising' },
  { id: 1056121, name: 'Ryan Coogler', tier: 'rising' },
];

/* Featured connections, in display order ("A × B"). */
export const FEATURED = [
  { a: { id: 17881, name: 'Jason Schwartzman' }, b: { id: 5655, name: 'Wes Anderson' } },
  { a: { id: 1032, name: 'Martin Scorsese' }, b: { id: 3661, name: 'Thelma Schoonmaker' } },
  { a: { id: 510, name: 'Tim Burton' }, b: { id: 85, name: 'Johnny Depp' } },
];
