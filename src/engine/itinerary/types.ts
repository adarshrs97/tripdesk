// Itinerary builder: content schema and shared types.

export type ItemType = 'travel' | 'sight' | 'meal' | 'activity' | 'stay' | 'free';

export interface ItineraryItem {
  id: string;
  time?: string;
  title: string;
  detail?: string;
  type: ItemType;
}

export interface ItineraryDay {
  id: string;
  day: number;
  date?: string;
  title: string;
  theme?: string;
  overnight?: string;
  items: ItineraryItem[];
  driveNote?: string;
  tip?: string;
}

export interface ItineraryContent {
  schemaVersion: 1;
  title: string;
  tagline: string;
  summary: string;
  trip: {
    start: string;
    end: string;
    days: number;
    nights: number;
    groupSize?: number;
    vehicle?: string;
  };
  highlights: string[];
  days: ItineraryDay[];
  inclusions: string[];
  exclusions: string[];
  packingTips: string[];
  notes: string[];
}

export type SectionKey = 'highlights' | 'inclusions' | 'exclusions' | 'packingTips' | 'notes' | 'summary';

export interface ItineraryInputs {
  mode: 'form' | 'text';
  rawText?: string;
  start?: string;
  end?: string;
  startDate?: string;
  days?: number;
  adults?: number;
  kids?: number;
  vehicle?: string;
  places?: string;
  interests: string[];
  pace?: 'relaxed' | 'balanced' | 'packed';
  hotelCategory?: string;
  meals?: string;
  mustInclude?: string;
  avoid?: string;
  tone?: string;
  guestName?: string;
  includeGuestName: boolean;
}

export interface Itinerary {
  id: string;
  number: string;
  title: string;
  status: 'draft' | 'ready' | 'sent';
  supplierId: string;
  inputs: ItineraryInputs;
  content: ItineraryContent | null;
  quoteId?: string;
  duplicatedFrom?: string;
  tags: string[];
  isTemplate: boolean;
  history: ItineraryContent[];
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export const INTEREST_OPTIONS: string[] = [
  'nature', 'temples', 'adventure', 'honeymoon', 'family', 'food',
  'backwaters', 'wildlife', 'beaches', 'shopping', 'culture',
];

/** Returns a copy with a uuid on every day and item lacking one. */
export function withIds(c: ItineraryContent): ItineraryContent {
  return {
    ...c,
    days: c.days.map((d) => ({
      ...d,
      id: d.id || crypto.randomUUID(),
      items: d.items.map((i) => ({ ...i, id: i.id || crypto.randomUUID() })),
    })),
  };
}

export type StrippedItem = Omit<ItineraryItem, 'id'>;
export type StrippedDay = Omit<ItineraryDay, 'id' | 'items'> & { items: StrippedItem[] };
export type StrippedContent = Omit<ItineraryContent, 'days'> & { days: StrippedDay[] };

/** Returns a copy with day/item ids removed (for prompts). */
export function stripIds(c: ItineraryContent): StrippedContent {
  return {
    ...c,
    days: c.days.map((d) => {
      const { id: _dayId, items, ...day } = d;
      return {
        ...day,
        items: items.map((i) => {
          const { id: _itemId, ...item } = i;
          return item;
        }),
      };
    }),
  };
}
