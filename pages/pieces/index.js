// "My pieces": every piece the signed-in user is helping propose, with how
// far each has got.
import Link from 'next/link';
import { useQuery } from 'react-query';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Row from 'react-bootstrap/Row';
import Spinner from 'react-bootstrap/Spinner';
import Layout from '../../components/layout';
import ProgressSummary, {
  StatusBadge,
} from '../../components/pieceWizard/progressSummary';
import { getPieceDrafts } from '../../api';

export default function MyPieces() {
  const {
    data: pieces,
    error,
    isLoading,
  } = useQuery('pieceDrafts', getPieceDrafts, {
    refetchInterval: 30000,
  });

  return (
    <Layout>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 my-3">
        <div>
          <h1 className="mb-1">My pieces</h1>
          <p className="text-muted mb-0">
            Help grow the MusicCPR library: propose a piece with its melody,
            bass line, accompaniment and sample recordings. Invite collaborators
            to share the work.
          </p>
        </div>
        <Link href="/pieces/new" passHref legacyBehavior>
          <Button variant="success">+ Propose a new piece</Button>
        </Link>
      </div>
      {isLoading && <Spinner animation="border" variant="primary" />}
      {error && (
        <Alert variant="danger">
          Couldn&apos;t load your pieces: {error.message}
        </Alert>
      )}
      {pieces && pieces.length === 0 && (
        <Card body className="text-center text-muted">
          You aren&apos;t working on any pieces yet. Start one, or ask a
          collaborator to add your username to theirs.
        </Card>
      )}
      <Row xs={1} md={2} xl={3} className="g-3">
        {(pieces || []).map((piece) => (
          <Col key={piece.id}>
            <Card className="h-100">
              <Card.Body>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <Card.Title className="mb-1">{piece.name}</Card.Title>
                  <StatusBadge status={piece.status} />
                </div>
                <Card.Subtitle className="mb-3 text-muted small">
                  {[piece.composer?.name, piece.ensemble_type]
                    .filter(Boolean)
                    .join(' · ')}
                  <br />
                  With {piece.contributors.map((c) => c.name).join(', ')}
                </Card.Subtitle>
                <ProgressSummary progress={piece.progress} compact />
              </Card.Body>
              <Card.Footer className="d-flex align-items-center">
                <span className="small text-muted">
                  {piece.updated_at &&
                    `Updated ${new Date(piece.updated_at).toLocaleString()}`}
                </span>
                <Link href={`/pieces/${piece.id}`} passHref legacyBehavior>
                  <Button size="sm" className="ms-auto">
                    {piece.status === 'draft' ? 'Continue' : 'Open'}
                  </Button>
                </Link>
              </Card.Footer>
            </Card>
          </Col>
        ))}
      </Row>
    </Layout>
  );
}
