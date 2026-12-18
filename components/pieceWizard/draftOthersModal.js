// Offers to draft other transpositions of a part by programmatically
// transposing one that a contributor has written.
import { useEffect, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Modal from 'react-bootstrap/Modal';
import Spinner from 'react-bootstrap/Spinner';
import Table from 'react-bootstrap/Table';
import { TRANSPOSITIONS, transposeScore } from '../../lib/transpose';

export default function DraftOthersModal({
  show,
  onHide,
  partLabel,
  source, // { transposition, score }
  transpositionNames,
  existing, // { [name]: transposition row from the API }
  onDraft, // async (items) => void
}) {
  const [rows, setRows] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!show || !source) return;
    const initial = {};
    transpositionNames
      .filter((n) => n !== source.transposition)
      .forEach((n) => {
        initial[n] = { checked: !existing[n], octave: 0 };
      });
    setRows(initial);
    setError(null);
  }, [show, source, transpositionNames, existing]);

  if (!source) return null;
  const targets = Object.keys(rows);
  const chosen = targets.filter((n) => rows[n].checked);
  const set = (name, patch) =>
    setRows((r) => ({ ...r, [name]: { ...r[name], ...patch } }));

  const draft = async () => {
    setBusy(true);
    setError(null);
    try {
      const items = chosen.map((name) => ({
        transposition: name,
        flatio: JSON.stringify(
          transposeScore(source.score, source.transposition, name, {
            octaveShift: rows[name].octave,
          }),
        ),
        is_generated: true,
        base_updated_at: existing[name]?.updated_at ?? null,
      }));
      await onDraft(items);
      onHide();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} size="lg">
      <Modal.Header closeButton>
        <Modal.Title>Draft the other {partLabel} transpositions?</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>
          MusicCPR can transpose your <strong>{source.transposition}</strong>{' '}
          version into the others. Drafts are marked <em>auto-drafted</em> until
          someone checks them, so look over the range, octave and any
          accidentals before submitting.
        </p>
        <Table size="sm" className="align-middle">
          <thead>
            <tr>
              <th aria-label="Draft" />
              <th>Transposition</th>
              <th>Now</th>
              <th>Octave</th>
            </tr>
          </thead>
          <tbody>
            {targets.map((name) => (
              <tr key={name}>
                <td>
                  <Form.Check
                    id={`draft-${name}`}
                    checked={rows[name].checked}
                    onChange={(e) => set(name, { checked: e.target.checked })}
                    aria-label={`Draft ${name}`}
                  />
                </td>
                <td>
                  <label htmlFor={`draft-${name}`} className="mb-0">
                    {name}
                    <div className="small text-muted">
                      {TRANSPOSITIONS[name]?.description}
                    </div>
                  </label>
                </td>
                <td className="small">
                  {existing[name] ? (
                    <span className="text-warning-emphasis">
                      Has a version
                      {existing[name].updated_by
                        ? ` by ${existing[name].updated_by}`
                        : ''}
                      {rows[name].checked ? ' (will be replaced)' : ''}
                    </span>
                  ) : (
                    <span className="text-muted">Empty</span>
                  )}
                </td>
                <td style={{ width: '9rem' }}>
                  <Form.Select
                    size="sm"
                    value={rows[name].octave}
                    onChange={(e) =>
                      set(name, { octave: parseInt(e.target.value, 10) })
                    }
                    aria-label={`Octave for ${name}`}
                  >
                    <option value={1}>8va (up)</option>
                    <option value={0}>As usual</option>
                    <option value={-1}>8vb (down)</option>
                  </Form.Select>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        {error && <Alert variant="danger">{error}</Alert>}
      </Modal.Body>
      <Modal.Footer>
        <Button
          variant="link"
          onClick={() =>
            setRows((r) =>
              Object.fromEntries(
                Object.entries(r).map(([n, v]) => [n, { ...v, checked: true }]),
              ),
            )
          }
        >
          Select all
        </Button>
        <Button variant="secondary" onClick={onHide}>
          Not now
        </Button>
        <Button onClick={draft} disabled={busy || chosen.length === 0}>
          {busy && <Spinner size="sm" animation="border" className="me-2" />}
          Draft {chosen.length} transposition{chosen.length === 1 ? '' : 's'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
