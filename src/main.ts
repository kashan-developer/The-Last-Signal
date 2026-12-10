import './ui/styles.css';
import { Game } from './engine/Game';
import { isDev, isE2E } from './utils/platform';

/** Entry point: boot the game, show the splash, then the main menu (with its live 3D backdrop). */
async function main(): Promise<void> {
  const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
  const ui = document.getElementById('ui') as HTMLElement;
  const supportsWebGL2 = !!document.createElement('canvas').getContext('webgl2');
  if (!supportsWebGL2) {
    ui.innerHTML = '<div class="fatal"><h1>The Last Signal</h1><p>This device does not support WebGL 2, which the game needs to render. Please update your browser or system WebView.</p></div>';
    return;
  }
  const game = new Game(canvas, ui);
  if (isDev || isE2E) (window as unknown as { __TLS__: Game }).__TLS__ = game; // test/debug hook (never in production builds)
  await game.boot();
  if (!isE2E) await game.screens.splash();
  await game.toMenu();
}

main().catch((e) => {
  console.error('[boot] fatal', e);
  const ui = document.getElementById('ui');
  if (ui) ui.innerHTML = `<div class="fatal"><h1>Something went wrong</h1><p>${String(e).replace(/[<>&]/g, '')}</p><button onclick="location.reload()">Reload</button></div>`;
});
