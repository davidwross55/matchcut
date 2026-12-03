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
  castShown: 3,
  concurrency: 6,
};
