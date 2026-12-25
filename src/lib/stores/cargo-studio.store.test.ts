import { afterEach, describe, expect, it, vi } from 'vitest';
import { listStudioDrafts, newStudioDraft, saveStudioDraft } from './cargo-studio.store';

afterEach(() => vi.unstubAllGlobals());

describe('propositions du studio', () => {
  it('conserve plusieurs propositions et met à jour celle qui est enregistrée', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
    });
    const first = newStudioDraft(false);
    const second = newStudioDraft(false);
    first.client = 'Client A';
    second.client = 'Client B';
    expect(saveStudioDraft(first)).toBe(true);
    expect(saveStudioDraft(second)).toBe(true);
    first.title = 'Proposition révisée';
    expect(saveStudioDraft(first)).toBe(true);
    expect(listStudioDrafts()).toHaveLength(2);
    expect(listStudioDrafts().find(e => e.draft.id === first.id)?.draft.title).toBe('Proposition révisée');
  });
});
