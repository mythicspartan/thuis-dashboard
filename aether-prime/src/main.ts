import './ui/style.css';
import { Game } from './game';
import { loadCharacters } from './core/characters';

const root = document.getElementById('app')!;
try {
  await loadCharacters();
  const game = new Game(root);
  game.run();
  // Handig bij het debuggen in de browserconsole (alleen met ?debug).
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { game });
} catch (err) {
  console.error(err);
  root.innerHTML = '<p style="padding:30px;font-family:sans-serif;color:#fff">Aether-Prime kon niet starten. Deze game heeft een browser met WebGL 2 nodig.</p>';
}
