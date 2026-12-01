// The "wrong answer" sound, made with the Web Audio API so there's no audio
// file to load: a falling buzz with a short crunch of noise on top.

let context;

/** Queue the sound on `audio` (any audio context), starting at time `at`. */
export function scheduleWrongSound(audio, at = audio.currentTime) {
  // A gain that jumps up, then dies away.
  const envelope = (peak, seconds) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    gain.connect(audio.destination);
    return gain;
  };

  const buzz = audio.createOscillator();
  buzz.type = 'sawtooth';
  buzz.frequency.setValueAtTime(220, at);
  buzz.frequency.exponentialRampToValueAtTime(65, at + 0.3);
  buzz.connect(envelope(0.22, 0.32));
  buzz.start(at);
  buzz.stop(at + 0.34);

  const length = Math.floor(audio.sampleRate * 0.12);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  const muffle = audio.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = 1200;
  noise.connect(muffle).connect(envelope(0.25, 0.12));
  noise.start(at);
}

/**
 * Play it now. Call this while handling a key press or click, because browsers
 * only allow sound after the player has interacted with the page.
 */
export function playWrongSound() {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume();
    scheduleWrongSound(context);
  } catch (error) {
    // Sound is a nicety: a browser without it must not break the game.
    console.warn('Could not play sound:', error);
  }
}
