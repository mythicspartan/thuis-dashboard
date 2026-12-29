# Aether-Prime

3D third-person cartoon actie-game in de browser (Three.js + TypeScript + Vite, cel-shading).

## Spelen
```bash
cd aether-prime
npm install
npm run dev          # open http://localhost:5173
```
`npm run build:single` maakt `dist/aether-prime.html`: één bestand dat je ook zonder server
in de browser kunt openen.

## Besturing
| Toets | Actie |
| --- | --- |
| Muis / pijltjes | rondkijken |
| W A S D | rennen |
| Spatie | springen, nogmaals: jetpack-boost, vasthouden: zweven |
| Shift | dodge-rol |
| Linkermuis | aanvallen / schieten |
| Rechtermuis | bijl gooien en terugroepen, hamer-sprongslag, inzoomen |
| 1–4 / scroll | wapen wisselen |
| Q / F | Disco-Drone / Mini-Bot Zwerm |
| E of B | winkel van Gorgon |
| G | volgende golf direct starten |
| Esc of P / M | pauze / geluid |

Voeg `?debug` aan de URL toe om het `game`-object in de console te gebruiken.
Zie `ARCHITECTUUR.md` voor de opbouw.
