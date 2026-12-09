import React, { useMemo, useState } from 'react';
import { Copy, Check, ExternalLink, Sparkles, X, XCircle } from 'lucide-react';
import { buildEditPrompt, buildFixPrompt } from '../../engine/itinerary/prompt';
import { ItineraryContent } from '../../engine/itinerary/types';
import { FallbackCopyBox } from './CopyPromptStep';
import { copyWithFallback } from './wizardLogic';
import { EditScope, applyAiReply } from './editorLogic';

interface Props {
  content: ItineraryContent;
  scope: EditScope;
  saving: boolean;
  onClose: () => void;
  onApply: (content: ItineraryContent) => void;
}

const SECTION_LABEL: Record<string, string> = {
  highlights: 'Highlights', inclusions: 'Included', exclusions: 'Not included', packingTips: 'Packing tips', notes: 'Good to know', summary: 'Summary',
};

export function scopeLabel(content: ItineraryContent, scope: EditScope): string {
  if (scope.kind === 'whole') return 'the whole itinerary';
  if (scope.kind === 'section') return `the "${SECTION_LABEL[scope.section]}" section`;
  const d = content.days.find((x) => x.id === scope.dayId);
  return d ? `Day ${d.day}: ${d.title}` : 'a day that no longer exists';
}

/** Copy a change request to claude.ai, paste the reply back, apply it. */
export const EditWithAiDialog: React.FC<Props> = ({ content, scope, saving, onClose, onApply }) => {
  const [instruction, setInstruction] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);

  const promptOrError = useMemo(() => {
    try { return { prompt: buildEditPrompt(content, scope, instruction) }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  }, [content, scope, instruction]);

  const copy = async () => {
    if (!promptOrError.prompt) return;
    setCopyState(await copyWithFallback(promptOrError.prompt, navigator.clipboard));
  };
  const read = (t: string) => {
    setError(null);
    const r = applyAiReply(content, scope, t);
    if (r.ok) onApply(r.content);
    else setError(r.message);
  };
  const copyFix = async () => {
    const p = buildFixPrompt(scope.kind === 'whole' ? 'full' : scope.kind);
    if ((await copyWithFallback(p, navigator.clipboard)) === 'fallback') setFallback(p);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white flex items-center justify-between rounded-t-2xl">
          <div className="flex items-center gap-2 font-bold"><Sparkles className="w-5 h-5" /> Edit {scopeLabel(content, scope)} with AI</div>
          <button type="button" aria-label="Close" onClick={onClose}><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-5 text-sm">
          {promptOrError.error ? (
            <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-900 flex gap-2"><XCircle className="w-4 h-4 mt-0.5" /> {promptOrError.error}. Close this box and try again.</div>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="font-bold text-ink"><span className="inline-flex w-5 h-5 rounded-full bg-violet-600 text-white text-xs items-center justify-center mr-1.5">1</span>What should change?</div>
                <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)}
                  placeholder="e.g. make this day more relaxed and add a sunset boat ride"
                  className="w-full min-h-[80px] px-3 py-2 border border-line rounded-lg focus:border-violet-500 focus:outline-none" />
              </div>

              <div className="space-y-1.5">
                <div className="font-bold text-ink"><span className="inline-flex w-5 h-5 rounded-full bg-violet-600 text-white text-xs items-center justify-center mr-1.5">2</span>Copy it to Claude</div>
                <div className="flex items-center gap-3 flex-wrap">
                  <button type="button" disabled={!instruction.trim()} onClick={copy}
                    className="px-4 py-2 rounded-lg bg-violet-600 text-white font-semibold flex items-center gap-1.5 disabled:opacity-40">
                    {copyState === 'copied' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{copyState === 'copied' ? 'Copied!' : 'Copy for Claude'}
                  </button>
                  <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer" className="font-semibold text-violet-700 hover:underline flex items-center gap-1">
                    Open claude.ai <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p className="text-xs text-ink-soft">Paste into a Claude chat, press Enter, then press <b>Copy</b> on its code box.</p>
                {copyState === 'fallback' && promptOrError.prompt && <FallbackCopyBox text={promptOrError.prompt} />}
              </div>

              <div className="space-y-1.5">
                <div className="font-bold text-ink"><span className="inline-flex w-5 h-5 rounded-full bg-violet-600 text-white text-xs items-center justify-center mr-1.5">3</span>Paste Claude's reply</div>
                <textarea value={reply} placeholder="Paste Claude's reply here (Ctrl+V)…"
                  onChange={(e) => setReply(e.target.value)}
                  onPaste={(e) => { const el = e.currentTarget; setTimeout(() => { setReply(el.value); read(el.value); }, 0); }}
                  className="w-full min-h-[120px] px-3 py-2 border border-line rounded-lg font-mono text-xs focus:border-violet-500 focus:outline-none" />
                {error && (
                  <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-900 space-y-2">
                    <div className="flex gap-2"><XCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}</div>
                    <button type="button" onClick={copyFix} className="px-3 py-1 text-xs font-semibold rounded-lg bg-red-600 text-white">Copy fix prompt</button>
                    {fallback && <FallbackCopyBox text={fallback} />}
                  </div>
                )}
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-line">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-line bg-white text-ink">Cancel</button>
            {!promptOrError.error && (
              <button type="button" disabled={saving || !reply.trim()} onClick={() => read(reply)}
                className="px-5 py-2 rounded-lg bg-brand text-white font-semibold disabled:opacity-40">{saving ? 'Saving…' : 'Apply change'}</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
