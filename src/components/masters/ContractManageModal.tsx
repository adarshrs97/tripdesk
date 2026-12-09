import React, { useEffect, useState } from 'react';
import { X, RefreshCw, XCircle, Save } from 'lucide-react';
import { Contract, ContractTerm, MastersService } from '../../services/mastersService';
import { InfoTip } from '../help/InfoTip';

/**
 * Renew, revise or close an existing contract (requirements 4.1a).
 * Rates are versioned: a renewal or revision adds a new term version from a date, so
 * earlier months keep billing at the rates that applied then.
 */
interface Props {
  contract: Contract;
  customerName: string;
  onClose: () => void;
  onSaved: () => void;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const input = 'w-full px-2.5 py-1.5 border border-line rounded-lg bg-white';
const num = 'w-full px-2.5 py-1.5 border border-line rounded-lg bg-white font-mono';

export const ContractManageModal: React.FC<Props> = ({ contract, customerName, onClose, onSaved }) => {
  const [terms, setTerms] = useState<ContractTerm[]>([]);
  const [mode, setMode] = useState<'view' | 'renew' | 'revise' | 'close'>('view');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const expired = contract.validTo < today;

  const latest = terms[0];
  const [form, setForm] = useState({
    effectiveFrom: addDays(contract.validTo, 1),
    validTo: addDays(contract.validTo, 365),
    agreementNo: contract.agreementNo,
    agreementDate: today,
    fixedAmount: 0,
    includedKm: 0,
    includedHoursPerDay: 0,
    extraHourRate: 0,
    extraKmRate: 0,
    nightBata: 0,
    outstationBata: 0,
    workingDays: 30,
    closeDate: today,
  });

  useEffect(() => {
    MastersService.getContractTerms(contract.id).then((list) => {
      const sorted = [...list].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
      setTerms(sorted);
      const t = sorted[0];
      if (t) {
        setForm((f) => ({
          ...f,
          fixedAmount: t.fixedAmount,
          includedKm: t.includedKm,
          includedHoursPerDay: t.includedHoursPerDay,
          extraHourRate: t.extraHourRate,
          extraKmRate: t.extraKmRate,
          nightBata: t.nightBata,
          outstationBata: t.outstationBata,
          workingDays: t.workingDays,
        }));
      }
    });
  }, [contract.id]);

  const set = (k: keyof typeof form, v: any) => setForm((f) => ({ ...f, [k]: v }));
  const isMonthly = contract.billingStyle ? contract.billingStyle === 'format_a' : contract.pricingModel === 'monthly_fixed';

  const save = async () => {
    setError(null);
    setBusy(true);
    try {
      if (mode === 'close') {
        await MastersService.updateContract(contract.id, { status: 'terminated', validTo: form.closeDate });
      } else {
        if (form.validTo < form.effectiveFrom) throw new Error('"Valid to" must be after the date the new rates start.');
        if (isMonthly && form.fixedAmount <= 0) throw new Error('Enter the monthly fixed amount.');
        if (isMonthly) {
          await MastersService.createContractTerm({
            contractId: contract.id,
            effectiveFrom: form.effectiveFrom,
            effectiveTo: form.validTo,
            fixedAmount: form.fixedAmount,
            includedKm: form.includedKm,
            includedHoursPerDay: form.includedHoursPerDay,
            extraHourRate: form.extraHourRate,
            extraKmRate: form.extraKmRate,
            nightBata: form.nightBata,
            outstationBata: form.outstationBata,
            workingDays: form.workingDays,
            extraDayRate: latest?.extraDayRate || 0,
            roundingMode: latest?.roundingMode || 'down',
            gstMode: latest?.gstMode || 'disabled',
          });
        }
        await MastersService.updateContract(contract.id, {
          validTo: form.validTo > contract.validTo ? form.validTo : contract.validTo,
          status: mode === 'renew' ? 'active' : contract.status === 'renewal_pending' && form.validTo >= today ? 'active' : contract.status,
          ...(mode === 'renew' ? { agreementNo: form.agreementNo, agreementDate: form.agreementDate } : {}),
        });
      }
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-line max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 text-xs">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-base font-bold text-ink">Contract {contract.agreementNo}</h3>
            <p className="text-ink-soft">
              {customerName} · valid {contract.validFrom} to {contract.validTo} ·{' '}
              <span className={expired || contract.status !== 'active' ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                {expired && contract.status !== 'terminated' ? 'expired' : contract.status.replace('_', ' ')}
              </span>
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-ink-faint hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <div className="font-semibold text-ink mb-1">Rate versions</div>
          {terms.length === 0 ? (
            <p className="text-ink-faint">{isMonthly ? 'No versioned rates recorded.' : 'Billed from the per-trip rate card.'}</p>
          ) : (
            <table className="w-full border border-line rounded">
              <thead className="bg-paper text-ink-soft">
                <tr>
                  <th className="px-2 py-1 text-left">From<InfoTip term="contractTerms" /></th>
                  <th className="px-2 py-1 text-left">To</th>
                  <th className="px-2 py-1 text-right">Fixed</th>
                  <th className="px-2 py-1 text-right">Min KM<InfoTip term="minimumKm" /></th>
                  <th className="px-2 py-1 text-right">Duty h<InfoTip term="dutyHours" /></th>
                  <th className="px-2 py-1 text-right">₹/extra h</th>
                  <th className="px-2 py-1 text-right">₹/extra km</th>
                  <th className="px-2 py-1 text-right">Night / outstn bata</th>
                </tr>
              </thead>
              <tbody>
                {terms.map((t) => (
                  <tr key={t.id} className="border-t border-line">
                    <td className="px-2 py-1 font-mono">{t.effectiveFrom}</td>
                    <td className="px-2 py-1 font-mono">{t.effectiveTo}</td>
                    <td className="px-2 py-1 text-right font-mono">₹{t.fixedAmount.toLocaleString('en-IN')}</td>
                    <td className="px-2 py-1 text-right font-mono">{t.includedKm}</td>
                    <td className="px-2 py-1 text-right font-mono">{t.includedHoursPerDay}</td>
                    <td className="px-2 py-1 text-right font-mono">{t.extraHourRate}</td>
                    <td className="px-2 py-1 text-right font-mono">{t.extraKmRate}</td>
                    <td className="px-2 py-1 text-right font-mono">
                      {t.nightBata} / {t.outstationBata}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {mode === 'view' && contract.status !== 'terminated' && (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setMode('renew')} className="inline-flex items-center gap-1.5 px-3 py-2 bg-brand text-white rounded-lg font-semibold">
              <RefreshCw className="w-3.5 h-3.5" /> Renew
            </button>
            <button
              onClick={() => {
                setMode('revise');
                set('effectiveFrom', today);
                set('validTo', contract.validTo);
              }}
              className="px-3 py-2 border border-line rounded-lg font-semibold"
            >
              Revise rates
            </button>
            <button onClick={() => setMode('close')} className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-200 text-red-700 rounded-lg font-semibold">
              <XCircle className="w-3.5 h-3.5" /> Close contract
            </button>
          </div>
        )}

        {(mode === 'renew' || mode === 'revise') && (
          <div className="space-y-3 border border-line rounded-xl p-4">
            <div className="font-semibold text-ink">{mode === 'renew' ? 'Renew agreement' : 'Revise rates from a date'}</div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {mode === 'renew' && (
                <>
                  <label>
                    <span className="block font-semibold mb-1">New agreement no.</span>
                    <input value={form.agreementNo} onChange={(e) => set('agreementNo', e.target.value)} className={`${input} font-mono`} />
                  </label>
                  <label>
                    <span className="block font-semibold mb-1">Agreement date</span>
                    <input type="date" value={form.agreementDate} onChange={(e) => set('agreementDate', e.target.value)} className={`${input} font-mono`} />
                  </label>
                </>
              )}
              <label>
                <span className="block font-semibold mb-1">New rates from</span>
                <input type="date" value={form.effectiveFrom} onChange={(e) => set('effectiveFrom', e.target.value)} className={`${input} font-mono`} />
              </label>
              <label>
                <span className="block font-semibold mb-1">Valid up to</span>
                <input type="date" value={form.validTo} onChange={(e) => set('validTo', e.target.value)} className={`${input} font-mono`} />
              </label>
            </div>
            {isMonthly && (
              <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
                {(
                  [
                    ['Monthly fixed ₹', 'fixedAmount'],
                    ['Min KM', 'includedKm'],
                    ['Duty hrs/day', 'includedHoursPerDay'],
                    ['Extra ₹/hr', 'extraHourRate'],
                    ['Extra ₹/km', 'extraKmRate'],
                    ['Night bata ₹', 'nightBata'],
                    ['Outstation bata ₹', 'outstationBata'],
                    ['Working days', 'workingDays'],
                  ] as Array<[string, keyof typeof form]>
                ).map(([l, k]) => (
                  <label key={k}>
                    <span className="block font-semibold mb-1">{l}</span>
                    <input type="number" min={0} value={Number(form[k])} onChange={(e) => set(k, Number(e.target.value))} className={num} />
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === 'close' && (
          <div className="border border-red-200 bg-red-50 rounded-xl p-4 space-y-2">
            <div className="font-semibold text-red-800">Close this contract</div>
            <p className="text-red-800">Ledger rows and invoices already issued stay as they are. No new months can be billed after the close date.</p>
            <label className="block max-w-xs">
              <span className="block font-semibold mb-1">Close date</span>
              <input type="date" value={form.closeDate} onChange={(e) => set('closeDate', e.target.value)} className={`${input} font-mono`} />
            </label>
          </div>
        )}

        {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">{error}</div>}

        <div className="flex justify-end gap-2 pt-3 border-t border-line">
          <button onClick={mode === 'view' ? onClose : () => setMode('view')} className="px-4 py-2 border border-line rounded-lg">
            {mode === 'view' ? 'Close' : 'Cancel'}
          </button>
          {mode !== 'view' && (
            <button onClick={save} disabled={busy} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold text-white disabled:opacity-50 ${mode === 'close' ? 'bg-red-700' : 'bg-brand'}`}>
              <Save className="w-3.5 h-3.5" /> {mode === 'close' ? 'Close contract' : mode === 'renew' ? 'Save renewal' : 'Save revision'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
