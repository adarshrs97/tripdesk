import type { Vehicle } from '../../services/mastersService';

/** Vehicle lists lead with the model (what people ask for), then the number. */

const TYPE_NAMES: Record<Vehicle['vehicleType'], string> = {
  sedan: 'Sedan',
  ertiga: 'Ertiga / MUV',
  innova: 'Innova',
  tempo_traveller: 'Tempo Traveller',
  luxury: 'Luxury',
};

export const vehicleModel = (v: Pick<Vehicle, 'makeModel' | 'vehicleType'>) => {
  const model = v.makeModel?.trim() || '';
  // A model like "2013" says nothing by itself, so put the type in front of it
  return /[a-z]/i.test(model) ? model : [TYPE_NAMES[v.vehicleType] || 'Vehicle', model].filter(Boolean).join(' ');
};

export const vehicleLabel = (v: Pick<Vehicle, 'makeModel' | 'vehicleType' | 'displayRegNo'>) => `${vehicleModel(v)} · ${v.displayRegNo}`;

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Every word typed must match the model, type or number. Sorted by model, then number. */
export function searchVehicles<T extends Vehicle>(list: T[], query: string): T[] {
  const words = query.split(/[\s·]+/).map(squash).filter(Boolean);
  return list
    .filter((v) => {
      const hay = [v.makeModel, TYPE_NAMES[v.vehicleType], v.vehicleType, v.displayRegNo, v.regNo].map((x) => squash(x || ''));
      return words.every((w) => hay.some((h) => h.includes(w)));
    })
    .sort((a, b) => vehicleModel(a).localeCompare(vehicleModel(b)) || a.displayRegNo.localeCompare(b.displayRegNo));
}
