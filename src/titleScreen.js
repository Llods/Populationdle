// The title screen, and keeping the game behind it out of reach.

// Everything belonging to the game screen.
const GAME_PARTS = '#globe, #info, #panel, footer';

/** Block (or allow) clicks, typing and tabbing in the game behind a screen. */
export function setGameLocked(locked) {
  for (const part of document.querySelectorAll(GAME_PARTS)) part.inert = locked;
}

/**
 * Wire up the title screen. `onChoose` is given 'daily', 'unlimited',
 * 'custom' or 'explore'.
 * Returns functions to show and hide it.
 */
export function createTitleScreen(onChoose) {
  const screen = document.querySelector('#title');
  const buttons = [...screen.querySelectorAll('button[data-mode]')];
  let chosen = false; // a double-click mustn't open two things

  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (chosen) return;
      chosen = true;
      onChoose(button.dataset.mode);
    });
  }

  return {
    show() {
      chosen = false;
      setGameLocked(true);
      document.body.classList.add('on-title');
      screen.hidden = false;
      buttons[0].focus();
    },
    hide() {
      document.body.classList.remove('on-title');
      screen.hidden = true;
    },
  };
}
