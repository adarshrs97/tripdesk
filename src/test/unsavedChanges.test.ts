import { describe, it, expect, vi } from 'vitest';
import { setUnsaved, hasUnsaved, confirmLeave } from '../lib/unsavedChanges';

describe('unsavedChanges', () => {
  it('tracks flags and gates navigation on confirm', () => {
    expect(confirmLeave(() => false)).toBe(true);
    setUnsaved('a', true);
    expect(hasUnsaved()).toBe(true);
    const no = vi.fn(() => false);
    expect(confirmLeave(no)).toBe(false);
    expect(no).toHaveBeenCalledWith('You have unsaved itinerary changes. Leave without saving?');
    expect(confirmLeave(() => true)).toBe(true);
    setUnsaved('a', false);
    expect(hasUnsaved()).toBe(false);
  });
});
