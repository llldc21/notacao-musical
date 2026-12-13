import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAutosave } from '../domain/storage/autosave';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createAutosave', () => {
  it('faz debounce de 300 ms e reinicia a cada schedule', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const autosave = createAutosave(save, 300);

    autosave.schedule();
    await vi.advanceTimersByTimeAsync(200);
    autosave.schedule();
    await vi.advanceTimersByTimeAsync(299);
    expect(save).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('flush grava na hora e cancela o timer', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const autosave = createAutosave(save, 300);

    autosave.schedule();
    await autosave.flush();
    expect(save).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(400);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('serializa gravações e tenta de novo depois de uma falha', async () => {
    let calls = 0;
    const save = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error('falha');
    });
    const autosave = createAutosave(save, 300);

    autosave.schedule();
    await expect(autosave.flush()).rejects.toThrow('falha');

    autosave.schedule();
    await autosave.flush();
    expect(save).toHaveBeenCalledTimes(2);
  });
});
