import { supabase } from '../lib/supabase';
import { invalidateCache, clearCache } from './dataCache';

export const REALTIME_TABLES = [
  'monthly_payments',
  'expenses',
  'balance_adjustments',
  'players',
  'matches',
  'match_players',
  'match_player_stats',
  'seasons',
  'settings',
  'notices',
] as const;

export type RealtimeTable = (typeof REALTIME_TABLES)[number];
export type RealtimeSyncReason = 'realtime' | 'visibility' | 'focus';

export interface RealtimeSyncEvent {
  table: RealtimeTable | '*';
  reason: RealtimeSyncReason;
}

type Subscriber = {
  tables: Set<RealtimeTable>;
  callback: (event: RealtimeSyncEvent) => void;
};

const subscribers = new Set<Subscriber>();
let activeStartCount = 0;
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let focusVisibilityAttached = false;

const tableDebounceTimers = new Map<RealtimeTable, ReturnType<typeof setTimeout>>();
let revalidateDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let lastRevalidateAt = 0;

const REALTIME_DEBOUNCE_MS = 250;
const REVALIDATE_DEBOUNCE_MS = 250;
const REVALIDATE_COOLDOWN_MS = 1200;

export function invalidateCacheForTable(table: RealtimeTable) {
  switch (table) {
    case 'monthly_payments':
      invalidateCache('monthly_payments');
      invalidateCache('public_monthly_summary');
      break;
    case 'expenses':
      invalidateCache('expenses');
      invalidateCache('public_monthly_summary');
      break;
    case 'balance_adjustments':
      invalidateCache('balance_adjustments');
      break;
    case 'players':
      invalidateCache('players');
      invalidateCache('public_monthly_summary');
      break;
    case 'matches':
    case 'match_players':
    case 'match_player_stats':
      invalidateCache('matches');
      invalidateCache('ranking');
      break;
    case 'seasons':
      invalidateCache('seasons');
      break;
    case 'settings':
      invalidateCache('settings');
      break;
    case 'notices':
      invalidateCache('notices');
      break;
  }
}

function notifySubscribers(event: RealtimeSyncEvent) {
  subscribers.forEach((sub) => {
    if (event.table === '*' || sub.tables.has(event.table)) {
      try {
        sub.callback(event);
      } catch (err) {
        console.warn('[RealtimeSync] Erro ao notificar subscriber:', err);
      }
    }
  });
}

function handleTableChange(table: RealtimeTable) {
  invalidateCacheForTable(table);

  if (table === 'seasons' && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('rda_season_status_changed', { detail: { source: 'realtime' } }));
  }

  const existing = tableDebounceTimers.get(table);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    tableDebounceTimers.delete(table);
    notifySubscribers({ table, reason: 'realtime' });
  }, REALTIME_DEBOUNCE_MS);

  tableDebounceTimers.set(table, timer);
}

function scheduleRevalidation(reason: 'visibility' | 'focus') {
  const now = Date.now();
  if (now - lastRevalidateAt < REVALIDATE_COOLDOWN_MS) {
    return;
  }

  if (revalidateDebounceTimer) {
    clearTimeout(revalidateDebounceTimer);
  }

  revalidateDebounceTimer = setTimeout(() => {
    revalidateDebounceTimer = null;
    lastRevalidateAt = Date.now();
    clearCache();
    notifySubscribers({ table: '*', reason });
  }, REVALIDATE_DEBOUNCE_MS);
}

function onVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    scheduleRevalidation('visibility');
  }
}

function onWindowFocus() {
  scheduleRevalidation('focus');
}

/**
 * Inicia a assinatura única de Supabase Realtime nas tabelas principais do app
 * e registra revalidação automática ao voltar para o app (visibilitychange / focus).
 * Retorna função de cleanup segura por contagem de referências.
 */
export function startRealtimeSync(): () => void {
  activeStartCount += 1;

  if (!realtimeChannel && typeof supabase?.channel === 'function') {
    let channel = supabase.channel('rda-global-realtime-sync');
    for (const table of REALTIME_TABLES) {
      channel = channel.on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table },
        () => {
          handleTableChange(table);
        }
      );
    }
    channel.subscribe();
    realtimeChannel = channel;
  }

  if (!focusVisibilityAttached && typeof window !== 'undefined' && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onWindowFocus);
    focusVisibilityAttached = true;
  }

  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    activeStartCount = Math.max(0, activeStartCount - 1);

    if (activeStartCount === 0) {
      if (realtimeChannel && typeof supabase?.removeChannel === 'function') {
        supabase.removeChannel(realtimeChannel);
      }
      realtimeChannel = null;

      if (focusVisibilityAttached && typeof window !== 'undefined' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('focus', onWindowFocus);
        focusVisibilityAttached = false;
      }

      tableDebounceTimers.forEach((t) => clearTimeout(t));
      tableDebounceTimers.clear();
      if (revalidateDebounceTimer) {
        clearTimeout(revalidateDebounceTimer);
        revalidateDebounceTimer = null;
      }
    }
  };
}

/**
 * Inscreve um componente para receber notificações de atualização em tempo real
 * (Realtime ou revalidação ao focar/voltar ao app) para um conjunto de tabelas.
 */
export function subscribeRealtimeSync(
  tables: readonly RealtimeTable[],
  callback: (event: RealtimeSyncEvent) => void
): () => void {
  const subscriber: Subscriber = {
    tables: new Set(tables),
    callback,
  };
  subscribers.add(subscriber);

  return () => {
    subscribers.delete(subscriber);
  };
}

/**
 * Utilitário para testes automatizados resetarem estado interno entre execuções.
 */
export function resetRealtimeSyncForTests() {
  activeStartCount = 0;
  if (realtimeChannel && typeof supabase?.removeChannel === 'function') {
    supabase.removeChannel(realtimeChannel);
  }
  realtimeChannel = null;
  if (focusVisibilityAttached && typeof window !== 'undefined' && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('focus', onWindowFocus);
    focusVisibilityAttached = false;
  }
  tableDebounceTimers.forEach((t) => clearTimeout(t));
  tableDebounceTimers.clear();
  if (revalidateDebounceTimer) {
    clearTimeout(revalidateDebounceTimer);
    revalidateDebounceTimer = null;
  }
  lastRevalidateAt = 0;
  subscribers.clear();
}
