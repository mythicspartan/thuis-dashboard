# Stille hoek

Een rustig 3D-tegelspel zonder tijdsdruk of verliezen. Je legt eindeloos natuur aan; de bewoners kappen bomen, hakken steen, oogsten graan en bouwen er huisjes mee.

Je krijgt steeds één willekeurige tegel die je ergens aanlegt (kiezen kan niet; je ziet wel welke erna komt).

- **Driehoek** van dezelfde soort: upgrade (dieren, meer opbrengst, meer bouwplek)
- **Vijf aan elkaar**: supertegel met een blikvanger en een cadeau
- **Gemengde tegels** hebben twee delen en tellen voor allebei mee (`mengsels` in `data.js`)
- Op een weide passen vier gebouwen, zes in een driehoek

Open `index.html` in een browser. Er is geen buildstap of server nodig.

- `js/data.js`: alle spelinhoud per tijdperk (tegels, materialen, recepten, ontdekkingen, startwereld)
- `js/modellen.js`: low-poly vormen en de instanced pools
- `js/wereld.js`: raster, aankleding van tegels, dieren, teruggroei, opslaan en laden
- `js/bewoners.js`: bewoners, route zoeken, bouwen, zelf groeiend dorp
- `js/spel.js`: licht, camera, geluid, bediening en hoofdlus
- `vendor/three.min.js`: three.js 0.160.1 (MIT)

## Later: andere tijdperken

`TIJDPERKEN` in `data.js` bevat nu alleen `natuur`, en een bewaarde wereld onthoudt al zijn tijdperk. Voor een nieuw tijdperk zijn nodig: een blok data, bijbehorende gebouwen in `GEBOUW`, een tak in `kleed()` per nieuw tegeltype, en een keuze die `era` instelt.

## Punten en projecten

Elke passende zijde geeft punten voor die soort (`telPunten` in `wereld.js`); groepen verbinden geeft een bonus. Met de punten koop je een prestigeproject (`projecten` in `data.js`, vormen in `PROJECT`) op een vrije driehoek van die soort. Elke soort heeft twee projecten om uit te kiezen (`PROJECT` en `PROJECT2` in `modellen.js`); een bewaarde wereld onthoudt met een nummer welk van de twee er staat. Er zijn elf soorten; sneeuw, woestijn en dorp komen alleen in de eindeloze modus voor.

## Verhaal

Bij het openen kies je Eindeloos of Verhaal. De hoofdstukken staan in `missies` in `data.js`: aantal tegels, sterrendoel, extra opdracht, welke tegels je krijgt en het beginland. Sterren zijn alle punten die je in dat hoofdstuk verdient; uitgeven aan projecten kost geen sterren. Extra tegels krijg je alleen voor de eerste supertegel en het eerste project van een soort, anders raken de tegels nooit op.

Bewaard in de browser: `stille-hoek-1` (eindeloos), `stille-hoek-1-missie` (lopend hoofdstuk), `stille-hoek-1-verhaal` (beste scores).

## Water

Rivieren, meren en halve meren vormen samen een doorlopend veld (`maakVeld` in `wereld.js`): per punt de afstand tot de oever, uit de watervlakken en stromen van de tegel en zijn buren. Buurtegels rekenen op hun grens dezelfde waarde uit, dus de oever loopt zonder naad door. `oeverland` maakt daar het land met zandrand van; het water zelf is een vlak op `WATERPEIL`.
