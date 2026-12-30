# Stille hoek

Een rustig 3D-tegelspel zonder tijdsdruk of verliezen. Je legt eindeloos natuur aan; de bewoners kappen bomen, hakken steen, oogsten graan en bouwen er huisjes mee.

Open `index.html` in een browser. Er is geen buildstap of server nodig.

- `js/data.js`: alle spelinhoud per tijdperk (tegels, materialen, recepten, ontdekkingen, startwereld)
- `js/modellen.js`: low-poly vormen en de instanced pools
- `js/wereld.js`: raster, aankleding van tegels, dieren, teruggroei, opslaan en laden
- `js/bewoners.js`: bewoners, route zoeken, bouwen, zelf groeiend dorp
- `js/spel.js`: licht, camera, geluid, bediening en hoofdlus
- `vendor/three.min.js`: three.js 0.160.1 (MIT)

## Later: andere tijdperken

`TIJDPERKEN` in `data.js` bevat nu alleen `natuur`, en een bewaarde wereld onthoudt al zijn tijdperk. Voor een nieuw tijdperk zijn nodig: een blok data, bijbehorende gebouwen in `GEBOUW`, een tak in `kleed()` per nieuw tegeltype, en een keuze die `era` instelt.
