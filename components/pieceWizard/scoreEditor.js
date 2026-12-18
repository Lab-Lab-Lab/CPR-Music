// A Flat score editor for one part transposition in the new-piece wizard.
// The parent drives it through apiRef: getJSON(), loadJSON(), loadMusicXML().
// (A prop rather than a ref, because this is loaded with next/dynamic:
// flat-embed needs window, so it can't be rendered on the server.)
import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import Embed from 'flat-embed';
import Spinner from 'react-bootstrap/Spinner';

const embedParams = {
  appId: '60a51c906bcde01fc75a3ad0',
  mode: 'edit',
  branding: false,
  themePrimary: '#450084',
  controlsPosition: 'bottom',
  displayFirstLinePartsNames: false,
};

export default function ScoreEditor({
  apiRef,
  score,
  height = 420,
  onChange,
  onError,
}) {
  const containerRef = useRef(null);
  const embedRef = useRef(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const embed = new Embed(containerRef.current, {
      height: `${height}`,
      width: '100%',
      embedParams,
    });
    embedRef.current = embed;
    const changed = () => onChange && onChange();
    embed.ready().then(() => {
      if (embedRef.current !== embed) return; // unmounted meanwhile
      embed.on('noteDetails', changed);
      embed.on('measureDetails', changed);
    });
    return () => {
      // The iframe is going away with this component, so there's no need to
      // unsubscribe (and posting to a removed iframe throws).
      embedRef.current = null;
      if (containerRef.current) containerRef.current.innerHTML = '';
    };
    // The embed is made once; scores are loaded by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const embed = embedRef.current;
    if (!embed || !score) return;
    setLoading(true);
    embed
      .ready()
      .then(() => {
        if (score['score-partwise']) return embed.loadJSON(score);
        if (score.scoreId) {
          return embed.loadFlatScore(
            score.sharingKey
              ? { score: score.scoreId, sharingKey: score.sharingKey }
              : score.scoreId,
          );
        }
        throw new Error('Unrecognised score');
      })
      .catch((e) => onError && onError(e))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score]);

  useImperativeHandle(apiRef, () => ({
    getJSON: () =>
      embedRef.current.ready().then(() => embedRef.current.getJSON()),
    loadJSON: (json) => embedRef.current.loadJSON(json),
    // .musicxml/.xml as text, compressed .mxl as a Uint8Array.
    loadMusicXML: (data) => embedRef.current.loadMusicXML(data),
  }));

  return (
    <div className="position-relative">
      {loading && (
        <div className="position-absolute top-50 start-50 translate-middle">
          <Spinner animation="border" variant="primary" />
        </div>
      )}
      <div ref={containerRef} />
    </div>
  );
}
