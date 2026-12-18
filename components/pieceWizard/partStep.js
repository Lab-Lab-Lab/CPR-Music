// Wizard step for one part (melody or bass line): its eight transpositions,
// each written in the Flat editor or uploaded as MusicXML, saved as you go,
// with an offer to draft the rest by transposing one that's written.
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Badge from 'react-bootstrap/Badge';
import Button from 'react-bootstrap/Button';
import ButtonGroup from 'react-bootstrap/ButtonGroup';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import ListGroup from 'react-bootstrap/ListGroup';
import ProgressBar from 'react-bootstrap/ProgressBar';
import Row from 'react-bootstrap/Row';
import Spinner from 'react-bootstrap/Spinner';
import { FaCheckCircle, FaMagic, FaRegCircle } from 'react-icons/fa';
import { savePieceTranspositions } from '../../api';
import blankScore from '../../lib/blankScore';
import { TRANSPOSITIONS } from '../../lib/transpose';
import DraftOthersModal from './draftOthersModal';
import parseFlatio from '../../lib/flatio';

const ScoreEditor = dynamic(() => import('./scoreEditor'), { ssr: false });

const AUTOSAVE_MS = 20000;
const PART_LABELS = { Melody: 'melody', Bassline: 'bass line' };

function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

function TranspositionStatus({ row }) {
  if (!row) {
    return (
      <span className="text-muted small">
        <FaRegCircle className="me-1" />
        Not written yet
      </span>
    );
  }
  if (row.is_generated) {
    return (
      <span className="small text-warning-emphasis">
        <FaMagic className="me-1" />
        Auto-drafted, needs a check
      </span>
    );
  }
  return (
    <span className="small text-success">
      <FaCheckCircle className="me-1" />
      {row.updated_by ? `By ${row.updated_by}` : 'Written'}
    </span>
  );
}

export default function PartStep({
  piece,
  partType,
  transpositionNames,
  me,
  locked,
  onPiece, // called with the updated piece after every save
  onNext,
  nextLabel,
}) {
  const partLabel = PART_LABELS[partType] || partType;
  const part = piece.parts.find((p) => p.part_type === partType);
  const rows = useMemo(
    () =>
      Object.fromEntries(
        (part?.transpositions || []).map((t) => [t.transposition, t]),
      ),
    [part],
  );
  const doneCount = transpositionNames.filter((n) => rows[n]).length;

  const [selected, setSelected] = useState(
    () =>
      transpositionNames.find((n) => !rows[n]) ||
      transpositionNames[0] ||
      'Concert Pitch TC',
  );
  const selectedRow = rows[selected];

  // What's loaded in the editor, and which saved version it came from.
  const editorRef = useRef(null);
  const [editorScore, setEditorScore] = useState(null);
  const loadedVersion = useRef(null);
  const savedJSON = useRef(null); // the editor's JSON as last loaded/saved
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [error, setError] = useState(null);
  const [conflict, setConflict] = useState(null);
  const [remoteNewer, setRemoteNewer] = useState(null);
  const [notice, setNotice] = useState(null);
  const [draftSource, setDraftSource] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const load = useCallback(
    (row) => {
      loadedVersion.current = row?.updated_at ?? null;
      savedJSON.current = null;
      setDirty(false);
      setConflict(null);
      setRemoteNewer(null);
      setConfirmClear(false);
      setEditorScore(
        parseFlatio(row?.flatio) ||
          blankScore(selected, { title: piece.name, partName: selected }),
      );
    },
    [selected, piece.name],
  );

  // Load whenever the selection changes.
  useEffect(() => {
    load(rows[selected]);
    setNotice(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  // Once Flat has the score, remember its JSON so "dirty" means a real edit.
  const baseline = useCallback(() => {
    setTimeout(() => {
      editorRef.current
        ?.getJSON()
        .then((json) => {
          savedJSON.current = JSON.stringify(json);
        })
        .catch(() => {});
    }, 800);
  }, []);
  useEffect(() => {
    if (editorScore) baseline();
  }, [editorScore, baseline]);

  // A collaborator saved this transposition while it's open here.
  useEffect(() => {
    if (!selectedRow) return;
    if (selectedRow.updated_at === loadedVersion.current) return;
    if (!dirty) {
      load(selectedRow);
      if (selectedRow.updated_by !== me) {
        setNotice(
          `${selectedRow.updated_by || 'A collaborator'} just saved this transposition; showing their version.`,
        );
      }
    } else if (selectedRow.updated_by !== me) {
      setRemoteNewer(selectedRow);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRow?.updated_at]);

  const checkDirty = useCallback(async () => {
    if (!editorRef.current || savedJSON.current === null) return false;
    const now = JSON.stringify(await editorRef.current.getJSON());
    const isDirty = now !== savedJSON.current;
    setDirty(isDirty);
    return isDirty;
  }, []);

  const changeTimer = useRef(null);
  const onEditorChange = useCallback(() => {
    clearTimeout(changeTimer.current);
    changeTimer.current = setTimeout(() => {
      checkDirty().catch(() => {});
    }, 1000);
  }, [checkDirty]);

  const save = useCallback(
    async ({ force = false, auto = false, isGenerated = false } = {}) => {
      if (!editorRef.current || locked) return null;
      setSaving(true);
      setError(null);
      try {
        const json = await editorRef.current.getJSON();
        const str = JSON.stringify(json);
        const updated = await savePieceTranspositions(
          piece.id,
          [
            {
              part_type: partType,
              transposition: selected,
              flatio: str,
              is_generated: isGenerated,
              base_updated_at: loadedVersion.current,
            },
          ],
          { force },
        );
        const newRow = updated.parts
          .find((p) => p.part_type === partType)
          ?.transpositions.find((t) => t.transposition === selected);
        loadedVersion.current = newRow?.updated_at ?? null;
        savedJSON.current = str;
        setDirty(false);
        setConflict(null);
        setRemoteNewer(null);
        setSavedAt(new Date());
        onPiece(updated);
        if (!auto) {
          const empties = transpositionNames.filter(
            (n) => n !== selected && !rows[n],
          );
          if (empties.length)
            setDraftSource({ transposition: selected, score: json });
        }
        return updated;
      } catch (e) {
        if (e.status === 409 && e.data?.conflicts) {
          setConflict(e.data.conflicts[0]);
        } else {
          setError(e.message || String(e));
        }
        return null;
      } finally {
        setSaving(false);
      }
    },
    [locked, piece.id, partType, selected, rows, transpositionNames, onPiece],
  );

  // Autosave real edits. The interval reads the latest state through a ref,
  // so the piece refetching every few seconds doesn't keep resetting it.
  const autosaveRef = useRef(null);
  autosaveRef.current = async () => {
    if (saving || conflict || remoteNewer) return;
    if (await checkDirty()) await save({ auto: true });
  };
  useEffect(() => {
    if (locked) return undefined;
    const t = setInterval(() => {
      autosaveRef.current().catch(() => {
        /* the next tick or a manual save will report it */
      });
    }, AUTOSAVE_MS);
    return () => clearInterval(t);
  }, [locked]);

  const select = async (name) => {
    if (name === selected) return;
    if (!locked && (await checkDirty().catch(() => false))) {
      const ok = await save({ auto: true });
      if (!ok) return;
    }
    setSelected(name);
  };

  const upload = async (file) => {
    if (!file) return;
    setError(null);
    try {
      const data = /\.mxl$/i.test(file.name)
        ? new Uint8Array(await file.arrayBuffer())
        : await file.text();
      await editorRef.current.loadMusicXML(data);
      setDirty(true);
      setNotice(`Loaded ${file.name}. Check it in the editor, then save.`);
    } catch (e) {
      setError(`Couldn't read ${file.name} as MusicXML: ${e.message || e}`);
    }
  };

  const clear = async () => {
    setConfirmClear(false);
    try {
      const updated = await savePieceTranspositions(piece.id, [
        {
          part_type: partType,
          transposition: selected,
          flatio: '',
          base_updated_at: loadedVersion.current,
        },
      ]);
      onPiece(updated);
      load(null);
    } catch (e) {
      if (e.status === 409 && e.data?.conflicts)
        setConflict(e.data.conflicts[0]);
      else setError(e.message || String(e));
    }
  };

  const draftOthers = async (items) => {
    const updated = await savePieceTranspositions(
      piece.id,
      items.map((i) => ({ ...i, part_type: partType })),
    ).catch((e) => {
      if (e.status === 409 && e.data?.conflicts) {
        const who = e.data.conflicts
          .map((c) => `${c.transposition} (${c.updated_by})`)
          .join(', ');
        throw new Error(
          `Someone saved ${who} after you opened this page. Untick those, or reload first.`,
        );
      }
      throw e;
    });
    onPiece(updated);
    setNotice(
      `Drafted ${items.length} transposition${items.length === 1 ? '' : 's'}. Each is marked auto-drafted until someone checks it.`,
    );
  };

  const openDraftOthers = async () => {
    const json = await editorRef.current.getJSON();
    setDraftSource({ transposition: selected, score: json });
  };

  return (
    <>
      <div className="d-flex flex-wrap align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="mb-1 text-capitalize">{partLabel}</h3>
          <p className="text-muted mb-0">
            Write the {partLabel} in whichever transposition you read best, in
            the Flat editor or by uploading MusicXML. Then let MusicCPR draft
            the rest, and check each draft.
          </p>
        </div>
        <div style={{ minWidth: '14rem' }}>
          <div className="small text-muted mb-1">
            {doneCount} of {transpositionNames.length} transpositions
          </div>
          <ProgressBar
            now={(100 * doneCount) / (transpositionNames.length || 1)}
            variant={
              doneCount === transpositionNames.length ? 'success' : 'primary'
            }
          />
        </div>
      </div>

      <Row>
        <Col lg={3} className="mb-3">
          <ListGroup>
            {transpositionNames.map((name) => (
              <ListGroup.Item
                key={name}
                action
                active={name === selected}
                onClick={() => select(name)}
              >
                <div className="fw-semibold">{name}</div>
                {name === selected ? (
                  <span className="small">
                    {rows[name]
                      ? rows[name].is_generated
                        ? 'Auto-drafted'
                        : `By ${rows[name].updated_by || '—'}`
                      : 'Not written yet'}
                  </span>
                ) : (
                  <TranspositionStatus row={rows[name]} />
                )}
              </ListGroup.Item>
            ))}
          </ListGroup>
        </Col>

        <Col lg={9}>
          <Card>
            <Card.Header className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <strong>{selected}</strong>{' '}
                {selectedRow?.is_generated && (
                  <Badge bg="warning" text="dark">
                    Auto-drafted
                  </Badge>
                )}
                <div className="small text-muted">
                  {TRANSPOSITIONS[selected]?.description}
                  {selectedRow?.updated_at &&
                    ` · saved ${timeAgo(selectedRow.updated_at)}${
                      selectedRow.updated_by
                        ? ` by ${selectedRow.updated_by}`
                        : ''
                    }`}
                </div>
              </div>
              {!locked && (
                <Form.Group controlId={`upload-${partType}`} className="mb-0">
                  <Form.Label className="small mb-0 me-2">
                    Upload MusicXML
                  </Form.Label>
                  <Form.Control
                    type="file"
                    size="sm"
                    accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml"
                    onChange={(e) => {
                      upload(e.target.files[0]);
                      e.target.value = '';
                    }}
                  />
                </Form.Group>
              )}
            </Card.Header>
            <Card.Body>
              {notice && (
                <Alert
                  variant="info"
                  dismissible
                  onClose={() => setNotice(null)}
                >
                  {notice}
                </Alert>
              )}
              {remoteNewer && (
                <Alert variant="warning">
                  {remoteNewer.updated_by || 'A collaborator'} saved a newer
                  version of this transposition while you were editing.{' '}
                  <Button
                    size="sm"
                    variant="outline-dark"
                    onClick={() => load(remoteNewer)}
                  >
                    Load theirs (discard my changes)
                  </Button>{' '}
                  <Button
                    size="sm"
                    variant="outline-danger"
                    onClick={() => save({ force: true })}
                  >
                    Keep mine
                  </Button>
                </Alert>
              )}
              {conflict && (
                <Alert variant="warning">
                  {conflict.updated_by || 'Someone'} saved this transposition{' '}
                  {timeAgo(conflict.updated_at)}, after you opened it.{' '}
                  <Button
                    size="sm"
                    variant="outline-dark"
                    onClick={() => load({ ...conflict })}
                  >
                    Load theirs (discard my changes)
                  </Button>{' '}
                  <Button
                    size="sm"
                    variant="outline-danger"
                    onClick={() => save({ force: true })}
                  >
                    Replace theirs with mine
                  </Button>
                </Alert>
              )}
              {error && (
                <Alert
                  variant="danger"
                  dismissible
                  onClose={() => setError(null)}
                >
                  {error}
                </Alert>
              )}
              {editorScore && (
                <ScoreEditor
                  apiRef={editorRef}
                  score={editorScore}
                  onChange={onEditorChange}
                  onError={(e) =>
                    setError(
                      `The score editor couldn't load this score: ${e?.message || e}`,
                    )
                  }
                />
              )}
            </Card.Body>
            {!locked && (
              <Card.Footer className="d-flex flex-wrap gap-2 align-items-center">
                <Button onClick={() => save()} disabled={saving}>
                  {saving && (
                    <Spinner size="sm" animation="border" className="me-2" />
                  )}
                  Save {selected}
                </Button>
                {selectedRow?.is_generated && (
                  <Button
                    variant="outline-success"
                    onClick={() => save({ force: false, isGenerated: false })}
                    disabled={saving}
                  >
                    <FaCheckCircle className="me-1" />
                    I&apos;ve checked this draft
                  </Button>
                )}
                <Button
                  variant="outline-primary"
                  onClick={openDraftOthers}
                  disabled={saving}
                >
                  <FaMagic className="me-1" />
                  Draft other transpositions from this
                </Button>
                {selectedRow &&
                  (confirmClear ? (
                    <ButtonGroup>
                      <Button variant="danger" onClick={clear}>
                        Really clear {selected}?
                      </Button>
                      <Button
                        variant="outline-secondary"
                        onClick={() => setConfirmClear(false)}
                      >
                        Keep it
                      </Button>
                    </ButtonGroup>
                  ) : (
                    <Button
                      variant="outline-danger"
                      onClick={() => setConfirmClear(true)}
                    >
                      Clear
                    </Button>
                  ))}
                <span className="ms-auto small text-muted">
                  {saving
                    ? 'Saving…'
                    : dirty
                      ? 'Unsaved changes (autosaves every 20 s)'
                      : savedAt
                        ? `Saved ${savedAt.toLocaleTimeString()}`
                        : ''}
                </span>
              </Card.Footer>
            )}
          </Card>

          {onNext && (
            <div className="d-flex justify-content-end mt-3">
              <Button
                variant={
                  doneCount === transpositionNames.length
                    ? 'success'
                    : 'outline-primary'
                }
                onClick={onNext}
              >
                {nextLabel}
              </Button>
            </div>
          )}
        </Col>
      </Row>

      <DraftOthersModal
        show={!!draftSource}
        onHide={() => setDraftSource(null)}
        partLabel={partLabel}
        source={draftSource}
        transpositionNames={transpositionNames}
        existing={rows}
        onDraft={draftOthers}
      />
    </>
  );
}
