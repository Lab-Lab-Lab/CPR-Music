// A part transposition's flatio, as stored: a Flat score ("score-partwise")
// or a reference to a score on flat.io ({ scoreId, sharingKey }).
export default function parseFlatio(flatio) {
  if (!flatio) return null;
  try {
    return typeof flatio === 'string' ? JSON.parse(flatio) : flatio;
  } catch (e) {
    return null;
  }
}
