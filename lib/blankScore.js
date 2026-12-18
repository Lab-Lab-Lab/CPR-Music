// An empty Flat score to start writing a part transposition from: a single
// part, 4/4, C major (concert), with the clef the transposition uses and a
// few measures of rests. Based on the "no notes" Flat template from Danny
// Ramos's first wizard prototype.
import { v4 as uuidv4 } from 'uuid';
import { TRANSPOSITIONS } from './transpose';

const MEASURES = 4;

function restMeasure(i, clef) {
  const measure = {
    note: [0, 1, 2, 3].map((timePos) => ({
      rest: {},
      voice: '1',
      staff: '1',
      duration: '1',
      '$adagio-location': { timePos },
      type: 'quarter',
    })),
    harmony: [],
    $number: `${i + 1}`,
    '$adagio-beatsList': [1, 1, 1, 1],
  };
  if (i === 0) {
    measure.attributes = [
      {
        divisions: '1',
        time: { beats: '4', 'beat-type': '4' },
        clef: { ...clef },
        key: { fifths: '0' },
        'staff-details': { 'staff-lines': '5' },
        '$adagio-time': { beats: '4', 'beat-type': '4' },
        noteBefore: -1,
        '$adagio-location': { timePos: 0, dpq: 1 },
      },
    ];
    measure.sound = [
      {
        $tempo: '80',
        noteBefore: -1,
        '$adagio-location': { timePos: 0, dpq: 1 },
      },
    ];
  }
  if (i === MEASURES - 1) {
    measure.barline = {
      $location: 'right',
      'bar-style': 'light-heavy',
      '$adagio-location': { dpq: 1, timePos: 4 },
      noteBefore: 3,
    };
  }
  return measure;
}

export default function blankScore(
  transposition,
  { title = '', partName = '' } = {},
) {
  const { clef } =
    TRANSPOSITIONS[transposition] || TRANSPOSITIONS['Concert Pitch TC'];
  const partUuid = uuidv4();
  const staffUuid = uuidv4();
  const voiceUuid = uuidv4();
  return {
    'score-partwise': {
      $version: '3.1',
      'part-list': {
        'score-part': [
          {
            'part-name': partName || transposition,
            voiceMapping: { 0: [0] },
            staffMapping: [{ mainVoiceIdx: 0, voices: [0], staffUuid }],
            voiceIdxToUuidMapping: { 0: voiceUuid },
            voiceUuidToIdxMapping: { [voiceUuid]: 0 },
            $id: 'P1',
            uuid: partUuid,
          },
        ],
      },
      'measure-list': {
        'score-measure': Array.from({ length: MEASURES }, () => ({
          uuid: uuidv4(),
        })),
      },
      part: [
        {
          measure: Array.from({ length: MEASURES }, (_, i) =>
            restMeasure(i, clef),
          ),
          $id: 'P1',
          uuid: partUuid,
        },
      ],
      credit: title ? [{ 'credit-type': 'title', 'credit-words': title }] : [],
      work: { 'work-title': title },
    },
  };
}
