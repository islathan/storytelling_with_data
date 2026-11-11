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
