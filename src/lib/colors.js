// Shared colors (PLAN.md §3). Bloc order matches data.cats.bloc.
// Red is reserved for failures, so no bloc uses it; white is reserved for the player's rockets.
export const BLOC_COLORS = [
  '#ffa94d', // USSR/Russia
  '#4dabf7', // USA
  '#ffd43b', // China
  '#b197fc', // Europe
  '#f783ac', // Japan
  '#69db7c', // India
  '#adb5bd', // Other
];
export const FAIL_COLOR = '#ff3b30';
export const PLAYER_COLOR = '#ffffff';

/** Sequential ramp for heat (dark blue -> cyan -> yellow -> white), t in 0..1. */
export const HEAT_STOPS = ['#0b1f4d', '#1971c2', '#22b8cf', '#ffd43b', '#ffffff'];

// Bloc names in story text, wrapped in their bloc color so captions double as a legend.
const NAMES = [['USSR/Russia', 0], ['Soviet Union', 0], ['USSR', 0], ['Russia', 0], ['USA', 1], ['American', 1], ['China', 2], ['Chinese', 2],
  ['Europe', 3], ['European', 3], ['Japan', 4], ['India', 5]];
const NAME_RE = new RegExp(`\\b(${NAMES.map(([n]) => n.replace('/', '\\/')).join('|')})\\b`, 'g');
/** Escaped HTML of `text` with bloc names colored. */
export function colorizeBlocs(text) {
  const esc = String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return esc.replace(NAME_RE, (m) => `<b style="color:${BLOC_COLORS[NAMES.find(([n]) => n === m)[1]]}">${m}</b>`);
}
