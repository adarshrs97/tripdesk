import React, { useRef, useState } from 'react';
import { Copy, ExternalLink, ShieldAlert, Check } from 'lucide-react';
import { GuideBox } from './GuideBox';
import { copyWithFallback } from './wizardLogic';

interface Props {
  prompt: string;
  personalWarning: string | null;
  onRemovePersonal: () => void;
  onBack: () => void;
  onNext: () => void;
}

/** Copy box used by the Copy step and by the continue/fix buttons on the Paste step. */
export const FallbackCopyBox: React.FC<{ text: string }> = ({ text }) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="space-y-2">
      <p className="text-xs text-ink-soft">Your browser did not let us copy automatically. Press <b>Select all</b>, then Ctrl+C.</p>
      <textarea ref={ref} readOnly value={text} className="w-full h-40 px-3 py-2 border border-line rounded-lg font-mono text-[11px] bg-paper" />
      <button type="button" onClick={() => { ref.current?.focus(); ref.current?.select(); }}
        className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-line bg-white text-ink">Select all</button>
    </div>
  );
};

export const CopyPromptStep: React.FC<Props> = ({ prompt, personalWarning, onRemovePersonal, onBack, onNext }) => {
  const [state, setState] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const copy = async () => setState(await copyWithFallback(prompt, navigator.clipboard));

  return (
    <div className="space-y-4">
      <GuideBox step={3} title="Copy the message for Claude"
        todo={<>Press <b>Copy for Claude</b>, then <b>Open claude.ai</b>. Paste into a new Claude chat and press Enter. When it finishes, press <b>Copy</b> on its code box.</>}
        next="Come back here and paste Claude's reply in the next step." />

      {personalWarning && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 flex items-start gap-2 text-sm text-amber-900">
          <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="flex-1">{personalWarning}</div>
          <button type="button" onClick={onRemovePersonal}
            className="px-3 py-1 text-xs font-semibold rounded-lg bg-amber-600 text-white shrink-0">Remove them</button>
        </div>
      )}

      <div className="flex flex-col items-center gap-3 py-6">
        <button type="button" onClick={copy}
          className="px-8 py-4 text-lg font-bold rounded-xl bg-brand text-white shadow flex items-center gap-2 hover:opacity-90">
          {state === 'copied' ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
          {state === 'copied' ? 'Copied!' : 'Copy for Claude'}
        </button>
        <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer"
          className="text-sm font-semibold text-brand hover:underline flex items-center gap-1">
          Open claude.ai <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {state === 'fallback' && <FallbackCopyBox text={prompt} />}

      <div className="flex justify-between">
        <button type="button" onClick={onBack} className="px-4 py-2 text-sm rounded-lg border border-line bg-white text-ink">Back</button>
        <button type="button" onClick={onNext} className="px-5 py-2 text-sm font-semibold rounded-lg bg-brand text-white">Next: paste Claude's reply</button>
      </div>
    </div>
  );
};
