// Programmatic transposition of Flat score JSON between the app's eight part
// transpositions, used by the new-piece wizard to draft the transpositions a
// contributor hasn't written yet from one they have.
//
// Every transposition is described by the interval its written notes sit at
// relative to the "Concert Pitch TC" version, plus its clef. Intervals are
// [diatonic steps, semitones] so spelling survives (Bb -> C, not B#).

const TRANSPOSITIONS = {
  'Concert Pitch TC': {
    interval: [0, 0],
    clef: { sign: 'G', line: '2' },
    description: 'Oboe, piano, mallets: concert pitch, treble clef',
  },
  'Concert Pitch TC 8va': {
    interval: [7, 12],
    clef: { sign: 'G', line: '2' },
    description: 'Flute, piccolo, violin: concert pitch an octave up',
  },
  'Concert Pitch BC': {
    interval: [-7, -12],
    clef: { sign: 'F', line: '4' },
    description:
      'Trombone, bassoon, cello, euphonium: bass clef, an octave down',
  },
  'Concert Pitch BC 8vb': {
    interval: [-14, -24],
    clef: { sign: 'F', line: '4' },
    description: 'Tuba, string bass: bass clef, two octaves down',
  },
  'Alto Clef': {
    interval: [0, 0],
    clef: { sign: 'C', line: '3' },
    description: 'Viola: concert pitch, alto clef',
  },
  Bb: {
    interval: [1, 2],
    clef: { sign: 'G', line: '2' },
    description: 'Clarinet, trumpet, tenor sax: written a major 2nd up',
  },
  Eb: {
    interval: [5, 9],
    clef: { sign: 'G', line: '2' },
    description: 'Alto & bari sax, alto clarinet: written a major 6th up',
  },
  F: {
    interval: [4, 7],
    clef: { sign: 'G', line: '2' },
    description: 'Horn: written a perfect 5th up',
  },
};

const TRANSPOSITION_ORDER = [
  'Concert Pitch TC',
  'Concert Pitch TC 8va',
  'Bb',
  'Eb',
  'F',
  'Alto Clef',
  'Concert Pitch BC',
  'Concert Pitch BC 8vb',
];

const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const STEP_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
// Order in which a key signature adds sharps; flats are the reverse.
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const ACCIDENTAL_NAMES = {
  '-2': 'flat-flat',
  '-1': 'flat',
  0: 'natural',
  1: 'sharp',
  2: 'double-sharp',
};

// Position of an interval on the line of fifths: how many fifths it moves a
// key signature (major 2nd = +2, perfect 5th = +1, octave = 0).
function intervalFifths([diatonic, chromatic]) {
  return 7 * chromatic - 12 * diatonic;
}

function intervalBetween(from, to, octaveShift = 0) {
  const a = TRANSPOSITIONS[from].interval;
  const b = TRANSPOSITIONS[to].interval;
  return [b[0] - a[0] + 7 * octaveShift, b[1] - a[1] + 12 * octaveShift];
}

// The alteration a key signature gives a step, e.g. Bb major (-2) gives B -1.
function keyAlter(fifths, step) {
  const idx = SHARP_ORDER.indexOf(step);
  if (fifths > 0) return idx < fifths ? 1 : 0;
  if (fifths < 0) return 6 - idx < -fifths ? -1 : 0;
  return 0;
}

function transposePitch(step, octave, alter, [diatonic, chromatic]) {
  const stepIdx = STEPS.indexOf(step);
  const absDiatonic = octave * 7 + stepIdx + diatonic;
  const absChromatic =
    octave * 12 + STEP_SEMITONES[stepIdx] + alter + chromatic;
  const newOctave = Math.floor(absDiatonic / 7);
  const newStepIdx = ((absDiatonic % 7) + 7) % 7;
  const newAlter = absChromatic - (newOctave * 12 + STEP_SEMITONES[newStepIdx]);
  return { step: STEPS[newStepIdx], octave: newOctave, alter: newAlter };
}

const asArray = (x) => {
  if (x === undefined || x === null) return [];
  return Array.isArray(x) ? x : [x];
};

// Keep Flat's habit of storing numbers as strings where it did.
const like = (original, value) =>
  typeof original === 'string' ? `${value}` : value;

function firstKeyFifths(score) {
  for (const part of asArray(score['score-partwise']?.part)) {
    for (const measure of asArray(part.measure)) {
      for (const attr of asArray(measure.attributes)) {
        if (attr.key && attr.key.fifths !== undefined) {
          return parseInt(attr.key.fifths, 10);
        }
      }
    }
  }
  return 0;
}

// Choose the enharmonic spelling of the interval that keeps the new key
// signature at six accidentals or fewer (F# rather than Gb is fine; G# major,
// 8 sharps, becomes Ab major).
function spellInterval(interval, sourceFifths) {
  let [d, c] = interval;
  let target = sourceFifths + intervalFifths([d, c]);
  while (target > 6) {
    d += 1;
    target -= 12;
  }
  while (target < -6) {
    d -= 1;
    target += 12;
  }
  return [d, c];
}

function transposeRoot(obj, stepKey, alterKey, interval) {
  if (!obj || !obj[stepKey]) return;
  const step = obj[stepKey];
  const alter = parseInt(obj[alterKey] ?? 0, 10) || 0;
  const t = transposePitch(step, 4, alter, interval);
  obj[stepKey] = t.step;
  if (t.alter) obj[alterKey] = like(obj[alterKey] ?? '0', t.alter);
  else delete obj[alterKey];
}

/**
 * Transpose a Flat score from one of the app's transpositions to another.
 *
 * @param {object|string} scoreJSON Flat's getJSON() result (or its string).
 * @param {string} from transposition the score is written in
 * @param {string} to transposition to write it in
 * @param {{octaveShift?: number, partName?: string}} options octaveShift
 *   moves the result up (+1) or down (-1) octaves from the default register.
 * @returns {object} a new score; the input is not changed.
 */
function transposeScore(
  scoreJSON,
  from,
  to,
  { octaveShift = 0, partName } = {},
) {
  if (!TRANSPOSITIONS[from]) throw new Error(`Unknown transposition ${from}`);
  if (!TRANSPOSITIONS[to]) throw new Error(`Unknown transposition ${to}`);
  const score = JSON.parse(
    typeof scoreJSON === 'string' ? scoreJSON : JSON.stringify(scoreJSON),
  );
  const sp = score['score-partwise'];
  if (!sp) throw new Error('Not a Flat score: no score-partwise');

  const interval = spellInterval(
    intervalBetween(from, to, octaveShift),
    firstKeyFifths(score),
  );
  const fifthsShift = intervalFifths(interval);
  const targetClef = TRANSPOSITIONS[to].clef;

  asArray(sp.part).forEach((part) => {
    let fifths = 0;
    asArray(part.measure).forEach((measure) => {
      asArray(measure.attributes).forEach((attr) => {
        if (attr.key && attr.key.fifths !== undefined) {
          const newFifths = parseInt(attr.key.fifths, 10) + fifthsShift;
          attr.key.fifths = like(attr.key.fifths, newFifths);
          fifths = newFifths;
        }
        if (attr.clef) {
          const clefs = asArray(attr.clef);
          clefs.forEach((clef) => {
            clef.sign = targetClef.sign;
            clef.line = like(clef.line ?? '2', targetClef.line);
            delete clef['clef-octave-change'];
          });
        }
        // A <transpose> element would make Flat play the part at another
        // pitch; these parts are written for the player, so drop it.
        delete attr.transpose;
      });

      // Accidentals already shown in this measure, so a repeated note in the
      // same measure doesn't get its accidental printed twice.
      const shown = {};
      asArray(measure.note).forEach((note) => {
        if (!note.pitch) return;
        const p = note.pitch;
        const alter = parseInt(p.alter ?? 0, 10) || 0;
        const t = transposePitch(
          p.step,
          parseInt(p.octave, 10),
          alter,
          interval,
        );
        p.step = t.step;
        p.octave = like(p.octave, t.octave);
        if (t.alter) p.alter = like(p.alter ?? '0', t.alter);
        else delete p.alter;

        const slot = `${t.step}${t.octave}`;
        const expected = slot in shown ? shown[slot] : keyAlter(fifths, t.step);
        if (t.alter !== expected) {
          note.accidental = ACCIDENTAL_NAMES[t.alter] ?? note.accidental;
          shown[slot] = t.alter;
        } else if (note.accidental) {
          delete note.accidental;
        }
      });

      asArray(measure.harmony).forEach((harmony) => {
        transposeRoot(harmony.root, 'root-step', 'root-alter', interval);
        transposeRoot(harmony.bass, 'bass-step', 'bass-alter', interval);
      });
    });
  });

  if (partName) {
    asArray(sp['part-list']?.['score-part']).forEach((sPart) => {
      sPart['part-name'] = partName;
    });
  }
  return score;
}

export {
  TRANSPOSITIONS,
  TRANSPOSITION_ORDER,
  transposeScore,
  transposePitch,
  intervalBetween,
  keyAlter,
};
