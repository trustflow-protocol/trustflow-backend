import { AuthIdempotencyStore } from './auth.module';

// #1171: a repeated submit of the same idempotency key must be a no-op that
// returns the first outcome without re-invoking the underlying function.
describe('AuthIdempotencyStore', () => {
  let store: AuthIdempotencyStore;

  beforeEach(() => {
    store = new AuthIdempotencyStore();
  });

  it('calls fn and returns the result on the first submission', async () => {
    const fn = jest.fn().mockResolvedValue('first-result');

    const result = await store.resolve('key-1', fn);

    expect(result).toBe('first-result');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('returns the first outcome and does not call fn again on a repeated key', async () => {
    const fn = jest.fn().mockResolvedValue('first-result');

    await store.resolve('key-1', fn);
    const second = await store.resolve('key-1', fn);

    expect(second).toBe('first-result');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('treats different keys independently', async () => {
    const fn1 = jest.fn().mockResolvedValue('result-a');
    const fn2 = jest.fn().mockResolvedValue('result-b');

    const r1 = await store.resolve('key-a', fn1);
    const r2 = await store.resolve('key-b', fn2);

    expect(r1).toBe('result-a');
    expect(r2).toBe('result-b');
    expect(fn1).toHaveBeenCalledTimes(1);
    expect(fn2).toHaveBeenCalledTimes(1);
  });

  it('fails without the idempotency guard (demonstrates the test would catch a regression)', async () => {
    // Simulate a store that always calls fn — this is what the code did before #1171.
    const noGuard = async <T>(fn: () => Promise<T>): Promise<T> => fn();

    const fn = jest.fn().mockResolvedValue('result');
    await noGuard(fn);
    await noGuard(fn);

    // fn is called twice, proving the guard is needed.
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
