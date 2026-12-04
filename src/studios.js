/*
 * "Produced by" lane. Every id here was resolved with TMDB /search/company or read from TMDB's own
 * production_companies responses (Dec 2026), never guessed.
 *
 * Each entry is a display label with the TMDB company ids that show under it (main entity plus earlier names) and,
 * for labels owned by a bigger studio, its parent. The chip shows the label and counts by the label; `parent` is
 * informational for now (e.g. Pixar is a Disney label but displays and counts as Pixar).
 *
 * Personal production banners (American Empirical, Syncopy, Sikelia, Appian Way, Indian Paintbrush, Playtone…)
 * are deliberately NOT listed: when a film also has a studio, the studio should win. Without one, the fallback
 * in pickStudio still shows the banner.
 *
 * To tune: the console logs films whose producer came from the fallback (no allowlisted company) on each profile load.
 */
export const STUDIOS = {
  A24: { ids: [41077, 293354] },
  Neon: { ids: [90733] },
  Pixar: { ids: [3], parent: 'Disney' },
  'Marvel Studios': { ids: [420, 7505], parent: 'Disney' }, // + Marvel Entertainment
  Lucasfilm: { ids: [1], parent: 'Disney' },
  'Walt Disney': { ids: [2, 3166, 6125], parent: 'Disney' }, // Pictures, Productions, Animation Studios
  'Touchstone Pictures': { ids: [9195], parent: 'Disney' },
  'Searchlight Pictures': { ids: [127929, 43], parent: 'Disney' }, // + Fox Searchlight Pictures
  '20th Century Studios': { ids: [127928, 25], parent: 'Disney' }, // + 20th Century Fox
  'Fox 2000 Pictures': { ids: [711], parent: 'Disney' },
  'Focus Features': { ids: [10146, 11267], parent: 'Universal' },
  Illumination: { ids: [6704], parent: 'Universal' },
  'DreamWorks Animation': { ids: [521], parent: 'Universal' },
  Universal: { ids: [33] }, // Universal Pictures
  'New Line Cinema': { ids: [12], parent: 'Warner Bros.' },
  'Castle Rock': { ids: [97], parent: 'Warner Bros.' },
  'DC Studios': { ids: [184898, 9993], parent: 'Warner Bros.' }, // + DC Entertainment
  'Warner Bros.': { ids: [174, 17] }, // Pictures, Entertainment
  HBO: { ids: [3268, 7429], parent: 'Warner Bros.' }, // HBO, HBO Films
  'Sony Pictures / Columbia': { ids: [5, 34] }, // Columbia Pictures, Sony Pictures
  'TriStar Pictures': { ids: [559], parent: 'Sony' },
  Paramount: { ids: [4] }, // Paramount Pictures
  'Amazon MGM': { ids: [210099, 20580, 21] }, // Amazon MGM Studios, Amazon Studios, Metro-Goldwyn-Mayer
  'United Artists': { ids: [60] },
  'Orion Pictures': { ids: [41] },
  Lionsgate: { ids: [1632, 35] }, // + Lions Gate Films
  'Summit Entertainment': { ids: [491], parent: 'Lionsgate' },
  Miramax: { ids: [14] },
  'The Weinstein Company': { ids: [308] },
  'DreamWorks Pictures': { ids: [7] },
  Amblin: { ids: [56, 121685] }, // Amblin Entertainment, Amblin Partners
  Legendary: { ids: [923] }, // Legendary Pictures
  'Village Roadshow': { ids: [79] },
  'Regency Enterprises': { ids: [508] },
  Annapurna: { ids: [13184] }, // Annapurna Pictures (US)
  Blumhouse: { ids: [3172] }, // Blumhouse Productions
  'Plan B': { ids: [81] }, // Plan B Entertainment
  'Working Title': { ids: [10163] },
  Participant: { ids: [6735] },
  'Studio Ghibli': { ids: [10342] },
  StudioCanal: { ids: [694] },
  Pathé: { ids: [7981] },
  Film4: { ids: [6705] },
  Netflix: { ids: [178464] },
  Apple: { ids: [194232] }, // Apple Studios
};

const LABEL = new Map(Object.entries(STUDIOS).flatMap(([label, s]) => s.ids.map((id) => [id, label])));

/* The allowlist label a company id belongs to, or null. */
export const studioLabel = (id) => LABEL.get(id) || null;

/*
 * One producer per film: (1) the first allowlisted company in TMDB's order, shown by its label;
 * (2) else the first company with a TMDB logo; (3) else the first company. Null only when TMDB lists none.
 * Returns { id, name, listed }.
 */
export function pickStudio(companies) {
  const list = companies || [];
  const hit = list.find((c) => LABEL.has(c.id));
  if (hit) return { id: hit.id, name: LABEL.get(hit.id), listed: true };
  const c = list.find((x) => x.logo) || list[0];
  return c ? { id: c.id, name: c.name, listed: false } : null;
}
