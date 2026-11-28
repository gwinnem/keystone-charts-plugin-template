import { vi } from 'vitest';

export interface FakeCtx {
  /** Every method call, in order. */
  calls: Array<[string, unknown[]]>;
  /** Every property set, in order, such as ['strokeStyle', '#fff']. */
  sets: Array<[string, unknown]>;
}

/**
 * Makes every canvas of the jsdom document hand out a recording 2D context (jsdom has none): a method call is logged,
 * a property set is logged and stored. Restore with `vi.restoreAllMocks()`.
 */
export function installFakeCanvas(): FakeCtx {
  const calls: Array<[string, unknown[]]> = [];
  const sets: Array<[string, unknown]> = [];
  const props: Record<string, unknown> = {};
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(_target, key: string) {
      if (key === 'measureText') return (text: string) => ({ width: text.length * 6 });
      if (key in props) return props[key];
      return (...args: unknown[]) => {
        calls.push([key, args]);
      };
    },
    set(_target, key: string, value) {
      props[key] = value;
      sets.push([key, value]);
      return true;
    },
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    type === '2d' ? ctx : null) as unknown as HTMLCanvasElement['getContext']);
  return { calls, sets };
}
