'use client';

import { Download, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { VerifiedActionPlan } from '@/shared/validation/triage-plan-schema';

function triggerJsonDownload(plan: VerifiedActionPlan, confirmedIds: readonly string[]) {
  const exportPayload = {
    exportedAt: new Date().toISOString(),
    humanConfirmedActionIds: confirmedIds,
    plan,
  };
  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `carebeacon-brief-${plan.requestId.slice(0, 8)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function trapTabWithinDialog(event: KeyboardEvent, dialogEl: HTMLDivElement | null): void {
  if (event.key !== 'Tab' || !dialogEl) {
    return;
  }
  const focusable = Array.from(
    dialogEl.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) {
    return;
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function useDialogKeyboard(
  open: boolean,
  onClose: () => void,
  focusTarget: React.RefObject<HTMLButtonElement | null>,
  dialogRef: React.RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    if (!open) {
      return;
    }
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    focusTarget.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      trapTabWithinDialog(event, dialogRef.current);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [open, onClose, focusTarget, dialogRef]);
}

function DialogBodyAndActions(props: {
  readonly plan: VerifiedActionPlan;
  readonly confirmedActionIds: readonly string[];
  readonly onClose: () => void;
  readonly onExportConfirmed: () => void;
}) {
  return (
    <>
      <p id="confirm-dialog-desc" className="mt-2 text-sm text-slate-300">
        By exporting this brief, you confirm that you have reviewed the verification evidence,
        missing details, and safety limitations. CareBeacon does not transmit this brief
        automatically.
      </p>
      <div className="mt-4 rounded-md border border-slate-700 bg-slate-950 p-3 text-xs text-slate-200">
        <p>
          <span className="font-semibold">Risk Level:</span> {props.plan.riskLevel}
        </p>
        <p className="mt-1">
          <span className="font-semibold">Confirmed Checkpoints:</span>{' '}
          {props.confirmedActionIds.length} selected
        </p>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={props.onClose}
          className="min-h-10 rounded-md border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-slate-800"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            triggerJsonDownload(props.plan, props.confirmedActionIds);
            props.onExportConfirmed();
          }}
          className="inline-flex min-h-10 items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Download Action Brief (JSON)
        </button>
      </div>
    </>
  );
}

interface ActionConfirmDialogProps {
  readonly open: boolean;
  readonly plan: VerifiedActionPlan;
  readonly confirmedActionIds: readonly string[];
  readonly onClose: () => void;
  readonly onExportConfirmed: () => void;
}

function ActionConfirmDialogContent(props: Omit<ActionConfirmDialogProps, 'open'>) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogKeyboard(true, props.onClose, closeButtonRef, dialogRef);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h3 id="confirm-dialog-title" className="text-lg font-bold text-slate-100">
            Confirm &amp; Export Verified Action Brief
          </h3>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={props.onClose}
            aria-label="Close confirmation dialog"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <DialogBodyAndActions
          plan={props.plan}
          confirmedActionIds={props.confirmedActionIds}
          onClose={props.onClose}
          onExportConfirmed={props.onExportConfirmed}
        />
      </div>
    </div>
  );
}

/** ActionConfirmDialog exported symbol. */
export function ActionConfirmDialog(props: ActionConfirmDialogProps) {
  if (!props.open) {
    return null;
  }
  return (
    <ActionConfirmDialogContent
      plan={props.plan}
      confirmedActionIds={props.confirmedActionIds}
      onClose={props.onClose}
      onExportConfirmed={props.onExportConfirmed}
    />
  );
}
