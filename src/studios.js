/*
 * Notable production companies for the "Produced by" lane.
 * Ids were resolved with TMDB /search/company (Dec 2026), not guessed. Each studio lists its
 * main entity plus earlier names (e.g. Fox Searchlight -> Searchlight). Regional arms are left out.
 * To tune: check the console log on profile load for films with no match, then add ids here.
 */
export const STUDIOS = {
  A24: [41077, 293354],
  Neon: [90733],
  'Focus Features': [10146, 11267],
  'Searchlight Pictures': [127929, 43], // + Fox Searchlight Pictures
  '20th Century Studios': [127928, 25], // + 20th Century Fox
  'Sony Pictures / Columbia': [5, 34], // Columbia Pictures, Sony Pictures
  'Warner Bros.': [174, 17], // Warner Bros. Pictures, Warner Bros. Entertainment
  Universal: [33], // Universal Pictures
  Paramount: [4], // Paramount Pictures
  'Walt Disney': [2, 3166, 6125], // Walt Disney Pictures, Walt Disney Productions, Walt Disney Animation Studios
  Miramax: [14],
  Lionsgate: [1632, 35], // + Lions Gate Films
  Annapurna: [13184], // Annapurna Pictures (US)
  Blumhouse: [3172], // Blumhouse Productions
  'Plan B': [81], // Plan B Entertainment
  Legendary: [923], // Legendary Pictures
  Amblin: [56, 121685], // Amblin Entertainment, Amblin Partners
  'Working Title': [10163],
  Participant: [6735],
  Netflix: [178464],
  'Amazon MGM': [210099, 20580], // Amazon MGM Studios, Amazon Studios
  Apple: [194232], // Apple Studios
  HBO: [3268, 7429], // HBO, HBO Films
};

const NOTABLE = new Set(Object.values(STUDIOS).flat());
const GROUP = new Map(Object.entries(STUDIOS).flatMap(([name, ids]) => ids.map((id) => [id, name])));

/* The allowlist entry a company id belongs to (e.g. both A24 ids -> 'A24'), or the id itself. */
export const studioGroup = (id) => GROUP.get(id) ?? id;

/* The first company in TMDB's order that is on the allowlist, or null. Shown with TMDB's own name. */
export function pickStudio(companies) {
  return (companies || []).find((c) => NOTABLE.has(c.id)) || null;
}
