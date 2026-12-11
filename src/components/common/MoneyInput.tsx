import React, { useState } from 'react';

/**
 * A rupee box that keeps what is being typed. A plain number input bound to `value || ''`
 * erased a typed "0" and mangled "0.5".
 */
interface Props extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
}

const parse = (s: string) => (s === '' || s === '.' ? null : Number(s));

export const MoneyInput: React.FC<Props> = ({ value, onChange, ...rest }) => {
  const [text, setText] = useState(value ? String(value) : '');
  // Show an outside change (not one that came from this box)
  const shown = (parse(text) ?? 0) === (value ?? 0) ? text : value ? String(value) : '';
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      value={shown}
      onChange={(e) => {
        const next = e.target.value.replace(/[,\s₹]/g, '');
        if (!/^\d*\.?\d{0,2}$/.test(next)) return;
        setText(next);
        onChange(parse(next));
      }}
    />
  );
};
