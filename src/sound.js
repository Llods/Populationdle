// All the game's sounds, made with the Web Audio API so there are no audio
// files to load. Each one is a short recipe of tones and noise.
//
// Browsers only allow sound after the player has clicked or pressed a key, so
// play sounds while handling one. A sound that can't play is silently skipped.

const MUTE_KEY = 'populationdle_muted';

// ---- the sounds ------------------------------------------------------------
// A bright synth palette: chiptune squares, detuned sawtooth leads and sweeping
// filters, mostly rising arpeggios in a major pentatonic scale (C D E G A), so
// it sounds cyber and upbeat. Each recipe is given `{ tone, noise }`, with times
// in seconds from the start of the sound.
//   tone({ type, from, to, at, duration, peak, detune, cutoff, cutoffTo })
//     a note sliding from `from` to `to` Hz, `detune` cents sharp or flat. With
//     `cutoff`, it passes through a low-pass filter that sweeps to `cutoffTo`.
//   noise({ at, duration, peak, cutoff })
//     a burst of hiss, softened above `cutoff` Hz
// Notes that sound together add up, so a sound's combined peaks stay under
// about 0.5 to avoid clipping.

const C5 = 523, D5 = 587, E5 = 659, G5 = 784, A5 = 880, C6 = 1047, E6 = 1319, G6 = 1568;

/** A sawtooth note doubled slightly out of tune: the classic synth "lead". */
const lead = (tone, note) => {
  tone({ ...note, type: 'sawtooth', detune: -9, peak: note.peak * 0.55 });
  tone({ ...note, type: 'sawtooth', detune: 9, peak: note.peak * 0.55 });
};

export const SOUNDS = {
  // A crisp digital tick for any button.
  click: ({ tone }) => {
    tone({ type: 'square', from: 2600, duration: 0.022, peak: 0.08 });
    tone({ type: 'triangle', from: 1300, at: 0.02, duration: 0.04, peak: 0.1 });
  },
  // Moving through suggestions, and choosing one.
  tick: ({ tone }) => tone({ type: 'square', from: 1760, duration: 0.025, peak: 0.07 }),
  pick: ({ tone }) => {
    tone({ type: 'square', from: 1175, duration: 0.05, peak: 0.08 });
    tone({ type: 'square', from: G6, at: 0.055, duration: 0.09, peak: 0.08 });
  },

  // Starting a game: a quick upward blip pair. (Short on purpose: it plays at
  // the start of every game.)
  start: ({ tone }) => {
    tone({ type: 'sawtooth', from: 400, to: 1200, duration: 0.1, peak: 0.1, cutoff: 800, cutoffTo: 5000 });
    tone({ type: 'square', from: C6, at: 0.09, duration: 0.1, peak: 0.1 });
  },
  // The interface switching on: one soft electric crackle and a blip.
  boot: ({ tone, noise }) => {
    noise({ duration: 0.06, peak: 0.07, cutoff: 6000 });
    tone({ type: 'square', from: 1500, at: 0.05, duration: 0.05, peak: 0.06 });
  },

  // A hint: a clear ping, then a quick sparkle upward.
  hint: ({ tone }) => {
    tone({ type: 'sine', from: G6, duration: 0.3, peak: 0.12 });
    [G5, C6, E6].forEach((freq, i) => {
      tone({ type: 'triangle', from: freq, at: 0.03 + i * 0.07, duration: 0.2, peak: 0.1 });
    });
  },
  // Skipping: a quick swipe down.
  skip: ({ tone, noise }) => {
    tone({ type: 'sawtooth', from: 1400, to: 260, duration: 0.2, peak: 0.1, cutoff: 5000, cutoffTo: 400 });
    noise({ duration: 0.16, peak: 0.07, cutoff: 3000 });
  },
  // Moving on: two blips up. Going back: the same two, down.
  next: ({ tone }) => {
    tone({ type: 'square', from: G5, duration: 0.05, peak: 0.09 });
    tone({ type: 'square', from: C6, at: 0.06, duration: 0.09, peak: 0.09 });
  },
  back: ({ tone }) => {
    tone({ type: 'square', from: C6, duration: 0.05, peak: 0.09 });
    tone({ type: 'square', from: G5, at: 0.06, duration: 0.09, peak: 0.09 });
  },

  // A correct answer: a bright arpeggio and a chord that sparkles.
  correct: ({ tone, noise }) => {
    [C5, E5, G5, C6].forEach((freq, i) => {
      tone({ type: 'square', from: freq, at: i * 0.065, duration: 0.07, peak: 0.09 });
    });
    [C6, E6, G6].forEach((freq) => lead(tone, { from: freq, at: 0.26, duration: 0.4, peak: 0.1 }));
    noise({ at: 0.26, duration: 0.2, peak: 0.05, cutoff: 8000 });
  },
  // A wrong answer: a sharp, glitchy error, stuttering downward.
  wrong: ({ tone, noise }) => {
    [330, 247, 165].forEach((freq, i) => {
      tone({ type: 'square', from: freq, to: freq * 0.8, at: i * 0.075, duration: 0.09, peak: 0.16 });
    });
    tone({ type: 'sawtooth', from: 120, to: 55, at: 0.1, duration: 0.25, peak: 0.12, cutoff: 1500, cutoffTo: 200 });
    noise({ duration: 0.14, peak: 0.2, cutoff: 3500 });
  },
  // Something that wasn't accepted, and costs nothing: a polite "access denied".
  nope: ({ tone }) => {
    tone({ type: 'square', from: 392, duration: 0.05, peak: 0.07 });
    tone({ type: 'square', from: 294, at: 0.08, duration: 0.09, peak: 0.07 });
  },

  // The end of a game. Finished: a full fanfare, up to a held chord.
  victory: ({ tone, noise }) => {
    [C5, E5, G5, C6, E6, G6].forEach((freq, i) => {
      tone({ type: 'square', from: freq, at: i * 0.06, duration: 0.08, peak: 0.08 });
    });
    [C6, E6, G6].forEach((freq) => lead(tone, { from: freq, at: 0.36, duration: 0.75, peak: 0.1 }));
    noise({ at: 0.36, duration: 0.3, peak: 0.05, cutoff: 8000 });
  },
  // Out of lives: the system powers down, ending on a small blip.
  defeat: ({ tone }) => {
    lead(tone, { from: 600, to: 60, duration: 0.7, peak: 0.12, cutoff: 4000, cutoffTo: 200 });
    tone({ type: 'square', from: 330, at: 0.78, duration: 0.07, peak: 0.07 });
  },
};

const MAX_SECONDS = 1.2; // no sound is longer than this

// Overall volume. The recipes' peaks are kept low so notes can stack; this
// brings them up to a comfortable level. The loudest sound still peaks at
// about a third of full scale.
export const MASTER_GAIN = 1.5;

/**
 * Queue sound `name` on `audio` (any Web Audio context) starting at `at`,
 * sending it to `out`. Used for playing, and for testing without speakers.
 */
export function scheduleSound(name, audio, at = audio.currentTime, out = audio.destination) {
  const recipe = SOUNDS[name];
  if (!recipe) throw new Error(`Unknown sound: ${name}`);

  // A level that jumps up, then fades away.
  const envelope = (start, duration, peak) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    gain.connect(out);
    return gain;
  };

  recipe({
    tone({ type, from, to = from, at: offset = 0, duration, peak, detune = 0, cutoff, cutoffTo = cutoff }) {
      const start = at + offset;
      const oscillator = audio.createOscillator();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(from, start);
      if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
      if (detune) oscillator.detune.value = detune;
      let output = oscillator;
      if (cutoff) {
        // A low-pass filter whose opening sweeps from `cutoff` to `cutoffTo`.
        const filter = audio.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(cutoff, start);
        filter.frequency.exponentialRampToValueAtTime(cutoffTo, start + duration);
        oscillator.connect(filter);
        output = filter;
      }
      output.connect(envelope(start, duration, peak));
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    },
    noise({ at: offset = 0, duration, peak, cutoff }) {
      const start = at + offset;
      const length = Math.floor(audio.sampleRate * duration);
      const buffer = audio.createBuffer(1, length, audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      const filter = audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      source.connect(filter).connect(envelope(start, duration, peak));
      source.start(start);
    },
  });
}

// ---- playing ---------------------------------------------------------------

let context;
let master;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  // Storage blocked: sound stays on for this visit.
}
const lastPlayed = new Map();

export const isMuted = () => muted;

/** Turn all sound off or on, and remember the choice. */
export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Not remembered, but still applies now.
  }
  window.dispatchEvent(new CustomEvent('populationdle:mute', { detail: value }));
}

/**
 * Play sound `name` now (see SOUNDS). Does nothing while muted.
 * A page can listen for 'populationdle:sound' events, to see which sounds play.
 */
export function playSound(name) {
  if (muted) return;
  // The same sound twice in a few milliseconds would just be louder.
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -Infinity) < 40) return;
  lastPlayed.set(name, now);
  try {
    if (!context) {
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') context.resume();
    scheduleSound(name, context, context.currentTime, master);
    window.dispatchEvent(new CustomEvent('populationdle:sound', { detail: name }));
  } catch (error) {
    // Sound is a nicety: a browser without it must not break the game.
    console.warn('Could not play sound:', error);
  }
}

/**
 * Give buttons their sounds. A button names its own with data-sound (for
 * instance data-sound="hint"); data-sound="none" keeps it silent, for buttons
 * whose result plays a sound; any other game button gets a click.
 */
export function installButtonSounds() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const name = button.dataset.sound ?? 'click';
    if (name !== 'none') playSound(name);
  });
}

/** Wire up the mute button: its look follows the setting. */
export function bindMuteButton(button) {
  const show = () => {
    button.textContent = muted ? '🔇' : '🔊';
    button.setAttribute('aria-pressed', String(muted));
    button.setAttribute('aria-label', muted ? 'Sound off. Turn sound on' : 'Sound on. Turn sound off');
  };
  show();
  button.addEventListener('click', () => {
    setMuted(!muted);
    show();
    if (!muted) playSound('click'); // a sample of what you've just turned on
  });
}
