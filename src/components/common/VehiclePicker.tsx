import React, { useId, useState } from 'react';
import { Vehicle } from '../../services/mastersService';
import { searchVehicles, vehicleLabel } from './vehicleSearch';

/** A vehicle dropdown you can type in: start with the model ("Ertiga") or the number. */
interface Props {
  vehicles: Vehicle[];
  value: string | null | undefined;
  onChange: (vehicleId: string) => void;
  /** Text for "no vehicle chosen". */
  emptyLabel?: string;
  className?: string;
  id?: string;
  /** Short extra text beside a vehicle, e.g. "on call". */
  note?: (v: Vehicle) => string;
  /** Reason this vehicle cannot be picked (shown, and the option is disabled). */
  blocked?: (v: Vehicle) => string | undefined;
}

export const VehiclePicker: React.FC<Props> = ({ vehicles, value, onChange, emptyLabel = '—', className, id, note, blocked }) => {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const selected = vehicles.find((v) => v.id === value);
  const matches = searchVehicles(vehicles, query);

  const close = () => {
    setOpen(false);
    setQuery('');
    setActive(0);
  };
  const pick = (vehicleId: string) => {
    onChange(vehicleId);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => Math.min(Math.max(a + step, 0), Math.max(matches.length - 1, 0)));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      const v = matches[active];
      if (v && !blocked?.(v)) pick(v.id);
    } else if (e.key === 'Escape' && open) {
      // Close only the list, not the form around it
      e.stopPropagation();
      close();
    }
  };

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={open ? query : selected ? vehicleLabel(selected) : ''}
        placeholder={open && selected ? vehicleLabel(selected) : open ? 'Type model or number…' : emptyLabel}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={close}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        className={className}
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute z-20 left-0 right-0 mt-1 bg-white border border-line rounded-lg shadow-lg max-h-56 overflow-y-auto font-normal">
          {value && !query && (
            <li role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => pick('')} className="px-3 py-2 cursor-pointer text-ink-soft hover:bg-paper">
              {emptyLabel}
            </li>
          )}
          {matches.length === 0 && <li className="px-3 py-2 text-ink-soft">No vehicle matches “{query}”.</li>}
          {matches.map((v, i) => {
            const why = blocked?.(v);
            const extra = why || note?.(v);
            return (
              <li
                key={v.id}
                role="option"
                aria-selected={v.id === value}
                aria-disabled={Boolean(why)}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => !why && pick(v.id)}
                className={`px-3 py-2 ${why ? 'text-ink-faint cursor-not-allowed' : 'cursor-pointer'} ${i === active ? 'bg-paper' : ''}`}
              >
                <span className="font-semibold">{vehicleLabel(v)}</span>
                {extra && <span className={`ml-1.5 text-[11px] ${why ? 'text-red-700' : 'text-ink-soft'}`}>{extra}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
