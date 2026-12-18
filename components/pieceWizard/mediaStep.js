// Wizard step: the accompaniment recording and sample recordings.
import { useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import ListGroup from 'react-bootstrap/ListGroup';
import Row from 'react-bootstrap/Row';
import Spinner from 'react-bootstrap/Spinner';
import {
  removePieceAccompaniment,
  removePieceSample,
  uploadPieceAccompaniment,
  uploadPieceSample,
} from '../../api';

const PART_NAMES = { Melody: 'Melody', Bassline: 'Bass line' };
const fileName = (url) =>
  decodeURIComponent((url || '').split('?')[0].split('/').pop());

function Upload({ label, onFile, disabled, id }) {
  const [busy, setBusy] = useState(false);
  return (
    <Form.Group controlId={id}>
      <Form.Label className="small mb-1">{label}</Form.Label>
      <div className="d-flex align-items-center gap-2">
        <Form.Control
          type="file"
          size="sm"
          accept="audio/*"
          disabled={disabled || busy}
          onChange={async (e) => {
            const file = e.target.files[0];
            e.target.value = '';
            if (!file) return;
            setBusy(true);
            try {
              await onFile(file);
            } finally {
              setBusy(false);
            }
          }}
        />
        {busy && <Spinner size="sm" animation="border" />}
      </div>
    </Form.Group>
  );
}

function Recording({ url, onRemove, locked, children }) {
  return (
    <ListGroup.Item>
      <div className="d-flex align-items-center gap-2 mb-1">
        <span className="small fw-semibold">{children}</span>
        <span className="small text-muted text-truncate">{fileName(url)}</span>
        {!locked && (
          <Button
            size="sm"
            variant="link"
            className="ms-auto text-danger"
            onClick={onRemove}
          >
            Remove
          </Button>
        )}
      </div>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio controls preload="none" src={url} className="w-100" />
    </ListGroup.Item>
  );
}

export default function MediaStep({
  piece,
  instruments,
  locked,
  onPiece,
  onNext,
}) {
  const [error, setError] = useState(null);
  const [instrumentFor, setInstrumentFor] = useState({});
  const run = async (fn) => {
    setError(null);
    try {
      onPiece(await fn());
    } catch (e) {
      setError(e.data?.file?.[0] || e.message || String(e));
    }
  };
  const { progress } = piece;

  return (
    <>
      <p className="text-muted">
        A piece needs an accompaniment track for students to play along with,
        and at least {progress.sample_audios_required} sample recordings (say,
        one of the melody and one of the bass line) so they can hear how it
        should sound.
      </p>
      {error && (
        <Alert variant="danger" dismissible onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      <Row>
        <Col lg={5} className="mb-3">
          <Card>
            <Card.Header>Accompaniment</Card.Header>
            <Card.Body>
              {piece.accompaniment ? (
                <ListGroup className="mb-3">
                  <Recording
                    url={piece.accompaniment}
                    locked={locked}
                    onRemove={() =>
                      run(() => removePieceAccompaniment(piece.id))
                    }
                  >
                    Accompaniment
                  </Recording>
                </ListGroup>
              ) : (
                <p className="small text-muted">No accompaniment yet.</p>
              )}
              {!locked && (
                <Upload
                  id="accompaniment-upload"
                  label={
                    piece.accompaniment ? 'Replace it' : 'Upload an audio file'
                  }
                  onFile={(file) =>
                    run(() => uploadPieceAccompaniment(piece.id, file))
                  }
                />
              )}
            </Card.Body>
          </Card>
        </Col>
        <Col lg={7} className="mb-3">
          <Card>
            <Card.Header>
              Sample recordings{' '}
              <span className="small text-muted">
                ({progress.sample_audios} of at least{' '}
                {progress.sample_audios_required})
              </span>
            </Card.Header>
            <Card.Body>
              {piece.parts.map((part) => (
                <div key={part.id} className="mb-4">
                  <h6>{PART_NAMES[part.part_type] || part.part_type}</h6>
                  <ListGroup className="mb-2">
                    {part.sample_audio && (
                      <Recording
                        url={part.sample_audio}
                        locked={locked}
                        onRemove={() =>
                          run(() =>
                            removePieceSample(piece.id, {
                              partType: part.part_type,
                            }),
                          )
                        }
                      >
                        Sample
                      </Recording>
                    )}
                    {part.instrument_samples.map((s) => {
                      const inst = instruments.find(
                        (i) => i.name === s.instrument,
                      );
                      return (
                        <Recording
                          key={s.id}
                          url={s.sample_audio}
                          locked={locked}
                          onRemove={() =>
                            run(() =>
                              removePieceSample(piece.id, {
                                partType: part.part_type,
                                instrument: inst?.id,
                              }),
                            )
                          }
                        >
                          {s.instrument}
                        </Recording>
                      );
                    })}
                  </ListGroup>
                  {!locked && (
                    <Row className="g-2 align-items-end">
                      <Col sm={5}>
                        <Form.Group controlId={`sample-instrument-${part.id}`}>
                          <Form.Label className="small mb-1">
                            Played on
                          </Form.Label>
                          <Form.Select
                            size="sm"
                            value={instrumentFor[part.id] || ''}
                            onChange={(e) =>
                              setInstrumentFor((m) => ({
                                ...m,
                                [part.id]: e.target.value,
                              }))
                            }
                          >
                            <option value="">
                              Any instrument (the part&apos;s sample)
                            </option>
                            {instruments.map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.name}
                              </option>
                            ))}
                          </Form.Select>
                        </Form.Group>
                      </Col>
                      <Col sm={7}>
                        <Upload
                          id={`sample-upload-${part.id}`}
                          label="Upload a recording"
                          onFile={(file) =>
                            run(() =>
                              uploadPieceSample(piece.id, {
                                partType: part.part_type,
                                instrument: instrumentFor[part.id] || null,
                                file,
                              }),
                            )
                          }
                        />
                      </Col>
                    </Row>
                  )}
                </div>
              ))}
            </Card.Body>
          </Card>
        </Col>
      </Row>
      <div className="d-flex justify-content-end">
        <Button onClick={onNext}>Next: review</Button>
      </div>
    </>
  );
}
