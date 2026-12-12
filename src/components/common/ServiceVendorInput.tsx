import React, { useEffect, useId, useState } from 'react';
import { MastersService, Vendor, VENDOR_TYPE_LABELS, VendorType } from '../../services/mastersService';

/**
 * Name of a workshop, tyre shop, insurer or parts supplier. Suggests the saved vendors as you type;
 * picking one links the bill to that vendor, so its history and totals collect under it.
 * A name that is not saved still works: it is kept as typed.
 */
export const ServiceVendorInput: React.FC<{
  name: string;
  vendorId?: string | null;
  onChange: (name: string, vendorId: string | null) => void;
  types?: VendorType[];
  className?: string;
  required?: boolean;
  placeholder?: string;
}> = ({ name, vendorId, onChange, types = ['workshop', 'tyres', 'insurance', 'spares', 'other'], className, required, placeholder }) => {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const listId = useId();

  useEffect(() => {
    MastersService.getVendors().then((v) => setVendors(v.filter((x) => x.isActive && types.includes(x.vendorType)))).catch(() => setVendors([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const label = (v: Vendor) => `${v.name}`;
  const match = (typed: string) => vendors.find((v) => label(v).trim().toLowerCase() === typed.trim().toLowerCase());
  const linked = vendors.find((v) => v.id === vendorId);

  return (
    <div>
      <input
        type="text"
        list={listId}
        required={required}
        value={name}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value, match(e.target.value)?.id || null)}
        className={className}
      />
      <datalist id={listId}>
        {vendors.map((v) => (
          <option key={v.id} value={label(v)}>
            {VENDOR_TYPE_LABELS[v.vendorType]}
          </option>
        ))}
      </datalist>
      <p className="text-[11px] text-gray-500 mt-0.5">
        {linked ? `Saved vendor: ${VENDOR_TYPE_LABELS[linked.vendorType]}.` : name.trim() ? 'Not a saved vendor. Add it under Fleet & Drivers → Vendors to keep its bills together.' : ''}
      </p>
    </div>
  );
};
