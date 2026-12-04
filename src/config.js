const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};

export const APP_NAME = 'Match Cut';
export const TOKEN = env.VITE_TMDB_TOKEN || '';
export const BASE = env.VITE_TMDB_BASE || 'https://api.themoviedb.org/3';
export const IMG = 'https://image.tmdb.org/t/p/';
export const DEMO = !TOKEN && !env.VITE_TMDB_BASE;

export const RULES = {
  minVotesFilm: 10,
  minEpisodesTv: 3,
  maxWorks: 100,
  maxMinor: 40, // most-voted films below minVotesFilm, fetched up front for the Minor key chip
  castPool: 30, // first N billed cast (root excluded) considered for the Co-stars lane
  castExpanded: 15, // lane keeps the top N of the pool by TMDB popularity...
  castCollapsed: 3, // ...and the collapsed view shows the first N of that same list (a prefix, so nobody reorders)
  concurrency: 6,
  /* projects together needed for a click to open the shared-projects drawer; below it, a click opens the profile */
  minTogetherForDrawer: 2,
  /* homepage Top connections: both people need at least this TMDB popularity (scripts/build-top-connections.mjs) */
  topConnectionsMinPopularity: 1.5,
};
