import React, { useState, useEffect } from 'react';
import { Printer } from 'lucide-react';
import { CustomerStatementRow, ReceivablesAgeingBucket } from '../../types';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { MastersService } from '../../services/mastersService';

interface CustomerStatementModalProps {
  customer: {
    id: string;
    name: string;
    phone?: string | null;
    email?: string | null;
    billingAddress?: string;
    gstin?: string | null;
    pan?: string | null;
  };
  onClose: () => void;
}

export const CustomerStatementModal: React.FC<CustomerStatementModalProps> = ({ customer, onClose }) => {
  const [statementData, setStatementData] = useState<{
    openingBalance: number;
    rows: CustomerStatementRow[];
    closingBalance: number;
    ageing: ReceivablesAgeingBucket;
  } | null>(null);

  const [issuer, setIssuer] = useState<string>('');
  const [address, setAddress] = useState<string>(customer.billingAddress || '');
  const [period, setPeriod] = useState<string>('');

  // Built from this customer's real invoices, payments and credit/debit notes (was a fixed VTL row)
  useEffect(() => {
    (async () => {
      const master = await MastersService.getCustomerById(customer.id);
      if (master) setAddress([master.billingAddress, [master.city, master.state].filter(Boolean).join(', '), master.pincode].filter(Boolean).join(', '));
      if (!isSupabaseConfigured) return setStatementData({ openingBalance: 0, rows: [], closingBalance: 0, ageing: { current: 0, days1to30: 0, days31to60: 0, days61to90: 0, days90plus: 0, totalOutstanding: 0 } });
      const { data: invs } = await supabase
        .from('invoices')
        .select('id, invoice_number, supplier_id, issue_date, due_date, period_from, period_to, total_amount, status')
        .eq('customer_id', customer.id)
        .neq('status', 'cancelled');
      const ids = (invs || []).map((i: any) => i.id);
      const [{ data: pays }, { data: notes }, { data: sups }] = await Promise.all([
        ids.length ? supabase.from('payments').select('invoice_id, payment_date, amount_received, tds_deducted, mode, reference_no').in('invoice_id', ids) : Promise.resolve({ data: [] as any[] }),
        ids.length ? supabase.from('credit_debit_notes').select('original_invoice_id, note_type, note_number, note_date, amount, reason, status').in('original_invoice_id', ids) : Promise.resolve({ data: [] as any[] }),
        supabase.from('supplier_profiles').select('id, trade_name, address, city, state'),
      ]);
      const sup = (sups || []).find((x: any) => x.id === invs?.[0]?.supplier_id);
      if (sup) setIssuer(`${sup.trade_name} • ${[sup.address, sup.city, sup.state].filter(Boolean).join(', ')}`);

      type Ev = { date: string; type: CustomerStatementRow['type']; ref: string; desc: string; debit: number; credit: number };
      const ev: Ev[] = [];
      for (const i of invs || []) ev.push({ date: i.issue_date, type: 'invoice', ref: i.invoice_number, desc: `Invoice for ${i.period_from} to ${i.period_to}`, debit: Number(i.total_amount || 0), credit: 0 });
      for (const p of pays || []) {
        const inv = (invs || []).find((i: any) => i.id === p.invoice_id);
        const tds = Number(p.tds_deducted || 0);
        ev.push({ date: p.payment_date, type: 'payment', ref: p.reference_no || inv?.invoice_number || '', desc: `Payment received (${p.mode})${tds ? ` incl. TDS ₹${tds.toLocaleString('en-IN')}` : ''} against ${inv?.invoice_number || ''}`, debit: 0, credit: Number(p.amount_received || 0) + tds });
      }
      for (const n of (notes || []).filter((x: any) => x.status !== 'cancelled')) {
        ev.push({ date: n.note_date, type: n.note_type === 'credit' ? 'credit_note' : 'debit_note', ref: n.note_number, desc: `${n.note_type === 'credit' ? 'Credit' : 'Debit'} note: ${n.reason}`, debit: n.note_type === 'debit' ? Number(n.amount) : 0, credit: n.note_type === 'credit' ? Number(n.amount) : 0 });
      }
      ev.sort((a, b) => a.date.localeCompare(b.date) || (a.type === 'invoice' ? -1 : 1));
      let bal = 0;
      const rows: CustomerStatementRow[] = ev.map((e) => {
        bal = Math.round((bal + e.debit - e.credit) * 100) / 100;
        return { date: e.date, type: e.type, referenceNo: e.ref, description: e.desc, debit: e.debit, credit: e.credit, runningBalance: bal };
      });

      // Ageing of each invoice's remaining balance by days past due
      const today = Date.parse(new Date().toISOString().slice(0, 10));
      const ageing: ReceivablesAgeingBucket = { current: 0, days1to30: 0, days31to60: 0, days61to90: 0, days90plus: 0, totalOutstanding: 0 };
      for (const i of invs || []) {
        const settled =
          (pays || []).filter((p: any) => p.invoice_id === i.id).reduce((s: number, p: any) => s + Number(p.amount_received || 0) + Number(p.tds_deducted || 0), 0) +
          (notes || []).filter((n: any) => n.original_invoice_id === i.id && n.note_type === 'credit' && n.status !== 'cancelled').reduce((s: number, n: any) => s + Number(n.amount), 0) -
          (notes || []).filter((n: any) => n.original_invoice_id === i.id && n.note_type === 'debit' && n.status !== 'cancelled').reduce((s: number, n: any) => s + Number(n.amount), 0);
        const out = Math.max(0, Number(i.total_amount || 0) - settled);
        if (out <= 0) continue;
        const days = Math.round((today - Date.parse(i.due_date)) / 86400000);
        if (days <= 0) ageing.current += out;
        else if (days <= 30) ageing.days1to30 += out;
        else if (days <= 60) ageing.days31to60 += out;
        else if (days <= 90) ageing.days61to90 += out;
        else ageing.days90plus += out;
        ageing.totalOutstanding += out;
      }
      const dates = (invs || []).flatMap((i: any) => [i.period_from, i.period_to]).filter(Boolean).sort();
      setPeriod(dates.length ? `${dates[0].split('-').reverse().join('/')} to ${dates[dates.length - 1].split('-').reverse().join('/')}` : '—');
      setStatementData({ openingBalance: 0, rows, closingBalance: bal, ageing });
    })();
  }, [customer.id]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-8 space-y-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-start border-b border-gray-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-700" />
              <h2 className="text-xl font-bold font-display text-gray-900">
                Customer Statement of Account
              </h2>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {issuer}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 px-2 py-1 text-sm"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Customer & Statement Meta */}
        <div className="grid grid-cols-2 gap-6 bg-gray-50 p-4 rounded-xl border border-gray-200 text-xs">
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Billed To:</span>
            <div className="font-bold text-gray-900 text-sm">{customer.name}</div>
            <div className="text-gray-600 text-[11px] leading-relaxed">
              {address}
            </div>
            {customer.gstin && (
              <div className="text-gray-500 text-[11px]">
                GSTIN: <span className="font-mono text-gray-800">{customer.gstin}</span>
              </div>
            )}
          </div>

          <div className="text-right space-y-1 text-xs">
            <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Statement Summary</span>
            <div>Date: <strong className="text-gray-900">{new Date().toISOString().split('T')[0]}</strong></div>
            <div>Period: <strong className="text-gray-900">{period}</strong></div>
            <div className="pt-1 text-sm font-bold text-emerald-800">
              Net Outstanding: ₹{(statementData?.closingBalance || 0).toLocaleString('en-IN')}/-
            </div>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="border border-gray-200 rounded-xl overflow-hidden text-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-100/80 text-[10px] font-bold text-gray-600 uppercase tracking-wider">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Doc #</th>
                <th className="py-2.5 px-3">Transaction Description</th>
                <th className="py-2.5 px-3 text-right">Debit (₹)</th>
                <th className="py-2.5 px-3 text-right">Credit (₹)</th>
                <th className="py-2.5 px-3 text-right">Balance (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {statementData && statementData.rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 px-3 text-center text-gray-500">No invoices issued to this customer yet.</td>
                </tr>
              )}
              {statementData?.rows.map((r, idx) => (
                <tr key={idx} className="hover:bg-gray-50/50">
                  <td className="py-2.5 px-3 whitespace-nowrap text-gray-600">{r.date}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-gray-900">{r.referenceNo}</td>
                  <td className="py-2.5 px-3 text-gray-700">{r.description}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-gray-900">
                    {r.debit > 0 ? `₹${r.debit.toLocaleString('en-IN')}` : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                    {r.credit > 0 ? `₹${r.credit.toLocaleString('en-IN')}` : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-gray-900">
                    ₹{r.runningBalance.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Ageing Breakdown Footer */}
        {statementData && (
          <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-2">
            <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">
              Receivables Ageing Analysis
            </span>
            <div className="grid grid-cols-5 gap-2 text-center text-xs">
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <span className="text-[10px] text-gray-400 block">Current</span>
                <span className="font-bold text-emerald-700">₹{statementData.ageing.current.toLocaleString('en-IN')}</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <span className="text-[10px] text-gray-400 block">1-30 Days</span>
                <span className="font-bold text-gray-700">₹{statementData.ageing.days1to30.toLocaleString('en-IN')}</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <span className="text-[10px] text-gray-400 block">31-60 Days</span>
                <span className="font-bold text-amber-700">₹{statementData.ageing.days31to60.toLocaleString('en-IN')}</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <span className="text-[10px] text-gray-400 block">61-90 Days</span>
                <span className="font-bold text-orange-700">₹{statementData.ageing.days61to90.toLocaleString('en-IN')}</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <span className="text-[10px] text-gray-400 block">90+ Days</span>
                <span className="font-bold text-red-700">₹{statementData.ageing.days90plus.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>
        )}

        <div className="text-center text-[10px] text-gray-400 pt-2 border-t border-gray-100">
          Starciti Fleet & Billing Desk • Computer generated statement • Valid without physical signature
        </div>
      </div>
    </div>
  );
};
