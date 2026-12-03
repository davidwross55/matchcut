# Match Cut

Follow a career film by film: a contact-sheet timeline of one person's work, with co-stars, directors, writers, camera, music and producing studio. The key above the timeline filters Film, TV and Minor (low-vote) works. Hover a face for their other films with this person; click to open their page and keep a breadcrumb trail.

## Run it
```
cp .env.example .env     # paste your TMDB read token (starts "eyJ") after VITE_TMDB_TOKEN=
npm install
npm run dev
```
No token = demo mode (sample data for Robert Pattinson and Elizabeth Debicki).

Other scripts: `npm run build`, `npm test`.

## Notes
- Tune filtering in `src/config.js` (`RULES`): min votes, min TV episodes, co-stars shown, max works.
- A Vite env token ships to the browser. Fine for local use; before deploying, put a small proxy in front of TMDB and set `VITE_TMDB_BASE`.
- TMDB requires attribution (text is in the footer). TODO: add their official logo per their guidelines.
- Layout code: `src/grid.js`. Data shaping: `src/model.js`. API + cache: `src/tmdb.js`, `src/data.js`.
- Not yet verified against live TMDB responses; demo data is hand-entered from memory.
