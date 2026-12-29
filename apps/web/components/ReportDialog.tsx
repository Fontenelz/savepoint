'use client';

import { REPORT_REASON_LABEL, type ReportReason, type ReportTarget } from '@savepoint/shared';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { reportAction } from '@/app/actions';
import { Icon } from './Icon';

const REASONS = Object.entries(REPORT_REASON_LABEL) as [ReportReason, string][];

/** O que está sendo denunciado, para o título ("Denunciar review de @ana"). */
const SUBJECT: Record<ReportTarget, string> = {
  USER: 'perfil',
  REVIEW: 'review',
  CHECKPOINT: 'checkpoint',
  REVIEW_COMMENT: 'resposta',
  CHECKPOINT_COMMENT: 'resposta',
};

/**
 * Diálogo de denúncia (<dialog> modal: Esc fecha e o foco fica preso nele). Motivo obrigatório,
 * detalhes opcionais (obrigatórios em "Outro motivo"). Depois de enviar, mostra o agradecimento.
 */
export function ReportDialog({
  open,
  onClose,
  targetType,
  targetId,
  owner,
}: {
  open: boolean;
  onClose: () => void;
  targetType: ReportTarget;
  targetId: string;
  /** @ de quem é o conteúdo. */
  owner: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setReason(null);
      setDetails('');
      setError(null);
      setDone(false);
      d.showModal();
      // Foco no próprio diálogo, não no X (que apareceria destacado ao abrir).
      d.focus();
    } else if (!open && d.open) d.close();
  }, [open]);

  const submit = () =>
    start(async () => {
      if (!reason) return;
      setError(null);
      const res = await reportAction({ targetType, targetId, reason, details: details.trim() || null });
      if (res.ok) setDone(true);
      else setError(res.error);
    });

  const needsDetails = reason === 'OTHER' && details.trim().length < 5;

  return (
    <dialog
      ref={ref}
      className="report-dialog"
      tabIndex={-1}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="report-head">
        <strong id={titleId}>{done ? 'Denúncia enviada' : `Denunciar ${SUBJECT[targetType]} de @${owner}`}</strong>
        <button type="button" className="report-close" aria-label="Fechar" onClick={onClose}>
          <Icon name="x" size={16} />
        </button>
      </div>
      {done ? (
        <div className="report-done">
          <p>Obrigado por avisar. Vamos analisar, e @{owner} não fica sabendo quem denunciou.</p>
          <p className="muted">Se não quiser mais ver essa pessoa, você pode bloqueá-la no perfil dela.</p>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Fechar
          </button>
        </div>
      ) : (
        <form
          className="report-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <fieldset>
            <legend>Qual é o problema?</legend>
            {REASONS.map(([value, label]) => (
              <label key={value} className={`report-reason ${reason === value ? 'on' : ''}`}>
                <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="report-details">
            <span>
              Detalhes <span className="muted">{reason === 'OTHER' ? '(obrigatório)' : '(opcional)'}</span>
            </span>
            <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} rows={3} />
          </label>
          {error && <p className="form-error">{error}</p>}
          <div className="report-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-danger" disabled={!reason || needsDetails || pending}>
              {pending ? 'Enviando…' : 'Enviar denúncia'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

/** Botão pequeno (ícone) que abre o diálogo: respostas, reviews e checkpoints. */
export function ReportButton({
  targetType,
  targetId,
  owner,
  className = 'report-btn',
}: {
  targetType: ReportTarget;
  targetId: string;
  owner: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={`Denunciar ${SUBJECT[targetType]} de @${owner}`}
        title="Denunciar"
        onClick={() => setOpen(true)}
      >
        <Icon name="warning" size={14} />
      </button>
      <ReportDialog open={open} onClose={() => setOpen(false)} targetType={targetType} targetId={targetId} owner={owner} />
    </>
  );
}
