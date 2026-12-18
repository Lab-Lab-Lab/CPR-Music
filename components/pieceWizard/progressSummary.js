// How far a proposed piece is towards being ready for review.
import Badge from 'react-bootstrap/Badge';
import ProgressBar from 'react-bootstrap/ProgressBar';
import { FaCheckCircle, FaRegCircle } from 'react-icons/fa';

export const STATUS_LABELS = {
  draft: { label: 'Draft', bg: 'secondary' },
  ready_for_review: { label: 'Ready for review', bg: 'info' },
  published: { label: 'Published', bg: 'success' },
};

export function StatusBadge({ status }) {
  const s = STATUS_LABELS[status] || { label: status, bg: 'secondary' };
  return <Badge bg={s.bg}>{s.label}</Badge>;
}

const PART_NAMES = { Melody: 'Melody', Bassline: 'Bass line' };

function Item({ done, children }) {
  return (
    <li className={done ? 'text-success' : 'text-body'}>
      {done ? (
        <FaCheckCircle className="me-1" />
      ) : (
        <FaRegCircle className="me-1 text-muted" />
      )}
      {children}
    </li>
  );
}

export function progressItems(progress) {
  return [
    ...progress.parts.map((p) => ({
      key: p.part_type,
      step: p.part_type === 'Melody' ? 'melody' : 'bassline',
      done: p.done === p.total,
      label: `${PART_NAMES[p.part_type] || p.part_type}: ${p.done}/${p.total} transpositions`,
      missing: p.missing,
    })),
    {
      key: 'accompaniment',
      step: 'media',
      done: progress.accompaniment,
      label: progress.accompaniment
        ? 'Accompaniment'
        : 'Accompaniment: not uploaded',
    },
    {
      key: 'samples',
      step: 'media',
      done: progress.sample_audios >= progress.sample_audios_required,
      label: `Sample audio: ${progress.sample_audios}/${progress.sample_audios_required}`,
    },
  ];
}

export default function ProgressSummary({ progress, compact = false }) {
  const pct = Math.round(
    (100 * progress.steps_done) / (progress.steps_total || 1),
  );
  return (
    <div>
      <ProgressBar
        now={pct}
        label={compact ? undefined : `${pct}%`}
        variant={progress.complete ? 'success' : 'primary'}
        className="mb-2"
        style={compact ? { height: '0.5rem' } : undefined}
        aria-label={`${pct}% complete`}
      />
      <ul className="list-unstyled small mb-0">
        {progressItems(progress).map((i) => (
          <Item key={i.key} done={i.done}>
            {i.label}
          </Item>
        ))}
      </ul>
    </div>
  );
}
