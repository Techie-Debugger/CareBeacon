import { AlertOctagon, AlertTriangle, CheckCircle2, HelpCircle, Info } from 'lucide-react';
import type { RiskLevel } from '@/shared/validation/triage-plan-schema';

const RISK_STYLES: Readonly<
  Record<
    RiskLevel,
    {
      readonly label: string;
      readonly classes: string;
      readonly Icon: typeof AlertOctagon;
    }
  >
> = {
  CRITICAL: {
    label: 'CRITICAL — IMMEDIATE ESCALATION',
    classes: 'border-2 border-red-800 bg-rose-950/60 text-rose-200',
    Icon: AlertOctagon,
  },
  HIGH: {
    label: 'HIGH PRIORITY',
    classes: 'border-2 border-amber-700 bg-amber-950/60 text-amber-200',
    Icon: AlertTriangle,
  },
  MODERATE: {
    label: 'MODERATE RISK',
    classes: 'border border-blue-700 bg-sky-950/60 text-sky-200',
    Icon: Info,
  },
  LOW: {
    label: 'LOW BASELINE RISK',
    classes: 'border border-emerald-700 bg-emerald-950/60 text-emerald-200',
    Icon: CheckCircle2,
  },
  UNKNOWN: {
    label: 'UNCERTAIN — VERIFY DETAILS',
    classes: 'border-2 border-dashed border-slate-600 bg-slate-800 text-slate-100',
    Icon: HelpCircle,
  },
};

/** RiskBadge exported symbol. */
export function RiskBadge(props: { readonly level: RiskLevel }) {
  const style = RISK_STYLES[props.level];
  const IconComponent = style.Icon;

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-md px-3 py-1 text-xs font-bold tracking-wide ${style.classes}`}
    >
      <IconComponent className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  );
}
