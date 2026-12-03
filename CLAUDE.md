# Match Cut

A browser app for following one person's career film by film. A horizontal contact-sheet timeline shows their works, with lanes for co-stars, directors, writers, camera, music and producing studio. Hover a face to see their other films with this person; click it to open their page, which adds to a breadcrumb trail.

## Commands
- `npm run dev`: Vite dev server
- `npm run build` / `npm run preview`
- `npm test`: runs `test/model.test.mjs` and `test/proxy.test.mjs` (plain `node:assert`, no test framework; the proxy test stubs `fetch`)

Without `VITE_TMDB_TOKEN` in `.env`, the app runs in **demo mode** using hand-entered sample data (`src/mock.js`, Robert Pattinson and Elizabeth Debicki only).

## Architecture
| File | Role |
|---|---|
| `src/config.js` | Env (`TOKEN`, `BASE`, `DEMO`) and `RULES`, the tunable filtering knobs |
| `src/tmdb.js` | `fetch` wrapper with a promise cache; Bearer header for `eyJ…` tokens, `api_key` param otherwise |
| `src/data.js` | Facade: picks TMDB or mock; per-session profile cache |
| `src/model.js` | Pure data shaping: credit selection, lane picking, seasons, `indexProfile` |
| `src/grid.js` | DOM rendering of the timeline, hover/highlight, card, overview minimap |
| `src/main.js` | Hash router (`#/`, `#/p/:id`), landing, profile page, trail, type-visibility state |
| `src/mock.js` | Demo data in the same profile shape as `buildProfile` returns |
| `src/studios.js` | Allowlist of notable production companies (TMDB ids) and `pickStudio` |
| `api/tmdb.js` | Vercel Function: allowlisted GET proxy to TMDB, adds server-only `TMDB_TOKEN` |
| `vercel.json` | Only the rewrite `/api/tmdb/:path*` → `/api/tmdb?path=:path*` |

## Design decisions (keep these unless asked to change them)

### Stack
- **Vanilla JS + Vite, no framework, no runtime deps.** DOM is built with a small `el(tag, cls, txt)` helper and re-rendered wholesale (`replaceChildren`). Don't add React or other libraries without asking.
- **Hash routing** (`#/p/<tmdbPersonId>`), so it works with static hosting.
- `model.js` stays **DOM-free and testable in Node**. Inject network calls through `fetchers`, not by importing `tmdb.js`.

### Data and filtering (`model.js`, `RULES`)
- Which credits count depends on the person's `known_for_department`: actors get cast credits; other departments get crew credits for that department's key jobs (`DEPT_JOBS`).
- Noise filters:
  - Drop "Self"/"Himself"/"archive footage" roles.
  - Drop talk, news and reality TV (genres 10767/10763/10764).
  - TV needs at least `minEpisodesTv` episodes.
  - Films under `minVotesFilm` votes are **kept and flagged `minor: true`**, not dropped. They are fetched up front, so the Minor key chip can show them without refetching. Note that unreleased films usually land here because they have few votes yet.
  - Caps: `maxWorks` regular works and `maxMinor` minor films, the most-voted of each. The two caps are separate, so minor films never crowd out real ones.
- Work IDs are prefixed (`m123` film, `t123` TV) because TMDB movie and TV IDs collide.
- **Lanes per work:**
  - `cast`: the first `castPool` (30) billed cast, root excluded, sorted by TMDB popularity, top `castExpanded` (15) kept. The grid shows `visibleCast(cast, expanded)`, the first `castCollapsed` (3) when collapsed. It's a prefix of the same list, so expanding never reorders anyone.
  - `dir`: up to 2.
  - `wri`: up to 3.
  - `dp` and `mu`: 1 each.
  - The root person is always excluded.
- `ppl` on each work is the wider list (all cast plus key crew), used for "worked together" counts. The visible lanes are only a subset of it.
- TV is shown **per season** (one column each, via `/credit/:id`) and falls back to a single "Series" column. Lanes appear only on the first season column.
- **One request per work:** `/movie/{id}?append_to_response=credits` and `/tv/{id}?append_to_response=aggregate_credits`. Each work carries `collection` (`{id, name}` or null; TV never has one) and `companies` (`[{id, name}]`).
- **Collaborations count projects, not films.** `projectKey(work)` is `"c" + collection.id` for a franchise film, otherwise the work id. `projectsWith(profile, pid, vis)` groups a person's shared works into projects. It drives the count badge, the hover card ("N projects together", with franchises on one line, e.g. "Twilight · 5 films") and the status line. Collection names are shown without the trailing " Collection".
- Dates are **decimal years** (`decYear`) for ordering and spacing.
- Fetching runs in a bounded pool (`RULES.concurrency`). **A failed work is skipped silently** so one bad request doesn't sink the page.

### Timeline UI (`grid.js`)
- The sticky label column (96px, `LAB_W`) holds only text labels. The films row is labelled "Project", styled like the lane labels; the root avatar now lives in the hero. Labels at 11px uppercase: "Produced by" (92px) already wraps at 96px, and "Cinematography" would need 119px, so the column was not narrowed.
- Fixed column width (176px). Empty years become narrow gap columns, capped at 8 per gap.
- **The key is the filter.** A row of `aria-pressed` chips sits directly above the minimap: "Film (n)" (purple, on), "TV (n)" (teal, off by default) and "Minor (n)" (gray `--minor`, off).
  - Each chip toggles that type's visibility. `typeOf(work)` in `grid.js` returns `film`, `tv` or `minor`, and minor columns and minimap blocks are drawn gray.
  - There are no header toggles, and no separate "N hidden" note: the counts live in the chips.
  - With every type off, the grid shows a "Nothing to show" status.
- The cast lane is labelled "Co-stars" ("Starring" for non-actor roots). Under the label, a "Show more" / "Show fewer" text button (`aria-expanded`) toggles every column between 3 and 15. The state is `state.castExpanded` and persists across profile navigation. The button appears only when some column has more than 3 co-stars. (Collapsed was 5 for one round; 5 felt overwhelming, so it went back to 3.)
- Crew lanes (Camera, Music) are **always on** and drawn as square avatars. People avatars are round.
- **Repeat collaborators** (2+ shared projects) get a purple ring whose stroke grows with the count (`--ring-2`, `--ring-3`, `--ring-4` in `:root`: 2px, 3.5px and 5px for 4+). A count badge sits bottom-right. The hover outline is white and sits outside the ring (`outline-offset` follows `--ring-w`), so they never look like a collaborator ring.
- Missing images fall back to initials on a tint chosen by a deterministic hash of the name.
- **Breadcrumb trail** records the path of people you've opened. The "Shared with / Other bridges" chip, the bridge-person dotted outline and the shared-film poster outline were removed (round 3). Don't reintroduce them without asking.
- **Profile hero** sits at the left of the top bar, with the strip to its right; they stack below 900px. Built by `hero()` in `grid.js`, rendered once per profile.
  - It shows a portrait (rounded rectangle, 3:4, 150px wide, TMDB `h632`, initials on a tint as fallback), the name and at most four facts:
    - Age, or "Lived 1951–2023 (72)" if a deathday exists (`lifeSpan`).
    - Projects: `projectCount` over **all** loaded works, including TV and minor, ignoring the key.
    - Active since: the first credit year.
    - Primary role: TMDB `known_for_department`.
  - No biography. A fact with no data is not rendered: no "Unknown" placeholders.
- **Closest collaborators strip** sits in the top bar, to the right of the hero. It is a fixed 3×2 grid, and `closestCollaborators` returns its 6 slots in column order:
  - Column 1's two roles depend on the root (`sideRoles(dept)`):
    - Actor or any other root: Director, then Cinematographer.
    - Directing root: Cinematographer, then Composer.
    - Camera root: Director, then Editor.
  - In column 1, a filled slot moves up past an empty one.
  - Columns 2 and 3 hold the top four cast members, two per column.
  - **Editors** (job "Editor") are in `KEY_JOBS`, so they're indexed in `byPerson`, but they have **no grid lane** by design.
  - Each tile shows a small muted role label above the name: Director, Cinematographer, Composer or Editor, and for cast "Actress" if TMDB gender is 1, otherwise "Actor". Below the name: "3 projects · 2008–2012". Gender travels as the 5th element of each `ppl` tuple into `profile.people`.
  - A person qualifies with 2+ distinct projects in that role. Ranking is by project count, then by span of years.
  - An empty slot keeps its space, so the grid never collapses. The whole strip hides only when every slot is empty.
  - The strip respects type visibility. Ranking is per role in `rankRole`. Franchise collapse matters here: Nolan's top composer is David Julyan (5 projects), not Hans Zimmer (4), because the Dark Knight trilogy counts once.
  - Hovering a tile rings every appearance of that person in the grid **and outlines the poster of every work they're in** (`.po.lit`). The poster outline is needed because editors have no lane; it applies to all tiles for consistency. Nothing dims. Clicking opens the profile. Hover changes only colours, never size, so the layout never shifts.
- **"Produced by" lane** is always the last lane. It shows one text chip per work (no logo yet): the first company in TMDB's `production_companies` order that is on the allowlist in `src/studios.js`. If none matches, the cell stays empty.
  - The allowlist ids were resolved via `/search/company`. Never guess ids; look them up.
  - On each profile load, the console logs how many films have no match and what TMDB listed for them, to help tune the list. Demo data has no companies, so the lane is hidden in demo mode.
- The overview minimap is a draggable viewport over the full timeline.
- **Hover is low-noise:**
  - Hovering a person (in the grid or the strip) shows the card and a white ring on their appearances in *other* works. Nothing dims or fades.
  - Only hovering a film's poster/title block dims the other columns: people, headers and studio chips, via `[data-wid]`.
- A `state.token` counter cancels stale async renders when navigating.

### Visual style
- Dark theme only, using CSS custom properties in `:root` (`styles.css`).
- System font stack.
- Dense, contact-sheet aesthetic.

### TMDB obligations and security
- Keep the TMDB attribution footer. **TODO:** add TMDB's official logo per their guidelines.
- **Production uses the proxy:** `VITE_TMDB_BASE=/api/tmdb`, and `TMDB_TOKEN` is a server env var. With no browser token, `tmdb.js` sends no auth, and `DEMO` is off because a base is set.
- `VITE_TMDB_TOKEN` is for local dev only. Any `VITE_` var is inlined into the bundle, so never set it on Vercel. Deploy steps are in `README.md`.
- **Proxy format:**
  - It is one function plus a rewrite, deliberately. Vercel documents that pattern; catch-all `api/.../[...path].js` files are not documented outside Next.js.
  - The handler is a web-standard `export function GET(request)`. It reads `path` from the rewrite's query, or falls back to the URL pathname.
  - Allowlisted prefixes are `person/`, `movie/`, `tv/`, `search/person`, `search/company`, `credit/` and `collection/`. Every path segment must match `[A-Za-z0-9_-]+`. Any other path is a 404.
  - A client `api_key` is dropped. 2xx responses get `public, s-maxage=86400, stale-while-revalidate`; errors get `no-store`.
- Never commit `.env`. `.vercelignore` keeps it out of CLI uploads, because the CLI doesn't read `.gitignore`.

## Decisions and rejected ideas

### Decided
- **Names are always visible.** A compact mode was rejected as too abstract.
- **People are shown by their faces by default.** Crew without photos get rounded squares.
  - *Code currently differs:* `grid.js` draws every crew-lane avatar as a rounded square (`.av.sq`), photo or not.
- **Titles wrap and are never rotated.**
- **Films always show.** Relevance only decides which co-stars appear.
  - Partly implemented: low-vote films are kept as Minor, but that chip is off by default. Both caps (`maxWorks`, `maxMinor`) can still drop films from very long careers.

### Rejected (don't propose again)
- **Star icons for repeat collaborators.** They clash with Letterboxd's rating stars. Use the existing pips instead.
- **Visual markers for "pivot" films.**

### Parked for later (not now, but not ruled out)
- A **"rising" score** combining TMDB popularity with Wikipedia pageviews.
- The **path-finding quiz**.
- A **ratings layer**.
- **Community features.**

## Known gaps
- Not yet verified against live TMDB responses.
- Demo data was entered by hand from memory and may be inaccurate.
- Tests cover only the pure model code (`selectCredits`, `indexProfile`, projects, strip ranking, `pickStudio`, `lifeSpan`, `projectCount`, strip slots per root type, co-star prefix). There are no DOM tests; UI checks so far were manual headless-Chrome runs.
