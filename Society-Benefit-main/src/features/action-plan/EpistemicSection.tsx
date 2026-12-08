'use client';

import { useState } from 'react';
import type { EpistemicItem } from '@/shared/validation/triage-plan-schema';

type FilterBucket = 'ALL' | EpistemicItem['bucket'];

const BUCKET_LABELS: Readonly<Record<FilterBucket, string>> = {
  ALL: 'All Provenance',
  VERIFIED_FACT: 'Verified Facts',
  USER_REPORTED: 'User-Reported',
  MODEL_INFERENCE: 'AI Inferences',
  UNKNOWN_INFORMATION: 'Missing Info',
};

const BUCKET_BADGE_CLASS: Readonly<Record<EpistemicItem['bucket'], string>> = {
  VERIFIED_FACT: 'border-emerald-700 bg-emerald-950/60 text-emerald-200',
  USER_REPORTED: 'border-slate-500 bg-slate-800 text-slate-100',
  MODEL_INFERENCE: 'border-blue-700 bg-sky-950/60 text-sky-200',
  UNKNOWN_INFORMATION: 'border-amber-700 bg-amber-950/60 text-amber-200',
};

function EpistemicRow(props: { readonly item: EpistemicItem }) {
  const { item } = props;
  return (
    <li className="rounded-md border border-slate-700 bg-slate-900 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-bold ${BUCKET_BADGE_CLASS[item.bucket]}`}
        >
          {BUCKET_LABELS[item.bucket]}
        </span>
        <span className="text-xs text-slate-300">{item.sourceReference}</span>
      </div>
      <p className="mt-1.5 text-slate-100">{item.statement}</p>
    </li>
  );
}

function isFilterBucket(key: string): key is FilterBucket {
  return key in BUCKET_LABELS;
}

/** EpistemicSection exported symbol. */
export function EpistemicSection(props: { readonly items: readonly EpistemicItem[] }) {
  const [filter, setFilter] = useState<FilterBucket>('ALL');
  const visibleItems =
    filter === 'ALL' ? props.items : props.items.filter((item) => item.bucket === filter);

  return (
    <div className="space-y-3">
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Filter provenance by certainty category"
      >
        {Object.keys(BUCKET_LABELS)
          .filter(isFilterBucket)
          .map((bucket) => (
            <button
              key={bucket}
              type="button"
              aria-pressed={filter === bucket}
              onClick={() => {
                setFilter(bucket);
              }}
              className={`min-h-9 rounded-md border px-3 py-1 text-xs font-semibold ${
                filter === bucket
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {BUCKET_LABELS[bucket]}
            </button>
          ))}
      </div>
      {visibleItems.length === 0 ? (
        <p className="text-sm text-slate-300">No items recorded under {BUCKET_LABELS[filter]}.</p>
      ) : (
        <ul className="space-y-2">
          {visibleItems.map((item) => (
            <EpistemicRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}
