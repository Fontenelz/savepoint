'use client';

import type { ReviewComment, UserSummary } from '@savepoint/shared';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import {
  addCheckpointCommentAction,
  addCommentAction,
  deleteCheckpointCommentAction,
  deleteCommentAction,
  getCheckpointCommentsAction,
  getCommentsAction,
} from '@/app/actions';
import { relativeTime } from '@/lib/format';
import { Avatar } from './bits';
import { Icon } from './Icon';
import { ReportButton } from './ReportDialog';

const ACTIONS = {
  review: { get: getCommentsAction, add: addCommentAction, remove: deleteCommentAction },
  checkpoint: { get: getCheckpointCommentsAction, add: addCheckpointCommentAction, remove: deleteCheckpointCommentAction },
};

/**
 * Botão "respostas" + conversa da review ou do checkpoint. As respostas só são carregadas
 * quando a pessoa abre a conversa (não pesa nas listagens).
 * `defaultOpen` = página do item (post): caixa de resposta no topo e respostas embaixo, como no X.
 */
export function ReviewThread({
  logId,
  initialCount,
  canReply,
  children,
  target = 'review',
  defaultOpen = false,
  viewer,
  replyTo,
}: {
  logId: string;
  initialCount: number;
  canReply: boolean;
  target?: 'review' | 'checkpoint';
  defaultOpen?: boolean;
  /** Quem está logado: a foto aparece na caixa de resposta. */
  viewer?: UserSummary | null;
  /** @ de quem escreveu o item ("Respondendo a @fulano"). */
  replyTo?: string;
  /** Itens do rodapé (curtir, data...) exibidos ao lado do botão. */
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [comments, setComments] = useState<ReviewComment[] | null>(null);
  const [count, setCount] = useState(initialCount);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [focusComposer, setFocusComposer] = useState(false);
  const actions = ACTIONS[target];
  const page = defaultOpen;

  function load() {
    start(async () => {
      const res = await actions.get(logId);
      if (res.ok) {
        setComments(res.data);
        setCount(res.data.length);
      } else setError(res.error);
    });
  }

  // Página do item: a conversa já vem aberta (carrega ao montar, sem roubar o foco).
  useEffect(() => {
    if (defaultOpen) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle() {
    // Na página, o botão de respostas só leva o foco para a caixa de resposta.
    if (page) return setFocusComposer(true);
    const next = !open;
    setOpen(next);
    if (next && comments === null) load();
    if (next) setFocusComposer(true);
  }

  async function send(body: string) {
    setError(null);
    const res = await actions.add(logId, body);
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    setComments((c) => [...(c ?? []), res.data]);
    setCount((n) => n + 1);
    return true;
  }

  function remove(id: string) {
    if (!confirm('Apagar esta resposta?')) return;
    start(async () => {
      const res = await actions.remove(id);
      if (!res.ok) return setError(res.error);
      setComments((c) => (c ?? []).filter((x) => x.id !== id));
      setCount((n) => n - 1);
    });
  }

  const label = `${count} ${count === 1 ? 'resposta' : 'respostas'}`;

  const composer = canReply ? (
    <ReplyBox
      viewer={viewer}
      replyTo={replyTo}
      onSend={send}
      autoFocus={focusComposer}
      onFocused={() => setFocusComposer(false)}
    />
  ) : (
    <p className="muted thread-empty">
      <Link href="/login" className="text-link">
        Entre
      </Link>{' '}
      para responder.
    </p>
  );

  const list =
    comments === null ? (
      <p className="muted thread-empty">Carregando…</p>
    ) : comments.length === 0 ? (
      page ? null : <p className="muted thread-empty">Nenhuma resposta ainda.</p>
    ) : (
      <ul className="thread-list">
        {comments.map((c) => (
          <li key={c.id} className="thread-item">
            <Link href={`/u/${c.user.username}`}>
              <Avatar user={c.user} size={page ? 40 : 26} />
            </Link>
            <div>
              <div className="thread-meta">
                <Link href={`/u/${c.user.username}`}>{c.user.displayName}</Link>
                {page && <span className="thread-handle">@{c.user.username}</span>}
                <span>{relativeTime(c.createdAt)}</span>
                {viewer && viewer.id !== c.user.id && (
                  <ReportButton
                    targetType={target === 'review' ? 'REVIEW_COMMENT' : 'CHECKPOINT_COMMENT'}
                    targetId={c.id}
                    owner={c.user.username}
                    className="thread-report"
                  />
                )}
                {c.canDelete && (
                  <button type="button" className="thread-delete" onClick={() => remove(c.id)} aria-label="Apagar resposta">
                    <Icon name="trash" size={12} />
                  </button>
                )}
              </div>
              <p className="thread-body">{c.body}</p>
            </div>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <div className="review-foot">
        {children}
        <button
          type="button"
          className={`reply-btn ${open && !page ? 'on' : ''}`}
          onClick={toggle}
          aria-expanded={page ? undefined : open}
          aria-label={page ? `Responder (${label})` : open ? 'Fechar respostas' : `Ver respostas (${label})`}
          title={label}
        >
          <Icon name="chat" size={16} /> <span>{count}</span>
        </button>
      </div>

      {open && (
        <div className={`thread ${page ? 'thread--page' : ''}`}>
          {/* Como no X: na página do item a caixa de resposta vem antes das respostas. */}
          {page && composer}
          {error && <div className="form-error">{error}</div>}
          {list}
          {!page && composer}
        </div>
      )}
    </>
  );
}

/**
 * Caixa de resposta no estilo do X: uma linha (foto + "Escreva sua resposta" + Responder apagado);
 * ao tocar, expande — mostra "Respondendo a @fulano", o campo cresce e o botão desce.
 */
function ReplyBox({
  viewer,
  replyTo,
  onSend,
  autoFocus,
  onFocused,
}: {
  viewer?: UserSummary | null;
  replyTo?: string;
  onSend: (body: string) => Promise<boolean>;
  autoFocus: boolean;
  onFocused: () => void;
}) {
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const expanded = focused || text.length > 0;
  const canSend = text.trim().length > 0 && !sending;

  useEffect(() => {
    if (!autoFocus) return;
    input.current?.focus();
    onFocused();
  }, [autoFocus, onFocused]);

  // O campo cresce com o texto (sem barra de rolagem).
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text, expanded]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const ok = await onSend(body);
    setSending(false);
    if (ok) {
      setText('');
      setFocused(false);
      input.current?.blur();
    }
  }

  const button = (
    <button type="submit" className="btn btn-primary btn-sm reply-box-send" disabled={!canSend}>
      {sending ? 'Enviando…' : 'Responder'}
    </button>
  );

  return (
    <form className={`reply-box ${expanded ? 'expanded' : ''}`} onSubmit={submit}>
      {viewer && <Avatar user={viewer} size={36} />}
      <div className="reply-box-main">
        {expanded && replyTo && (
          <p className="reply-box-to muted">
            Respondendo a <Link href={`/u/${replyTo}`} className="text-link">@{replyTo}</Link>
          </p>
        )}
        <textarea
          ref={input}
          value={text}
          rows={1}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          // Vazio, volta a ser uma linha (como no X); com texto, continua aberto.
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          }}
          placeholder="Escreva sua resposta"
          maxLength={2000}
          aria-label="Sua resposta"
        />
        {expanded && <div className="reply-box-actions">{button}</div>}
      </div>
      {!expanded && button}
    </form>
  );
}
