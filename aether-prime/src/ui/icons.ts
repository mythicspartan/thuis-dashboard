// Eigen SVG-iconen, zodat de HUD er op elk systeem hetzelfde uitziet.
import type { ItemId } from '../weapons/defs';

const svg = (body: string) =>
  `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#160b2e" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

export const BOLT_ICON = svg(
  '<path d="M24 3l18 10.5v21L24 45 6 34.5v-21z" fill="#ffc629"/><path d="M24 9l13 7.5" fill="none" stroke="#fff3b0"/><circle cx="24" cy="24" r="8" fill="#8a5a0c"/>',
);

export const ICONS: Record<ItemId | 'repair' | 'armor', string> = {
  axe: svg('<path d="M9 42L31 16" stroke="#160b2e" stroke-width="8"/><path d="M9 42L31 16" stroke="#a86d3c" stroke-width="4"/><path d="M26 7c10-4 18 4 17 15-4-3-8-3-11 0l-9-9c1-3 2-5 3-6z" fill="#cfe4ff"/><path d="M31 9c6 0 9 4 9 8" fill="none" stroke="#3dfff0"/><circle cx="29" cy="18" r="3.5" fill="#3dfff0"/>'),
  blaster: svg('<path d="M6 17h27l7 4v7H27l-3 4h-6l-3 11H7l3-13-4-2z" fill="#e2522c"/><rect x="33" y="20" width="10" height="9" rx="2" fill="#cfd8f0"/><circle cx="18" cy="23" r="5" fill="#ffd23a"/><path d="M45 18l2-2M45 31l2 2" stroke="#ffa02a"/>'),
  shotgun: svg('<path d="M5 33l10-13 6 5-7 17z" fill="#8a5a32"/><path d="M14 18l26-10 3 7-26 11z" fill="#cfd8f0"/><path d="M18 27l26-9 2 6-25 10z" fill="#9aa6cc"/><circle cx="41.500" cy="11.500" r="3.500" fill="#b46bff"/><circle cx="44" cy="21" r="3" fill="#b46bff"/>'),
  hammer: svg('<path d="M9 42L28 20" stroke="#160b2e" stroke-width="8"/><path d="M9 42L28 20" stroke="#8a5a32" stroke-width="4"/><path d="M19 12l10-9 16 16-10 10z" fill="#8990ac"/><path d="M19 12l4-4 16 16-4 5z" fill="#f0b63a"/><path d="M30 14l6 6" stroke="#8dff5a" stroke-width="4"/>'),
  disco: svg('<path d="M24 3v8" stroke="#cfd8f0"/><circle cx="24" cy="27" r="16" fill="#d6dcf5"/><path d="M9 22h30M9 33h30M24 11c-9 8-9 24 0 32M24 11c9 8 9 24 0 32" fill="none" stroke-width="1.5"/><path d="M14 17h6v5h-7z" fill="#ff4fd8"/><path d="M27 27h7v6h-7z" fill="#57e8ff"/><path d="M17 33h6l1 7-5-2z" fill="#ffe14d"/>'),
  spiders: svg('<path d="M15 24L5 16M14 29H4M16 33L7 42M33 24l10-8M34 29h10M32 33l9 9" stroke="#f0b63a" stroke-width="3.5"/><ellipse cx="24" cy="29" rx="11" ry="12" fill="#4a4772"/><circle cx="24" cy="15" r="7" fill="#4a4772"/><circle cx="24" cy="29" r="5" fill="#ff4a4a"/><circle cx="21" cy="14" r="1.800" fill="#ffd23a" stroke="none"/><circle cx="27" cy="14" r="1.800" fill="#ffd23a" stroke="none"/>'),
  repair: svg('<path d="M19 5h10v11l9 19c2 5-1 9-6 9H16c-5 0-8-4-6-9l9-19z" fill="#d6f4ff"/><path d="M14 31h20l3 6c1 3-1 5-4 5H15c-3 0-5-2-4-5z" fill="#4dff7c"/><rect x="17" y="3" width="14" height="5" rx="2" fill="#a86d3c"/>'),
  armor: svg('<path d="M24 4l17 6v12c0 11-7 18-17 22C14 40 7 33 7 22V10z" fill="#4d79d8"/><path d="M24 11l10 4v8c0 7-4 11-10 14-6-3-10-7-10-14v-8z" fill="#f0b63a"/><path d="M24 17v13M19 23h10" stroke="#3dfff0" stroke-width="3.5"/>'),
};
