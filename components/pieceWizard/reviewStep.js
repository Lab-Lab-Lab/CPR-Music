// Wizard step: check everything is there and mark the piece ready for review.
import { useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import ListGroup from 'react-bootstrap/ListGroup';
import Spinner from 'react-bootstrap/Spinner';
import {
  FaCheckCircle,
  FaExclamationTriangle,
  FaRegCircle,
} from 'react-icons/fa';
import { submitPieceDraft, withdrawPieceDraft } from '../../api';
import { progressItems } from './progressSummary';

export default function ReviewStep({ piece, onPiece, goTo }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { progress } = piece;
  const items = progressItems(progress);
  const unchecked = piece.parts.flatMap((p) =>
    p.transpositions
      .filter((t) => t.is_generated)
      .map((t) => ({ part: p.part_type, transposition: t.transposition })),
  );

  const act = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      onPiece(await fn(piece.id));
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Card.Header>Ready for review?</Card.Header>
      <Card.Body>
        <ListGroup className="mb-3">
          {items.map((i) => (
            <ListGroup.Item key={i.key} className="d-flex align-items-center">
              {i.done ? (
                <FaCheckCircle className="text-success me-2" />
              ) : (
                <FaRegCircle className="text-muted me-2" />
              )}
              <span>
                {i.label}
                {!i.done && i.missing?.length > 0 && (
                  <div className="small text-muted">
                    Missing: {i.missing.join(', ')}
                  </div>
                )}
              </span>
              {!i.done && piece.status === 'draft' && (
                <Button
                  size="sm"
                  variant="link"
                  className="ms-auto"
                  onClick={() => goTo(i.step)}
                >
                  Go there
                </Button>
              )}
            </ListGroup.Item>
          ))}
        </ListGroup>

        {unchecked.length > 0 && (
          <Alert variant="warning">
            <FaExclamationTriangle className="me-2" />
            {unchecked.length} auto-drafted transposition
            {unchecked.length === 1 ? ' hasn’t' : 's haven’t'} been checked by
            anyone yet:{' '}
            {unchecked
              .map(
                (u) =>
                  `${u.part === 'Bassline' ? 'bass line' : 'melody'} ${u.transposition}`,
              )
              .join(', ')}
            . You can still submit; reviewers will see which ones are
            auto-drafted.
          </Alert>
        )}
        {error && <Alert variant="danger">{error}</Alert>}

        {piece.status === 'draft' && (
          <>
            <Button
              variant="success"
              disabled={!progress.complete || busy}
              onClick={() => act(submitPieceDraft)}
            >
              {busy && (
                <Spinner size="sm" animation="border" className="me-2" />
              )}
              Mark ready for review
            </Button>
            {!progress.complete && (
              <span className="ms-3 small text-muted">
                Finish the items above first.
              </span>
            )}
          </>
        )}
        {piece.status === 'ready_for_review' && (
          <>
            <Alert variant="info">
              This piece is waiting for review
              {piece.submitted_at &&
                ` (since ${new Date(piece.submitted_at).toLocaleString()})`}
              . It can&apos;t be edited unless you withdraw it.
            </Alert>
            <Button
              variant="outline-secondary"
              disabled={busy}
              onClick={() => act(withdrawPieceDraft)}
            >
              Withdraw to make changes
            </Button>
          </>
        )}
        {piece.status === 'published' && (
          <Alert variant="success">
            This piece has been published. Teachers can now use it.
          </Alert>
        )}
      </Card.Body>
    </Card>
  );
}
