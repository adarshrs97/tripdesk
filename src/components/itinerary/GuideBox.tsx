import React from 'react';
import { Lightbulb, ArrowRight } from 'lucide-react';

export const TOTAL_STEPS = 6;

interface GuideBoxProps {
  step: number;
  title: string;
  todo: React.ReactNode;
  next: React.ReactNode;
}

/** Friendly "what to do here" box shown at the top of every wizard step. */
export const GuideBox: React.FC<GuideBoxProps> = ({ step, title, todo, next }) => (
  <div className="rounded-xl border border-brand/30 bg-brand/5 p-4 flex gap-3" role="note">
    <div className="w-9 h-9 rounded-full bg-brand text-white flex items-center justify-center shrink-0">
      <Lightbulb className="w-5 h-5" aria-hidden="true" />
    </div>
    <div className="space-y-1.5 text-sm min-w-0">
      <div className="text-[11px] font-bold uppercase tracking-wider text-brand">Step {step} of {TOTAL_STEPS}</div>
      <div className="font-bold text-ink text-base">{title}</div>
      <div className="text-ink">{todo}</div>
      <div className="flex items-start gap-1.5 text-ink-soft text-xs">
        <ArrowRight className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
        <span><span className="font-semibold">Next:</span> {next}</span>
      </div>
    </div>
  </div>
);
