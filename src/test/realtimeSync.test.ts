import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { supabase } from '../lib/supabase';
import {
  REALTIME_TABLES,
  startRealtimeSync,
  subscribeRealtimeSync,
  resetRealtimeSyncForTests,
} from '../services/realtimeSync';

describe('realtimeSync — Sincronização em Tempo Real e Revalidação', () => {
  let handlersByTable: Record<string, () => void>;
  let mockChannel: any;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    resetRealtimeSyncForTests();

    handlersByTable = {};
    mockChannel = {
      on: vi.fn((_event: string, filter: { table: string }, cb: () => void) => {
        handlersByTable[filter.table] = cb;
        return mockChannel;
      }),
      subscribe: vi.fn(() => mockChannel),
    };

    (supabase.channel as any).mockReturnValue(mockChannel);
  });

  afterEach(() => {
    resetRealtimeSyncForTests();
    vi.useRealTimers();
  });

  it('assina postgres_changes em todas as tabelas principais do RDA', () => {
    const stop = startRealtimeSync();

    expect(supabase.channel).toHaveBeenCalledWith('rda-global-realtime-sync');
    for (const table of REALTIME_TABLES) {
      expect(handlersByTable[table]).toBeTypeOf('function');
    }
    expect(mockChannel.subscribe).toHaveBeenCalledTimes(1);

    stop();
    expect(supabase.removeChannel).toHaveBeenCalledWith(mockChannel);
  });

  it('notifica subscribers da tabela alterada com debounce curto (250ms)', () => {
    const stop = startRealtimeSync();
    const paymentsCb = vi.fn();
    const seasonsCb = vi.fn();

    const unsubPayments = subscribeRealtimeSync(['monthly_payments'], paymentsCb);
    const unsubSeasons = subscribeRealtimeSync(['seasons'], seasonsCb);

    // Dispara 3 alterações rápidas em monthly_payments
    handlersByTable['monthly_payments']();
    handlersByTable['monthly_payments']();
    handlersByTable['monthly_payments']();

    expect(paymentsCb).not.toHaveBeenCalled();

    vi.advanceTimersByTime(300);

    expect(paymentsCb).toHaveBeenCalledTimes(1);
    expect(paymentsCb).toHaveBeenCalledWith({ table: 'monthly_payments', reason: 'realtime' });
    expect(seasonsCb).not.toHaveBeenCalled();

    unsubPayments();
    unsubSeasons();
    stop();
  });

  it('revalida subscribers ao voltar ao foco da janela (focus) e ao ficar visível (visibilitychange)', () => {
    const stop = startRealtimeSync();
    const cb = vi.fn();
    const unsub = subscribeRealtimeSync(['monthly_payments'], cb);

    window.dispatchEvent(new Event('focus'));
    vi.advanceTimersByTime(300);

    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenCalledWith({ table: '*', reason: 'focus' });

    // Respeita cooldown curto para evitar rajadas duplicadas entre focus e visibilitychange
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(300);
    expect(cb).toHaveBeenCalledTimes(1);

    // Após o cooldown (1200ms), nova revalidação funciona
    vi.advanceTimersByTime(1300);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(300);
    expect(cb).toHaveBeenCalledTimes(2);
    expect(cb).toHaveBeenLastCalledWith({ table: '*', reason: 'visibility' });

    unsub();
    stop();
  });
});
