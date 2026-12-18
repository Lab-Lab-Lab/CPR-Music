// Start proposing a new piece: its details first, then the wizard.
import { useRouter } from 'next/router';
import { useQuery, useQueryClient } from 'react-query';
import Card from 'react-bootstrap/Card';
import Layout from '../../components/layout';
import { PieceDetailsForm } from '../../components/pieceWizard/detailsStep';
import { createPieceDraft, getPieceDraftOptions } from '../../api';

export default function NewPiece() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: options } = useQuery(
    'pieceDraftOptions',
    getPieceDraftOptions,
    {
      staleTime: Infinity,
    },
  );

  const create = async (details) => {
    const piece = await createPieceDraft(details);
    queryClient.setQueryData(['pieceDraft', `${piece.id}`], piece);
    queryClient.invalidateQueries('pieceDrafts');
    router.push(`/pieces/${piece.id}?step=details`);
  };

  return (
    <Layout>
      <h1 className="my-3">Propose a new piece</h1>
      <Card style={{ maxWidth: '48rem' }}>
        <Card.Body>
          <p className="text-muted">
            Start with the basics. Next you&apos;ll invite collaborators and add
            the melody and bass line in all eight transpositions, an
            accompaniment and sample recordings. Everything saves as you go, so
            you can come back any time from <strong>My pieces</strong>.
          </p>
          <PieceDetailsForm
            ensembleTypes={options?.ensemble_types}
            onSubmit={create}
            submitLabel="Start this piece"
          />
        </Card.Body>
      </Card>
    </Layout>
  );
}
