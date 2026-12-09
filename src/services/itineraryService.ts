import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Itinerary, ItineraryContent, ItineraryInputs } from '../engine/itinerary/types';
import { pushHistory } from '../engine/itinerary/checks';
import type { Quote } from '../engine/dispatch/types';

const TABLE = 'itineraries';

export function rowToItinerary(r: any): Itinerary {
  return {
    id: r.id,
    number: r.number,
    title: r.title || '',
    status: r.status,
    supplierId: r.supplier_id,
    inputs: (r.inputs || { mode: 'form', interests: [], includeGuestName: false }) as ItineraryInputs,
    content: (r.content as ItineraryContent) || null,
    quoteId: r.quote_id || undefined,
    duplicatedFrom: r.duplicated_from || undefined,
    tags: r.tags || [],
    isTemplate: !!r.is_template,
    history: (r.history as ItineraryContent[]) || [],
    createdBy: r.created_by || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** number, created_by, created_at and updated_at are owned by the database. */
function itineraryToRow(it: Itinerary): Record<string, any> {
  return {
    title: it.title,
    status: it.status,
    supplier_id: it.supplierId,
    inputs: it.inputs,
    content: it.content,
    quote_id: it.quoteId ?? null,
    duplicated_from: it.duplicatedFrom ?? null,
    tags: it.tags,
    is_template: it.isTemplate,
    history: it.history,
  };
}

function sameContent(a: ItineraryContent | null, b: ItineraryContent | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** History after saving `next` over `prev`: previous content is pushed only when it changed. */
export function nextHistory(
  history: ItineraryContent[],
  prev: ItineraryContent | null,
  next: ItineraryContent | null,
  record: boolean,
): ItineraryContent[] {
  if (!record || !prev || sameContent(prev, next)) return history;
  return pushHistory(history, prev);
}

function daysBetween(start?: string, end?: string): number | undefined {
  if (!start || !end) return undefined;
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return undefined;
  return Math.round((e - s) / 86400000) + 1;
}

/** Trip facts only: never phone, email, name, prices or notes. */
export function inputsFromQuote(q: Quote): ItineraryInputs {
  const t = q.trip;
  const startDate = t?.pickupDate || q.startDate || undefined;
  const endDate = t?.dropDate || q.endDate || undefined;
  const out: ItineraryInputs = {
    mode: 'form',
    start: t?.pickupPlace || q.pickupLocation || undefined,
    end: t?.dropPlace || q.dropLocation || undefined,
    startDate,
    days: t?.days || daysBetween(startDate, endDate),
    adults: t?.groupSize,
    vehicle: q.vehicleCategory || undefined,
    places: t?.placesToVisit || undefined,
    hotelCategory: q.stay?.required ? q.stay.propertyType || undefined : undefined,
    meals: q.food?.required ? q.food.mealsIncluded || undefined : undefined,
    interests: [],
    includeGuestName: false,
  };
  (Object.keys(out) as Array<keyof ItineraryInputs>).forEach((k) => out[k] === undefined && delete out[k]);
  return out;
}

function defaultTitle(inputs: ItineraryInputs): string {
  if (inputs.start && inputs.end) return `${inputs.start} to ${inputs.end}`;
  return inputs.places || 'New itinerary';
}

function ensureDb() {
  if (!isSupabaseConfigured) throw new Error('Database is not configured.');
}

function fail(action: string, error: { message: string } | null): never {
  throw new Error(`Itinerary ${action} failed: ${error?.message ?? 'unknown error'}`);
}

async function quoteSupplier(quoteId: string): Promise<string> {
  const { data, error } = await supabase.from('quotes').select('supplier_id').eq('id', quoteId).maybeSingle();
  if (error) fail('quote lookup', error);
  if (!data) throw new Error('Quote not found.');
  return data.supplier_id;
}

export class ItineraryService {
  static async list(): Promise<Itinerary[]> {
    ensureDb();
    const { data, error } = await supabase.from(TABLE).select('*').order('updated_at', { ascending: false });
    if (error) fail('list', error);
    return (data || []).map(rowToItinerary);
  }

  static async get(id: string): Promise<Itinerary | null> {
    ensureDb();
    const { data, error } = await supabase.from(TABLE).select('*').eq('id', id).maybeSingle();
    if (error) fail('load', error);
    return data ? rowToItinerary(data) : null;
  }

  private static async require(id: string): Promise<Itinerary> {
    const it = await ItineraryService.get(id);
    if (!it) throw new Error('Itinerary not found.');
    return it;
  }

  static async create(inputs: ItineraryInputs, opts?: { quoteId?: string; supplierId: string }): Promise<Itinerary> {
    ensureDb();
    if (!opts?.supplierId) throw new Error('A supplier is required to create an itinerary.');
    if (opts.quoteId && (await quoteSupplier(opts.quoteId)) !== opts.supplierId) {
      throw new Error('The quote belongs to a different supplier.');
    }
    const row = {
      title: defaultTitle(inputs),
      status: 'draft',
      supplier_id: opts.supplierId,
      inputs,
      content: null,
      quote_id: opts.quoteId ?? null,
      history: [],
    };
    const { data, error } = await supabase.from(TABLE).insert(row).select().single();
    if (error || !data) fail('create', error);
    return rowToItinerary(data);
  }

  /** Saves edits. History comes from the database copy, never from the client. */
  static async save(it: Itinerary, opts?: { recordHistory?: boolean }): Promise<Itinerary> {
    ensureDb();
    const existing = await ItineraryService.require(it.id);
    const CONFLICT = 'This itinerary was changed by someone else. Reload and try again.';
    if (it.updatedAt && it.updatedAt !== existing.updatedAt) throw new Error(CONFLICT);
    const history = nextHistory(existing.history, existing.content, it.content, opts?.recordHistory !== false);
    const row = { ...itineraryToRow({ ...it, history }), quote_id: existing.quoteId ?? null, duplicated_from: existing.duplicatedFrom ?? null, supplier_id: existing.supplierId };
    const { data, error } = await supabase.from(TABLE).update(row).eq('id', it.id).eq('updated_at', existing.updatedAt).select();
    if (error) fail('save', error);
    if (!data || data.length === 0) throw new Error(CONFLICT);
    return rowToItinerary(data[0]);
  }

  static async duplicate(id: string): Promise<Itinerary> {
    ensureDb();
    const src = await ItineraryService.require(id);
    const row = {
      title: src.title,
      status: 'draft',
      supplier_id: src.supplierId,
      inputs: src.inputs,
      content: src.content,
      quote_id: null,
      duplicated_from: src.id,
      tags: src.tags,
      is_template: false,
      history: [],
    };
    const { data, error } = await supabase.from(TABLE).insert(row).select().single();
    if (error || !data) fail('duplicate', error);
    return rowToItinerary(data);
  }

  /** Restores the previous saved version and drops it from history. */
  static async undo(id: string): Promise<Itinerary> {
    ensureDb();
    const it = await ItineraryService.require(id);
    if (it.history.length === 0) throw new Error('Nothing to undo.');
    const [prev, ...rest] = it.history;
    const { data, error } = await supabase.from(TABLE).update({ content: prev, history: rest }).eq('id', id).eq('updated_at', it.updatedAt).select();
    if (error) fail('undo', error);
    if (!data || data.length === 0) throw new Error('This itinerary was changed by someone else. Reload and try again.');
    return rowToItinerary(data[0]);
  }

  /** Admin only (enforced by RLS). */
  static async remove(id: string): Promise<void> {
    ensureDb();
    const { error } = await supabase.from(TABLE).delete().eq('id', id);
    if (error) fail('delete', error);
  }

  static async linkQuote(id: string, quoteId: string | null): Promise<Itinerary> {
    ensureDb();
    const it = await ItineraryService.require(id);
    if (quoteId && (await quoteSupplier(quoteId)) !== it.supplierId) {
      throw new Error('The quote belongs to a different supplier.');
    }
    const { data, error } = await supabase.from(TABLE).update({ quote_id: quoteId }).eq('id', id).select().single();
    if (error || !data) fail('link', error);
    return rowToItinerary(data);
  }

  static async listForQuote(quoteId: string): Promise<Itinerary[]> {
    ensureDb();
    const { data, error } = await supabase.from(TABLE).select('*').eq('quote_id', quoteId).order('updated_at', { ascending: false });
    if (error) fail('list', error);
    return (data || []).map(rowToItinerary);
  }

  static inputsFromQuote(q: Quote): ItineraryInputs {
    return inputsFromQuote(q);
  }
}
