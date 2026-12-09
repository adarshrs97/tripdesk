import { SupplierProfile } from '../types';

/**
 * Issuing company profiles (requirements §4.4b "Choice of issuing company profile").
 * Every value below is printed on one of the reference invoices; nothing is invented.
 * IDs match supplier_profiles in the database so contracts resolve to the right letterhead.
 *
 *  - StarCiti Group: reference/PHOTO-2026-09-28 (Format B)
 *  - M/S City Tours & Travels: reference/Invoice VTL August 2026- Monthly.pdf (Format A)
 *
 * Bank details, GSTIN and logo are left blank until the owner supplies them.
 */
export const SUPPLIER_ID_STARCITI = 'a0000000-0000-0000-0000-000000000001';
export const SUPPLIER_ID_CITY_TOURS = 'a0000000-0000-0000-0000-000000000002';

/** Old local-only ids → database ids (profiles saved in the browser before this change). */
export const LEGACY_SUPPLIER_IDS: Record<string, string> = {
  'supplier-starciti-group': SUPPLIER_ID_STARCITI,
  'supplier-city-tours': SUPPLIER_ID_CITY_TOURS,
};

export const INITIAL_SUPPLIERS: SupplierProfile[] = [
  {
    id: SUPPLIER_ID_STARCITI,
    tradeName: 'StarCiti Group',
    legalName: 'StarCiti Group',
    contactPerson: 'Mr. M. Ratnaraj',
    address: 'Killipalam - Attakulangara Bypass Road, Near Killipalam Jn',
    city: 'Trivandrum',
    state: 'Kerala',
    pincode: '695002',
    phone: '+91 623 860 320 0',
    secondaryPhone: '+91 8136910938',
    email: 'ratnaraaj@yahoo.com',
    pan: 'BGYPM6861Q',
    gstin: '',
    sacCode: '996601',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    invoicePrefix: 'STC',
    promoText: '',
    roundingMode: 'down',
    isDefault: true,
  },
  {
    id: SUPPLIER_ID_CITY_TOURS,
    tradeName: 'M/S City Tours & Travels',
    legalName: 'Mr. M. Ratnaraj',
    contactPerson: 'Mr. M. Ratnaraj',
    address: 'Killipalam',
    city: 'Trivandrum',
    state: 'Kerala',
    pincode: '695002',
    phone: '6238603200',
    secondaryPhone: '8136910938',
    email: 'ratnaraaj@yahoo.com',
    pan: 'BGYPM6861Q',
    gstin: '',
    sacCode: '996601',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    invoicePrefix: '108',
    promoText: '',
    roundingMode: 'down',
    isDefault: false,
  },
];
