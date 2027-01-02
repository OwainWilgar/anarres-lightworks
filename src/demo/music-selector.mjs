// Public musical selection; authoritative IDs, not display-name matching.
export const PRIMARY_MUSIC_IDS=Object.freeze(['expressive-ensemble','expressive-evolved','expressive-flow']);
export function primaryMusicChoices(entries) {
  return PRIMARY_MUSIC_IDS.map(id=>entries.find(e=>e.id===id)).filter(Boolean);
}
