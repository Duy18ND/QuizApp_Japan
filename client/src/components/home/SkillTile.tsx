import React from 'react';
import { ArrowRight } from 'lucide-react';
import { CardLink, ProgressBar } from '../ui';

export interface SkillTileProps {
  to: string;
  glyph: string;
  title: string;
  meta: string;
  progress?: { value: number; max: number };
  staggerIndex?: number;
}

/** One whole-card link per skill, with optional progress. */
export function SkillTile({ to, glyph, title, meta, progress, staggerIndex = 0 }: SkillTileProps) {
  return (
    <CardLink
      to={to}
      padding="sm"
      style={{ '--stagger-i': staggerIndex } as React.CSSProperties}
      className="animate-stage-enter group flex h-full flex-col gap-2"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            lang="ja"
            aria-hidden
            className="card-glyph-badge grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-base font-bold text-primary-fg"
          >
            {glyph}
          </span>
          <span className="min-w-0 font-semibold text-fg">{title}</span>
        </span>
        <ArrowRight
          className="card-arrow-cue hidden size-3.5 shrink-0 text-primary-fg opacity-0 sm:block"
          aria-hidden
        />
      </span>
      <span className="line-clamp-2 text-xs text-muted">{meta}</span>
      {progress && progress.max > 0 && (
        <ProgressBar value={progress.value} max={progress.max} size="sm" label={`Tiến độ ${title}`} />
      )}
    </CardLink>
  );
}
