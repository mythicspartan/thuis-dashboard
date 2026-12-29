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

## Controller en telefoon

| Actie | Controller (Xbox / PlayStation) | Aanraakscherm |
|---|---|---|
| Lopen | linkerstick | slepen met de linkerduim |
| Rondkijken | rechterstick | vegen rechts (ook op AANVAL) |
| Springen / jetpack | A / ✕ | SPRING |
| Dodge | B / ○ | DODGE |
| Aanvallen · speciaal | RT · LT | AANVAL · SPECIAAL |
| Wapen wisselen | Y, D-pad links/rechts | tik op de wapenbalk |
| Gadgets | LB · RB | tik op de wapenbalk |
| Winkel · volgende golf | X · D-pad omhoog | knop verschijnt in beeld |
| Pauze | Start | II |

Een controller wordt herkend zodra je een knop indrukt. De bediening is getest met nagebootste invoer, niet op een echte controller of telefoon.

## Wereld en effecten

- `world/Scatter.ts`: woud, begroeiing en kiezels via instancing.
- `post/GodRays.ts`: lichtstralen vanuit de lage zon (uit op telefoons). Dit is een beeldeffect, geen ray tracing.
- Acht pilaren en zes muurtjes kunnen kapot en komen terug na een golf.
- Materialen zijn fysiek gebaseerd (`core/surfaces.ts`, `core/environment.ts`): reliëf, glans en weerspiegeling, alles in code gemaakt. Geen getekende randlijnen.
- Vijanden hebben knieën en ellebogen en tuimelen weg voordat ze uit elkaar spatten.

- Kael en de Titanen zijn geanimeerde personages van [KayKit](https://www.kaylousberg.com) door Kay Lousberg (CC0, zie `src/assets/models/LICENSE-KayKit.txt`). `core/characters.ts` mengt de animaties per boven- en onderlijf. Opnieuw snoeien uit de bronpakketten: `node scripts/trim-models.mjs <map met de twee gekloonde KayKit-repo's>`.
