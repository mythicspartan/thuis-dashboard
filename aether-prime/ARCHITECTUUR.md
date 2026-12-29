# Aether-Prime — architectuurplan

## Lagen
| Map | Verantwoordelijkheid |
| --- | --- |
| `src/core` | input (Pointer Lock + terugval), procedurele audio, toon-shading en outlines |
| `src/world` | arena-geometrie, colliders, raycasts, kratten, jump pads, smederij |
| `src/entities` | speler + camera, Kael- en Bolt-modellen, vijanden, eindbaas, golven |
| `src/weapons` | wapenstatus (XP/level), 3D-modellen per level, aanvallen, gadgets |
| `src/fx` | deeltjes, ringen, bliksem, schadegetallen, Bolts-pickups |
| `src/ui` | HUD, startscherm, pauze, winkel |
| `src/game.ts` | lijm: gamestate, schade-afhandeling, update-lus |

## Camera-controller
Third-person achter de rechterschouder. `yaw`/`pitch` uit muisbeweging; een raycast van het
schouderpunt naar de gewenste camerapositie trekt de camera naar voren bij muren en pilaren.
Richten: raycast vanuit het midden van het scherm; projectielen vliegen van de loop naar dat punt.

## Beweging, physics en botsingen
De wereld bestaat uit as-uitgelijnde boxen, verticale cilinders (pilaren), een vloer en een ronde
arenamuur. Lichamen zijn cilinders die in kleine substappen bewegen: eerst horizontaal
uitduwen, dan verticaal (landen, traptreden tot 0,55 m opstappen, plafonds). Dezelfde
collider-data voedt raycasts voor camera, kogels, stuiterende hagel en de bijl.

## Wapen-systeem
Elk wapen heeft XP en level 1–5. Alle schade loopt via `Game.damageEnemy(vijand, hoeveelheid, bron)`,
dat XP aan de bron toekent. Bij een level-up wordt het 3D-model opnieuw opgebouwd en veranderen
de aanvallen.

## Vijand-AI
Toestanden: naderen → telegraferen → aanvallen → herstellen, plus statussen (branden, dansen,
terugslag, gelanceerd). Grondvijanden ontwijken obstakels met voelsprieten en springen als de
speler hoger staat of als ze vastzitten. Drones zweven en schieten. Malakor heeft eigen
aanvalspatronen en een razernijfase.

## Toon-shading
`MeshToonMaterial` met een getrapte gradient-map en vertexkleuren. Modellen worden per
beweegbaar onderdeel samengevoegd tot één mesh (weinig draw calls). Outlines: omgekeerde schil,
geëxtrudeerd langs gladgestreken normalen. Gloeiende delen gebruiken HDR-kleuren voor bloom.
