import React from 'react';
import { INTEREST_OPTIONS, ItineraryInputs } from '../../engine/itinerary/types';
import { GuideBox } from './GuideBox';

const inputCls = 'w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none bg-white';
const labelCls = 'block font-semibold text-ink mb-1 text-xs';

interface Props {
  inputs: ItineraryInputs;
  onChange: (i: ItineraryInputs) => void;
  onBack: () => void;
  onNext: () => void;
}

export const TripInputsStep: React.FC<Props> = ({ inputs, onChange, onBack, onNext }) => {
  const set = <K extends keyof ItineraryInputs>(k: K, v: ItineraryInputs[K]) => onChange({ ...inputs, [k]: v });
  const text = (k: keyof ItineraryInputs, label: string, placeholder = '') => (
    <div>
      <label className={labelCls}>{label}</label>
      <input className={inputCls} value={(inputs[k] as string) ?? ''} placeholder={placeholder}
        onChange={(e) => set(k, (e.target.value || undefined) as never)} />
    </div>
  );
  const num = (k: 'days' | 'adults' | 'kids', label: string) => (
    <div>
      <label className={labelCls}>{label}</label>
      <input type="number" min={0} className={inputCls} value={inputs[k] ?? ''}
        onChange={(e) => set(k, e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)))} />
    </div>
  );
  const toggleInterest = (x: string) =>
    set('interests', inputs.interests.includes(x) ? inputs.interests.filter((i) => i !== x) : [...inputs.interests, x]);
  const canNext = inputs.mode === 'text' ? !!inputs.rawText?.trim() : !!(inputs.start || inputs.places) && !!inputs.days;

  return (
    <div className="space-y-4">
      <GuideBox step={2} title="Tell us about the trip"
        todo={inputs.mode === 'text'
          ? 'Describe the trip in your own words: where, how many days, who is travelling and what they like. Do not type phone numbers or emails.'
          : 'Fill in what you know. Start place and number of days are needed; everything else is optional but makes the plan better.'}
        next="We will prepare a message for Claude that you copy with one click." />

      <div className="flex gap-2 text-xs">
        {(['form', 'text'] as const).map((m) => (
          <button key={m} type="button" onClick={() => set('mode', m)}
            className={`px-3 py-1.5 rounded-lg border font-semibold ${inputs.mode === m ? 'bg-brand text-white border-brand' : 'bg-white border-line text-ink'}`}>
            {m === 'form' ? 'Use the form' : 'Write it freely'}
          </button>
        ))}
      </div>

      {inputs.mode === 'text' ? (
        <textarea className={`${inputCls} min-h-[220px] text-sm`} value={inputs.rawText ?? ''}
          placeholder="e.g. 6 days Kochi to Trivandrum for a family of 4, likes nature and backwaters, relaxed pace, 3-star hotels"
          onChange={(e) => set('rawText', e.target.value)} />
      ) : null}
      {inputs.mode === 'text' && <p className="text-xs text-ink-soft">Leave out the customer's name, phone and email — they're not needed for the plan.</p>}
      {inputs.mode === 'text' && (
        <label className="flex items-center gap-2 text-xs text-ink">
          <input type="checkbox" checked={inputs.includeGuestName} onChange={(e) => set('includeGuestName', e.target.checked)} />
          Include guest name in the message to Claude (leave unticked to keep names out)
        </label>
      )}
      {inputs.mode !== 'text' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          {text('start', 'Start place *', 'Kochi')}
          {text('end', 'End place', 'Trivandrum')}
          <div>
            <label className={labelCls}>Start date</label>
            <input type="date" className={inputCls} value={inputs.startDate ?? ''} onChange={(e) => set('startDate', e.target.value || undefined)} />
          </div>
          {num('days', 'Number of days *')}
          {num('adults', 'Adults')}
          {num('kids', 'Children')}
          {text('vehicle', 'Vehicle', 'Innova Crysta')}
          {text('hotelCategory', 'Hotel category', '3-star')}
          {text('meals', 'Meals', 'Breakfast only')}
          <div className="md:col-span-3">{text('places', 'Places to cover', 'Munnar, Thekkady, Alleppey')}</div>
          <div className="md:col-span-3">
            <label className={labelCls}>Interests</label>
            <div className="flex flex-wrap gap-1.5">
              {INTEREST_OPTIONS.map((x) => (
                <button key={x} type="button" onClick={() => toggleInterest(x)}
                  className={`px-2.5 py-1 rounded-full text-xs border capitalize ${inputs.interests.includes(x) ? 'bg-brand text-white border-brand' : 'bg-white border-line text-ink'}`}>
                  {x}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelCls}>Pace</label>
            <select className={inputCls} value={inputs.pace ?? ''} onChange={(e) => set('pace', (e.target.value || undefined) as ItineraryInputs['pace'])}>
              <option value="">No preference</option>
              <option value="relaxed">Relaxed</option>
              <option value="balanced">Balanced</option>
              <option value="packed">Packed</option>
            </select>
          </div>
          {text('mustInclude', 'Must include', 'Houseboat night')}
          {text('avoid', 'Avoid', 'Long drives after dark')}
          {text('tone', 'Language / tone', 'English, warm')}
          <div className="md:col-span-2">{text('guestName', 'Guest name (optional)')}</div>
          <label className="flex items-center gap-2 text-xs text-ink self-end pb-2">
            <input type="checkbox" checked={inputs.includeGuestName} onChange={(e) => set('includeGuestName', e.target.checked)} />
            Include guest name in the message to Claude
          </label>
        </div>
      )}

      <div className="flex justify-between">
        <button type="button" onClick={onBack} className="px-4 py-2 text-sm rounded-lg border border-line bg-white text-ink">Back</button>
        <button type="button" disabled={!canNext} onClick={onNext}
          className="px-5 py-2 text-sm font-semibold rounded-lg bg-brand text-white disabled:opacity-40">Next: copy for Claude</button>
      </div>
    </div>
  );
};
