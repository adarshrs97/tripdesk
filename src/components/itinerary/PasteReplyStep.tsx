import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Copy } from 'lucide-react';
import { buildContinuePrompt, buildFixPrompt } from '../../engine/itinerary/prompt';
import { stripPrices } from '../../engine/itinerary/checks';
import { ItineraryContent, ItineraryInputs } from '../../engine/itinerary/types';
import { GuideBox } from './GuideBox';
import { FallbackCopyBox } from './CopyPromptStep';
import { copyWithFallback, pasteOutcome, PasteOutcome } from './wizardLogic';

interface Props {
  inputs: ItineraryInputs;
  saving: boolean;
  error: string | null;
  onBack: () => void;
  onSave: (content: ItineraryContent) => void;
}

export const PasteReplyStep: React.FC<Props> = ({ inputs, saving, error, onBack, onSave }) => {
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState<PasteOutcome | null>(null);
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const read = (t: string) => {
    const o = pasteOutcome(t, inputs.mode === 'form' ? inputs.days : undefined, inputs);
    // A patch reply is not valid here: a new itinerary needs the whole thing.
    setOutcome(o.kind === 'patch' ? { kind: 'none', warnings: [], reason: 'Claude sent only part of an itinerary. Ask it to send the full itinerary.' } : o);
  };
  const copyHelper = async (prompt: string, label: string) => {
    setFallbackText(null);
    const r = await copyWithFallback(prompt, navigator.clipboard);
    if (r === 'fallback') setFallbackText(prompt);
    else setCopiedMsg(`${label} copied. Paste it into the same Claude chat.`);
  };
  const removePrices = () => {
    if (!outcome?.content) return;
    const content = stripPrices(outcome.content);
    setOutcome({ ...outcome, content, warnings: outcome.warnings.filter((w) => !/price/i.test(w)) });
  };
  const hasPriceWarning = !!outcome?.warnings.some((w) => /price/i.test(w));

  return (
    <div className="space-y-4">
      <GuideBox step={4} title="Paste Claude's reply"
        todo="Click in the big box and paste (Ctrl+V) what you copied from Claude. We read it straight away."
        next="If it reads OK, we save the itinerary and show it to you for review." />

      <textarea value={text} placeholder="Paste Claude's reply here…"
        className="w-full min-h-[240px] px-3 py-2 border border-line rounded-lg font-mono text-xs focus:border-brand focus:outline-none bg-white"
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => { const t = e.clipboardData.getData('text'); setTimeout(() => read(t), 0); }} />
      <button type="button" onClick={() => read(text)} className="px-4 py-2 text-sm font-semibold rounded-lg border border-brand text-brand bg-white">Read reply</button>

      {outcome?.kind === 'full' && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> Read OK: "{outcome.content?.title}" with {outcome.content?.days.length} days.
        </div>
      )}
      {outcome?.kind === 'partial' && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 space-y-2">
          <div className="flex items-center gap-2 font-semibold"><AlertTriangle className="w-4 h-4" /> Partly read: {outcome.missingDays?.map((d) => `Day ${d}`).join(', ')} missing.</div>
          <div>Kept: {outcome.content?.days.map((d) => `Day ${d.day}: ${d.title}`).join(' · ')}</div>
          <div>Claude probably stopped early. Copy the continue message, paste it into the same Claude chat, then paste the new reply here. Or save what was kept.</div>
          <button type="button" onClick={() => copyHelper(buildContinuePrompt(outcome.content!, outcome.missingDays ?? []), 'Continue message')}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white flex items-center gap-1"><Copy className="w-3.5 h-3.5" /> Copy continue prompt</button>
        </div>
      )}
      {outcome?.kind === 'none' && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900 space-y-2">
          <div className="flex items-center gap-2 font-semibold"><XCircle className="w-4 h-4" /> Could not read this.</div>
          <div>{outcome.reason}</div>
          <button type="button" onClick={() => copyHelper(buildFixPrompt('full'), 'Fix message')}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white flex items-center gap-1"><Copy className="w-3.5 h-3.5" /> Copy fix prompt</button>
        </div>
      )}
      {copiedMsg && !fallbackText && <div className="text-xs text-ink-soft">{copiedMsg}</div>}
      {fallbackText && <FallbackCopyBox text={fallbackText} />}

      {outcome && outcome.warnings.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-sm text-amber-900 space-y-1">
          <div className="font-semibold">Please check (you can still save):</div>
          <ul className="list-disc pl-5">{outcome.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          {hasPriceWarning && (
            <button type="button" onClick={removePrices} className="mt-1 px-3 py-1 text-xs font-semibold rounded-lg bg-amber-600 text-white">Remove prices</button>
          )}
        </div>
      )}

      {error && <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</div>}

      <div className="flex justify-between">
        <button type="button" onClick={onBack} className="px-4 py-2 text-sm rounded-lg border border-line bg-white text-ink">Back</button>
        <button type="button" disabled={saving || !outcome?.content} onClick={() => outcome?.content && onSave(outcome.content)}
          className="px-5 py-2 text-sm font-semibold rounded-lg bg-brand text-white disabled:opacity-40">
          {saving ? 'Saving…' : outcome?.kind === 'partial' ? 'Save what was kept' : 'Save and review'}
        </button>
      </div>
    </div>
  );
};
