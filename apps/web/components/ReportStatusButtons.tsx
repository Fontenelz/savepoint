'use client';

import type { ReportStatus } from '@savepoint/shared';
import { useTransition } from 'react';
import { setReportStatusAction } from '@/app/actions';

export function ReportStatusButtons({ id, status }: { id: string; status: ReportStatus }) {
  const [pending, start] = useTransition();
  const set = (s: ReportStatus) =>
    start(async () => {
      await setReportStatusAction(id, s);
    });
  if (status !== 'OPEN') {
    return (
      <button type="button" className="btn btn-sm" disabled={pending} onClick={() => set('OPEN')}>
        Reabrir
      </button>
    );
  }
  return (
    <>
      <button type="button" className="btn btn-sm btn-primary" disabled={pending} onClick={() => set('RESOLVED')}>
        Resolvida
      </button>
      <button type="button" className="btn btn-sm" disabled={pending} onClick={() => set('DISMISSED')}>
        Descartar
      </button>
    </>
  );
}
