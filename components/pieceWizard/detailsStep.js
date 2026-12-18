// Wizard step: the piece's details and who is working on it. Also used, with
// no piece yet, to start a new one.
import { useEffect, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import InputGroup from 'react-bootstrap/InputGroup';
import ListGroup from 'react-bootstrap/ListGroup';
import Row from 'react-bootstrap/Row';
import Spinner from 'react-bootstrap/Spinner';
import { addPieceContributor, removePieceContributor } from '../../api';

function fieldErrors(error) {
  if (!error?.data || typeof error.data !== 'object') return {};
  return error.data;
}

export function PieceDetailsForm({
  piece,
  ensembleTypes,
  locked,
  onSubmit,
  submitLabel,
}) {
  const [form, setForm] = useState({
    name: piece?.name || '',
    composerName: piece?.composer?.name || '',
    composerUrl: piece?.composer?.url || '',
    ensemble_type: piece?.ensemble_type || '',
    video: piece?.video || '',
  });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!form.ensemble_type && ensembleTypes?.length) {
      setForm((f) => ({ ...f, ensemble_type: ensembleTypes[0] }));
    }
  }, [ensembleTypes]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (field) => (e) => {
    setSaved(false);
    setForm((f) => ({ ...f, [field]: e.target.value }));
  };
  const errors = fieldErrors(error);

  const submit = async (e) => {
    e.preventDefault();
    setTried(true);
    if (!form.name.trim() || !form.ensemble_type) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        name: form.name.trim(),
        ensemble_type: form.ensemble_type,
        composer: form.composerName.trim()
          ? { name: form.composerName.trim(), url: form.composerUrl.trim() }
          : null,
        video: form.video.trim(),
      });
      setSaved(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Form onSubmit={submit} noValidate>
      <fieldset disabled={locked}>
        <Form.Group className="mb-3" controlId="piece-name">
          <Form.Label>Piece name</Form.Label>
          <Form.Control
            value={form.name}
            onChange={set('name')}
            isInvalid={(tried && !form.name.trim()) || !!errors.name}
            placeholder="e.g. Simple Gifts"
          />
          <Form.Control.Feedback type="invalid">
            {errors.name || 'Give the piece a name.'}
          </Form.Control.Feedback>
        </Form.Group>
        <Row>
          <Col md={6}>
            <Form.Group className="mb-3" controlId="composer-name">
              <Form.Label>Composer</Form.Label>
              <Form.Control
                value={form.composerName}
                onChange={set('composerName')}
                placeholder="e.g. Joseph Brackett"
              />
            </Form.Group>
          </Col>
          <Col md={6}>
            <Form.Group className="mb-3" controlId="composer-url">
              <Form.Label>Composer link (optional)</Form.Label>
              <Form.Control
                type="url"
                value={form.composerUrl}
                onChange={set('composerUrl')}
                isInvalid={!!errors.composer?.url}
              />
              <Form.Control.Feedback type="invalid">
                {errors.composer?.url}
              </Form.Control.Feedback>
            </Form.Group>
          </Col>
        </Row>
        <Row>
          <Col md={6}>
            <Form.Group className="mb-3" controlId="ensemble-type">
              <Form.Label>Ensemble</Form.Label>
              <Form.Select
                value={form.ensemble_type}
                onChange={set('ensemble_type')}
                isInvalid={!!errors.ensemble_type}
              >
                {(ensembleTypes || []).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Form.Select>
              <Form.Control.Feedback type="invalid">
                {errors.ensemble_type}
              </Form.Control.Feedback>
            </Form.Group>
          </Col>
          <Col md={6}>
            <Form.Group className="mb-3" controlId="video">
              <Form.Label>Performance video link (optional)</Form.Label>
              <Form.Control
                type="url"
                value={form.video}
                onChange={set('video')}
                isInvalid={!!errors.video}
              />
              <Form.Control.Feedback type="invalid">
                {errors.video}
              </Form.Control.Feedback>
            </Form.Group>
          </Col>
        </Row>
        {error && !Object.keys(errors).some((k) => k !== 'detail') && (
          <Alert variant="danger">{error.message}</Alert>
        )}
        <Button type="submit" disabled={busy}>
          {busy && <Spinner size="sm" animation="border" className="me-2" />}
          {submitLabel}
        </Button>
        {saved && <span className="ms-3 text-success small">Saved</span>}
      </fieldset>
    </Form>
  );
}

export function Contributors({ piece, me, onPiece }) {
  const [username, setUsername] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const add = async (e) => {
    e.preventDefault();
    if (!username.trim()) return;
    setBusy(true);
    setError(null);
    try {
      onPiece(await addPieceContributor(piece.id, username.trim()));
      setUsername('');
    } catch (err) {
      setError(err.data?.username?.[0] || err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (who) => {
    setError(null);
    try {
      const updated = await removePieceContributor(piece.id, who);
      if (updated) onPiece(updated);
      else onPiece(null); // removed myself
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <p className="text-muted small">
        Everyone listed can edit every part of this piece. Add a collaborator by
        their MusicCPR username.
      </p>
      <ListGroup className="mb-3">
        {piece.contributors.map((c) => (
          <ListGroup.Item
            key={c.username}
            className="d-flex align-items-center"
          >
            <span>
              {c.name}
              {c.name !== c.username && (
                <span className="text-muted small"> ({c.username})</span>
              )}
              {c.username === piece.created_by && (
                <span className="text-muted small"> · started this piece</span>
              )}
              {c.username === me && (
                <span className="text-muted small"> · you</span>
              )}
            </span>
            {piece.contributors.length > 1 && (
              <Button
                size="sm"
                variant="link"
                className="ms-auto text-danger"
                onClick={() => remove(c.username)}
              >
                {c.username === me ? 'Leave' : 'Remove'}
              </Button>
            )}
          </ListGroup.Item>
        ))}
      </ListGroup>
      <Form onSubmit={add}>
        <InputGroup>
          <Form.Control
            placeholder="Username"
            aria-label="Collaborator's username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            isInvalid={!!error}
          />
          <Button type="submit" variant="outline-primary" disabled={busy}>
            Add collaborator
          </Button>
          <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
        </InputGroup>
      </Form>
    </>
  );
}

export default function DetailsStep({
  piece,
  ensembleTypes,
  me,
  locked,
  onSave,
  onPiece,
  onNext,
}) {
  return (
    <Row>
      <Col lg={7} className="mb-3">
        <Card>
          <Card.Header>Piece details</Card.Header>
          <Card.Body>
            <PieceDetailsForm
              piece={piece}
              ensembleTypes={ensembleTypes}
              locked={locked}
              onSubmit={onSave}
              submitLabel="Save details"
            />
          </Card.Body>
        </Card>
      </Col>
      <Col lg={5} className="mb-3">
        <Card>
          <Card.Header>Collaborators</Card.Header>
          <Card.Body>
            <Contributors piece={piece} me={me} onPiece={onPiece} />
          </Card.Body>
        </Card>
        <div className="d-flex justify-content-end mt-3">
          <Button onClick={onNext}>Next: melody</Button>
        </div>
      </Col>
    </Row>
  );
}
