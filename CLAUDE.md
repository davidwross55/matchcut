# Match Cut

A browser app for following one person's career film by film. A horizontal contact-sheet timeline shows their works, with lanes for co-stars, directors, writers, camera, music and producing studio. Click a collaborator to open a drawer of your shared projects; click anyone else to open their page, which adds to a breadcrumb trail.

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
| `src/grid.js` | DOM rendering of the hero, strip, key, timeline, overview minimap and the shared-projects drawer |
| `src/main.js` | Hash router (`#/`, `#/p/:id`), landing, profile page, trail, type-visibility state |
| `src/mock.js` | Demo data in the same profile shape as `buildProfile` returns |
| `src/studios.js` | Allowlist of notable production companies (TMDB ids) and `pickStudio` |
| `public/tmdb-logo.svg` | TMDB's official short logo (from themoviedb.org/about/logos-attribution), used in the footer |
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
- **One request per work:** `/movie/{id}?append_to_response=credits` and `/tv/{id}?append_to_response=aggregate_credits`. Each work carries `collection` (`{id, name}` or null; TV never has one), `companies` (`[{id, name}]`), and `pop` / `votes` (TMDB popularity and vote_count from the details response, falling back to combined_credits) for the Popularity order.
- **Collaborations count projects, not films.** `projectKey(work)` is `"c" + collection.id` for a franchise film, otherwise the work id. `projectsWith(profile, pid, vis)` groups a person's shared works into projects. It drives the count badge, the strip counts and the drawer rows (franchises on one row, e.g. "Twilight" with "Film · 2008–2012 · 5 films"). Collection names are shown without the trailing " Collection".
- Dates are **decimal years** (`decYear`) for ordering and spacing.
- Fetching runs in a bounded pool (`RULES.concurrency`). **A failed work is skipped silently** so one bad request doesn't sink the page.

### Timeline UI (`grid.js`)
- **Grid system (design direction, Dec 2026): base unit 220px.** The sticky label column (`LAB_W`), the hero portrait panel and every film column (`COL_W`) are 220px, so the hero's vertical lines land on film column lines (x = 220, 660, 880 inside the frame). Verify with a measurement at 1440px after layout changes.
  - Columns are uniform. **No spacer columns for empty years.**
- **Order** (key band, right side): a two-segment toggle, Chronological (default) or Popularity. `state.order`, mirrored in the hash as `#/p/<id>?order=pop` (default omitted) and carried by profile links. Changing it uses `history.replaceState`, so it doesn't reload the page or lose the pin.
  - Chronological: every column shows its year: `--muted` on the first film of a year, `--dim` on later films in the same year (so a scrolled timeline never starts unlabelled).
  - Popularity: columns sorted by `popularityScores` (model.js): project score desc (a franchise ranks by its most popular film, so its films stay adjacent), then the film's own score, then date. Score = TMDB `popularity`, or `vote_count` when missing. The year row shows "#1 · 2022" on every column; overview ticks show "#1".
  - Every grid cell draws only its **right** border and each row its **top** border, so each line is drawn once and the label column's line matches the portrait panel's right edge (a left-border scheme is 1px off).
  - Lane labels: Project, Co-stars, Directed by, Written by, Cinematography, Music by, Produced by.
- **The key is the filter.** A row of `aria-pressed` chips sits in the key band, above the overview: "Film n" (purple) and "TV n" (teal) are on by default, "Minor n" (gray) is off. Pressed = 1px border in the type colour and a filled square; off = `--chip-off` border and an outlined square. The ring legend ("Together in" 2 / 3 / 4+) was removed; the right side is the Order toggle.
  - Each chip toggles that type's visibility. `typeOf(work)` in `grid.js` returns `film`, `tv` or `minor`, and minor columns and minimap blocks are drawn gray.
  - There are no header toggles, and no separate "N hidden" note: the counts live in the chips.
  - With every type off, the grid shows a "Nothing to show" status.
- The cast lane is labelled "Co-stars" ("Starring" for non-actor roots). Under the label, a "Show more" / "Show fewer" text button (`aria-expanded`) toggles every column between 3 and 15. The state is `state.castExpanded` and persists across profile navigation. The button appears only when some column has more than 3 co-stars. (Collapsed was 5 for one round; 5 felt overwhelming, so it went back to 3.)
- Crew lanes (Cinematography, Music) are **always on**. All headshots are round (44px), crew included; the square-avatar variant was dropped with the design direction because only headshots and count badges may be round.
- Co-star cells show the character ("as …") under the name in mono. Placeholder "Actor" roles show nothing.
- **Repeat collaborators** (2+ shared projects) get the purple ring everywhere their face appears (lanes, hero tiles, drawer): `.av.rep { box-shadow: 0 0 0 2px var(--bg), 0 0 0 3.5px var(--film) !important }`, plus the count badge (`ring()` in grid.js). Same ring pinned or not; single-project people get neither. A franchise counts once, so e.g. Kristen Stewart has no ring on Pattinson's Twilight films.
- Missing images fall back to initials on the gray `--face-bg` gradient. The tinted variant (hash of the name) is behind `COLOR_FACES` in `grid.js`, off by default. Poster placeholders follow the same flag.
- **Breadcrumb trail** records the path of people you've opened. The "Shared with / Other bridges" chip, the bridge-person dotted outline and the shared-film poster outline were removed (round 3). Don't reintroduce them without asking.
- **Profile hero** is a fixed 400px band, columns 220 | 440 | rest. Built by `hero(profile, strip)` in `grid.js`, rendered once per profile; `draw()` fills the strip's tiles.
  - Portrait panel: TMDB `h632` full-bleed (`object-fit: cover`), fallback `--face-bg` plus initials bottom-left.
  - Middle: the name at 72px (stepped down in 6px steps until it fits the 244px name area), then a ruled 2x2 of at most four facts (label in League Gothic, value in mono 18px). Missing facts leave their cell empty; the four facts are:
    - Age, or "Lived 1951–2023 (72)" if a deathday exists (`lifeSpan`).
    - Projects: `projectCount` over **all** loaded works, including TV and minor, ignoring the key.
    - Active since: the first credit year.
    - Primary role: TMDB `known_for_department`.
  - No biography. A fact with no data is not rendered: no "Unknown" placeholders.
- **Closest collaborators strip** is the hero's third column: a 50px "Closest collaborators" header, then CREW (220px, 2 stacked tiles = slots 0-1) and CAST (2x2, filled column-first = slots 2-5), each under a 40px sub-header, with two 155px tile rows. 50 + 40 + 155 puts the tile line at y = 244, matching the name/stats line. `closestCollaborators` returns its 6 slots in column order:
  - Column 1's two roles depend on the root (`sideRoles(dept)`):
    - Actor or any other root: Director, then Cinematographer.
    - Directing root: Cinematographer, then Composer.
    - Camera root: Director, then Editor.
  - In column 1, a filled slot moves up past an empty one.
  - Columns 2 and 3 hold the top four cast members, two per column.
  - **Editors** (job "Editor") are in `KEY_JOBS`, so they're indexed in `byPerson`, but they have **no grid lane** by design.
  - Each tile: 44px round headshot, then a role label (League Gothic): Director, Cinematographer, Composer or Editor, and for cast "Actress" if TMDB gender is 1, otherwise "Actor". Name in Inter Tight 19px, then mono "3 · 2008–2012" (projects together · years; the full wording is in the tile's `aria-label`). Gender travels as the 5th element of each `ppl` tuple into `profile.people`.
  - An empty slot shows a dashed circle, "No first/second… match" and "Needs 2+ projects together". An empty crew slot is labelled with the missing role.
  - A person qualifies with 2+ distinct projects in that role. Ranking is by project count, then by span of years.
  - An empty slot keeps its space, so the grid never collapses. The strip is part of the fixed hero, so it never hides; with no matches every tile shows the empty state.
  - The strip respects type visibility. Ranking is per role in `rankRole`. Franchise collapse matters here: Nolan's top composer is David Julyan (5 projects), not Hans Zimmer (4), because the Dark Knight trilogy counts once.
  - Tiles are `aria-pressed` buttons. Clicking one pins that person and opens the drawer (see below); the profile is reached only from the drawer's footer.
- **"Produced by" lane** is always the last lane. It shows one text chip per work (no logo yet): the first company in TMDB's `production_companies` order that is on the allowlist in `src/studios.js`. If none matches, the cell stays empty.
  - Each chip shows a count in `--film` mono: distinct projects across the **whole** profile (not the filtered view) from that studio's allowlist entry (`studioCounts` in model.js, `studioGroup` in studios.js, so both A24 ids count together).
  - The allowlist ids were resolved via `/search/company`. Never guess ids; look them up.
  - On each profile load, the console logs how many films have no match and what TMDB listed for them, to help tune the list. Demo data has no companies, so the lane is hidden in demo mode.
- **Bands, top to bottom:** nav (wordmark + search), breadcrumb ("Home / … / current"), hero, "Career timeline" with the visible year range, key, overview (220px "Overview" label cell | minimap), the timeline scroller, a status line, footer.
- The overview minimap never scrolls: everything is a percentage of its box (`.ovc` clips). One block per column (1/N of the width, block = 208/220 of its slot, coloured by type), ticks (years, or ranks in Popularity order; skipped when closer than 40px), `--film` marks under the pinned person's shared columns, and a viewport box (1px `--text`, 7% white) whose width is the number of fully visible columns (the drawer's cover is subtracted) and whose left edge tracks `scrollLeft`. Drag or click to scroll.
- **Click only, no hover effects on the timeline.** Hover brushing, hover dimming, the hover card and the hover status text were removed (addendum). Hover may only change the cursor or tint a tile/button.
  - **Click rules.** Every person row (face + name + sub line) is one button, in lanes and in the hero tiles. With `RULES.minTogetherForDrawer` (2) or more projects together it opens/switches the drawer; below that it opens the person's profile. The root is never clickable (never in a lane). Lowering the constant to 1 makes the drawer show the single shared project.
  - Person rows reserve 8px padding (taken back by a -8px side margin) so the pinned card never shifts layout. The pinned person's rows get `.pinned`: `--pin-bg` tint and an inset 1px `--film` outline, on every appearance. Names don't change colour.
- **Shared projects drawer** (`renderDrawer` in grid.js, geometry in `placeDrawer` in main.js):
  - One pin at a time (`pin = {pid, label, origin, wid}`, page-local). Clicking another tile or ringed face switches it; the same person again, the × button or Esc closes it. Focus moves to × on open and back to the tile or face on close. Navigating away (or back) closes it.
  - Position: fixed, top 0 to bottom 0 (over the nav and hero too). Left edge on the Crew/Cast line (x = 880 inside the frame), right edge on the frame's right border (the frame, not the window, on wide screens). Recomputed on resize. `--bg`, 1px `--line` left border, no shadow or backdrop.
  - Header height is measured from the nav band (`--dr-head`), so its bottom line continues the nav band's line. It holds "Shared projects", ‹ › step cells (previous/next tile in order: crew, then cast; wraps; hidden when there is nowhere to step) and the × cell, all square. The project list scrolls inside; the footer stays at the viewport bottom.
  - Person block: 64px headshot with ring and badge, role label, 30px name, mono "Together in N projects · years". One row per shared project (year ascending): 64x96 poster with a 3px type-colour bar, mono "Film · 2017", 21px title, "Robert: as …" and "Tom: as …" (first names; crew show their jobs). Footer 64px: "View {Name}'s profile" and a `--film` arrow, the only way into that profile from here.
  - All data comes from the loaded profile; no extra TMDB calls.
  - While pinned: shared columns get a 1px `--film` outline (`.colmark`, an absolutely positioned grid child spanning the column; it needs an explicit `/ span 1` end line) and the timeline scrolls so the first shared column sits right after the label column (snapped to 220px).

### Visual style (design direction: the "Match Cut design direction" canvas, boards Timeline page and Homepage)
- Dark theme only. Tokens in `:root` (`styles.css`): `--bg #0b0b0d`, `--text #f1f0ec`, `--muted #8c8b94`, `--dim #6d6c75`, `--line #2a2a31`, `--film #8f88ea` (brand), `--tv #3fae93`, `--face-bg` gray gradient.
- **Every divider is 1px solid `--line`.** Inputs and studio chips use `--line-strong` (#4a4a52) borders; those are controls, not dividers.
- **Square corners everywhere.** Only headshots and count badges are round. No shadows, no rounded cards.
- Page shell: 48px outer padding, a 1px frame left and right (max 1680px), full-bleed bands separated by 1px bottom lines (`.band`, extended to the viewport edges by `::after`).
- **Fonts** (Google Fonts, linked in `index.html`):
  - Inter Tight: display and body (names, titles, headings).
  - JetBrains Mono: data (counts, years, "as Character", sub lines, breadcrumb, footer).
  - League Gothic: **only** labels, via `.lab` (uppercase, 16px, .09em). Lane headings, stat and role labels, key chips, section labels. Never character names or body text.
- Homepage: ruled nav band (Search, Featured; "Film credits, connected"), the 220px "Match Cut" wordmark (keep it; the user loves it), a 72px "Search a name" input with square quick-pick chips, and three hardcoded "Featured connections" (ids looked up via `/search/person`), divided by a vertical line.
- Narrow screens are not designed yet. The hero and timeline scroll horizontally as a fallback.

### TMDB obligations and security
- Keep the TMDB attribution footer: the official logo (`public/tmdb-logo.svg`, links to themoviedb.org) plus "This product uses the TMDB API but is not endorsed or certified by TMDB."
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
- **People are shown by their faces by default.** All headshots are round; missing photos show initials on the gray face gradient. (Rounded squares for crew were dropped with the square-cornered design direction.)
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
- Tests cover only the pure model code (`selectCredits`, `indexProfile`, projects, strip ranking, `pickStudio`, `lifeSpan`, `projectCount`, strip slots per root type, co-star prefix, popularity scores, studio counts). There are no DOM tests; UI checks so far were manual headless-Chrome runs.
