import { test, expect } from '@playwright/test';
import { compactId, compactKeys, expandId } from '../../src/routing/compactScope';
import {
  readStorageKey,
  saveReadIds,
  storedReadIds,
} from '../../src/modules/cooperation/notifications/notificationService';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
    clear: () => { store.clear(); },
  };
}

test.describe('compactScope and notification read storage helpers', () => {
  test('TC01: compactKeys defines canonical short query keys', () => {
    expect(compactKeys).toEqual({ orgId: 'o', schoolId: 's', termId: 't' });
  });

  test('TC02: compactId and expandId round-trip valid UUIDs deterministically', () => {
    const sample = '550e8400-e29b-41d4-a716-446655440000';
    const compact = compactId(sample);
    expect(compact).not.toBeNull();
    expect(compact).toHaveLength(22);
    expect(expandId(compact!)).toBe(sample);
    expect(compactId(sample.toUpperCase())).toBe(compact);
  });

  test('TC03: compactId and expandId reject malformed UUIDs and non-canonical encodings', () => {
    expect(compactId('not-a-uuid')).toBeNull();
    expect(compactId('')).toBeNull();
    expect(expandId('short')).toBeNull();
    expect(expandId('!!!!!!!!!!!!!!!!!!!!!!')).toBeNull();
    expect(expandId('AAAAAAAAAAAAAAAAAAAAAB')).toBeNull();
  });

  test('TC04: readStorageKey scopes storage key per organization id', () => {
    expect(readStorageKey('org-ctu-01')).toBe('utbridora_read_notifs_org-ctu-01');
    expect(readStorageKey('org-bk-02')).not.toBe(readStorageKey('org-ctu-01'));
  });

  test('TC05: storedReadIds parses string arrays, filters non-strings, and survives corrupted JSON', () => {
    const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const mem = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true });
    try {
      expect(storedReadIds('org-1')).toEqual([]);
      mem.setItem(readStorageKey('org-1'), JSON.stringify(['n1', 123, null, 'n2']));
      expect(storedReadIds('org-1')).toEqual(['n1', 'n2']);
      mem.setItem(readStorageKey('org-1'), '{broken json');
      expect(storedReadIds('org-1')).toEqual([]);
      mem.setItem(readStorageKey('org-1'), JSON.stringify({ not: 'an array' }));
      expect(storedReadIds('org-1')).toEqual([]);
    } finally {
      if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
      else delete (globalThis as Record<string, unknown>).localStorage;
    }
  });

  test('TC06: saveReadIds merges uniquely and falls back cleanly when storage throws', () => {
    const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const mem = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true });
    try {
      expect(saveReadIds('org-2', ['a', 'b', 'a'])).toEqual(['a', 'b']);
      expect(saveReadIds('org-2', ['b', 'c'])).toEqual(['a', 'b', 'c']);
      expect(storedReadIds('org-2')).toEqual(['a', 'b', 'c']);
      Object.defineProperty(globalThis, 'localStorage', {
        value: {
          getItem: () => '["x"]',
          setItem: () => { throw new Error('QuotaExceededError'); },
        },
        configurable: true,
      });
      expect(saveReadIds('org-2', ['y'])).toEqual(['x', 'y']);
    } finally {
      if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
      else delete (globalThis as Record<string, unknown>).localStorage;
    }
  });
});
