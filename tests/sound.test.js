import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scheduleSound, SOUNDS } from '../src/sound.js';

/** A stand-in for Web Audio that records what a sound asks for. */
function fakeAudio() {
  const log = { sources: [], gains: [], filters: 0 };
  const param = (record) => ({
    setValueAtTime: (value, time) => record.push(['set', value, time]),
    exponentialRampToValueAtTime: (value, time) => record.push(['ramp', value, time]),
  });
  const node = () => ({ connect: (next) => next ?? node() });
  const audio = {
    currentTime: 0, sampleRate: 8000, destination: { name: 'out' },
    createGain() {
      const record = []; log.gains.push(record);
      return { gain: param(record), connect: () => {} };
    },
    createOscillator() {
      const source = { kind: 'tone', frequency: param([]), detune: { value: 0 }, connect: (next) => next };
      source.start = (t) => { source.at = t; };
      source.stop = (t) => { source.until = t; };
      log.sources.push(source);
      return source;
    },
    createBuffer: (channels, length) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource() {
      const source = { kind: 'noise', connect: (filter) => filter };
      source.start = (t) => { source.at = t; };
      log.sources.push(source);
      return source;
    },
    createBiquadFilter() {
      log.filters += 1;
      const filter = { frequency: param([]), connect: (next) => next };
      return filter;
    },
  };
  return { audio, log };
}

const NAMES = ['click', 'tick', 'pick', 'start', 'boot', 'hint', 'skip', 'next', 'back', 'correct', 'wrong', 'nope', 'victory', 'defeat'];

test('there is a sound for every game event', () => {
  assert.deepEqual(Object.keys(SOUNDS).sort(), [...NAMES].sort());
});

test('every sound is short, quiet enough not to clip, and starts and ends cleanly', () => {
  for (const name of NAMES) {
    const { audio, log } = fakeAudio();
    scheduleSound(name, audio, 10);
    assert.ok(log.sources.length > 0, name);
    for (const source of log.sources) {
      assert.ok(source.at >= 10, `${name} starts on time`);
      if (source.kind === 'tone') assert.ok(source.until > source.at, `${name} stops`);
    }
    const ends = log.sources.map((s) => s.until ?? s.at);
    assert.ok(Math.max(...ends) - 10 <= 1.2, `${name} is under 1.2 seconds`);
    for (const record of log.gains) {
      const [, peak] = record.find(([kind]) => kind === 'ramp');
      assert.ok(peak > 0 && peak <= 0.25, `${name}: peak ${peak}`);
      // Every note fades to silence by its end.
      assert.equal(record.at(-1)[1], 0.0001, `${name} fades out`);
    }
  }
});

test('notes sounding together never add up to clipping', () => {
  for (const name of NAMES) {
    const { audio, log } = fakeAudio();
    scheduleSound(name, audio, 0);
    const notes = log.gains.map((record) => ({
      start: record[0][2],
      end: record.at(-1)[2],
      peak: record.find(([kind]) => kind === 'ramp')[1],
    }));
    for (const { start } of notes) {
      const loudest = notes
        .filter((n) => n.start <= start + 1e-9 && n.end > start)
        .reduce((sum, n) => sum + n.peak, 0);
      assert.ok(loudest <= 0.6, `${name}: ${loudest.toFixed(2)} at ${start.toFixed(2)}s`);
    }
  }
});

test('the rich sounds use detuned layers and filter sweeps', () => {
  const { audio, log } = fakeAudio();
  scheduleSound('defeat', audio, 0);
  assert.ok(log.filters >= 1);
  assert.ok(log.sources.some((s) => s.detune.value > 0) && log.sources.some((s) => s.detune.value < 0));
});

test('the sounds that start a game are short', () => {
  for (const [name, limit] of [['start', 0.3], ['boot', 0.2]]) {
    const { audio, log } = fakeAudio();
    scheduleSound(name, audio, 0);
    assert.ok(Math.max(...log.sources.map((x) => x.until ?? x.at)) <= limit, name);
  }
});

test('an unknown sound is an error, not silence', () => {
  assert.throws(() => scheduleSound('whoosh', fakeAudio().audio), /Unknown sound/);
});

test('the wrong-answer sound is short and sharp: stuttering notes and a burst of noise', () => {
  const { audio, log } = fakeAudio();
  scheduleSound('wrong', audio, 0);
  assert.equal(log.sources.filter((s) => s.kind === 'noise').length, 1);
  assert.ok(log.sources.filter((s) => s.kind === 'tone').length >= 3);
  assert.ok(Math.max(...log.sources.map((s) => s.until ?? s.at)) <= 0.5);
});
