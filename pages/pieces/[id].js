// The new-piece wizard for one proposed piece. Every step stays reachable so
// collaborators can work on different parts at once; the page refetches the
// piece every few seconds to show what the others have done.
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback } from 'react';
import { useQuery, useQueryClient } from 'react-query';
import Alert from 'react-bootstrap/Alert';
import Col from 'react-bootstrap/Col';
import Nav from 'react-bootstrap/Nav';
import Row from 'react-bootstrap/Row';
import Spinner from 'react-bootstrap/Spinner';
import { FaCheckCircle } from 'react-icons/fa';
import Layout from '../../components/layout';
import DetailsStep from '../../components/pieceWizard/detailsStep';
import MediaStep from '../../components/pieceWizard/mediaStep';
import PartStep from '../../components/pieceWizard/partStep';
import ProgressSummary, {
  StatusBadge,
} from '../../components/pieceWizard/progressSummary';
import ReviewStep from '../../components/pieceWizard/reviewStep';
import {
  getPieceDraft,
  getPieceDraftOptions,
  updatePieceDraft,
} from '../../api';
import { getAuth } from '../../lib/auth';
import { TRANSPOSITION_ORDER } from '../../lib/transpose';

const STEPS = [
  { key: 'details', label: 'Details & collaborators' },
  { key: 'melody', label: 'Melody' },
  { key: 'bassline', label: 'Bass line' },
  { key: 'media', label: 'Accompaniment & samples' },
  { key: 'review', label: 'Review & submit' },
];

function stepDone(key, progress) {
  const part = (t) => progress.parts.find((p) => p.part_type === t);
  switch (key) {
    case 'details':
      return true;
    case 'melody':
      return part('Melody')?.done === part('Melody')?.total;
    case 'bassline':
      return part('Bassline')?.done === part('Bassline')?.total;
    case 'media':
      return (
        progress.accompaniment &&
        progress.sample_audios >= progress.sample_audios_required
      );
    default:
      return false;
  }
}

export default function PieceWizard() {
  const router = useRouter();
  const { id } = router.query;
  const step = STEPS.some((s) => s.key === router.query.step)
    ? router.query.step
    : 'details';
  const queryClient = useQueryClient();
  const me = getAuth()?.username;

  const {
    data: piece,
    error,
    isLoading,
  } = useQuery(['pieceDraft', `${id}`], () => getPieceDraft(id), {
    enabled: !!id,
    refetchInterval: 12000,
    retry: (count, e) => e?.status !== 404 && count < 3,
  });
  const { data: options } = useQuery(
    'pieceDraftOptions',
    getPieceDraftOptions,
    {
      staleTime: Infinity,
    },
  );

  const onPiece = useCallback(
    (updated) => {
      queryClient.invalidateQueries('pieceDrafts');
      if (updated === null) {
        router.push('/pieces');
        return;
      }
      queryClient.setQueryData(['pieceDraft', `${id}`], updated);
    },
    [queryClient, id, router],
  );

  const goTo = (key) =>
    router.push(
      { pathname: router.pathname, query: { id, step: key } },
      undefined,
      {
        shallow: true,
      },
    );

  if (isLoading || !id) {
    return (
      <Layout>
        <Spinner animation="border" variant="primary" className="m-4" />
      </Layout>
    );
  }
  if (error) {
    return (
      <Layout>
        <Alert
          variant={error.status === 404 ? 'warning' : 'danger'}
          className="mt-3"
        >
          {error.status === 404
            ? 'This piece doesn’t exist, or you aren’t one of its collaborators.'
            : `Couldn’t load this piece: ${error.message}`}{' '}
          <Link href="/pieces">Back to my pieces</Link>
        </Alert>
      </Layout>
    );
  }

  const locked = piece.status !== 'draft';
  const known = options?.transpositions || [];
  const transpositionNames = [
    ...TRANSPOSITION_ORDER.filter((n) => !known.length || known.includes(n)),
    ...known.filter((n) => !TRANSPOSITION_ORDER.includes(n)),
  ];
  const partStep = (partType, next, nextLabel) => (
    <PartStep
      key={partType}
      piece={piece}
      partType={partType}
      transpositionNames={transpositionNames}
      me={me}
      locked={locked}
      onPiece={onPiece}
      onNext={() => goTo(next)}
      nextLabel={nextLabel}
    />
  );

  return (
    <Layout>
      <div className="my-3">
        <Link href="/pieces" className="small">
          ← My pieces
        </Link>
      </div>
      <Row className="mb-3 align-items-start">
        <Col md={8}>
          <h1 className="mb-1">
            {piece.name} <StatusBadge status={piece.status} />
          </h1>
          <div className="text-muted">
            {[piece.composer?.name, piece.ensemble_type]
              .filter(Boolean)
              .join(' · ')}
            {' · '}
            with {piece.contributors.map((c) => c.name).join(', ')}
          </div>
        </Col>
        <Col md={4}>
          <ProgressSummary progress={piece.progress} />
        </Col>
      </Row>
      {locked && step !== 'review' && (
        <Alert variant="info">
          This piece is{' '}
          {piece.status === 'published' ? 'published' : 'waiting for review'},
          so it can&apos;t be changed here.{' '}
          {piece.status === 'ready_for_review' && (
            <Alert.Link onClick={() => goTo('review')}>Withdraw it</Alert.Link>
          )}
          {piece.status === 'ready_for_review' && ' to make changes.'}
        </Alert>
      )}
      <Nav variant="tabs" activeKey={step} className="mb-3" onSelect={goTo}>
        {STEPS.map((s, i) => (
          <Nav.Item key={s.key}>
            <Nav.Link eventKey={s.key}>
              {i + 1}. {s.label}
              {stepDone(s.key, piece.progress) && s.key !== 'details' && (
                <FaCheckCircle
                  className="ms-1 text-success"
                  aria-label="done"
                />
              )}
            </Nav.Link>
          </Nav.Item>
        ))}
      </Nav>

      {step === 'details' && (
        <DetailsStep
          piece={piece}
          ensembleTypes={options?.ensemble_types}
          me={me}
          locked={locked}
          onSave={async (details) =>
            onPiece(await updatePieceDraft(piece.id, details))
          }
          onPiece={onPiece}
          onNext={() => goTo('melody')}
        />
      )}
      {step === 'melody' && partStep('Melody', 'bassline', 'Next: bass line')}
      {step === 'bassline' &&
        partStep('Bassline', 'media', 'Next: accompaniment & samples')}
      {step === 'media' && (
        <MediaStep
          piece={piece}
          instruments={options?.instruments || []}
          locked={locked}
          onPiece={onPiece}
          onNext={() => goTo('review')}
        />
      )}
      {step === 'review' && (
        <ReviewStep piece={piece} onPiece={onPiece} goTo={goTo} />
      )}
    </Layout>
  );
}
