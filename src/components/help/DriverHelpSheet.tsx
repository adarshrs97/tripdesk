import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { DRIVER_HELP } from '../../help/driverHelp';

/** Full-screen help for the driver phone app, in the language the driver has chosen. */
export const DriverHelpSheet: React.FC<{ lang: 'en' | 'ml'; onClose: () => void }> = ({ lang, onClose }) => {
  const h = DRIVER_HELP[lang];
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="driver-help-title" className="fixed inset-0 z-50 bg-white overflow-y-auto">
      <div className="max-w-md mx-auto">
        <div className="sticky top-0 bg-emerald-900 text-white px-4 py-3 flex items-center justify-between">
          <h2 id="driver-help-title" className="font-bold text-base">
            {lang === 'en' ? 'How to use the driver app' : 'ഡ്രൈവർ ആപ്പ് ഉപയോഗിക്കുന്ന വിധം'}
          </h2>
          <button ref={closeRef} onClick={onClose} aria-label={lang === 'en' ? 'Close help' : 'അടയ്ക്കുക'} className="p-2 rounded-full hover:bg-emerald-800">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-4 text-gray-900">
          <p className="text-sm bg-emerald-50 border border-emerald-200 rounded-lg p-3">{h.intro}</p>
          {h.sections.map((s) => (
            <section key={s.title}>
              <h3 className="font-bold text-sm mb-1.5">{s.title}</h3>
              <ul className="list-disc pl-5 space-y-1.5 text-[13px] leading-snug">
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          ))}
          <button onClick={onClose} className="w-full py-3 bg-emerald-700 text-white rounded-xl font-bold min-h-[48px]">
            {lang === 'en' ? 'Got it' : 'മനസ്സിലായി'}
          </button>
        </div>
      </div>
    </div>
  );
};
