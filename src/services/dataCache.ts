type Fetcher<T> = () => Promise<T>;

interface CacheEntry<T> {
  data: T | null;
  timestamp: number;
  gcTime: number;
  promise: Promise<T> | null;
}

const cache = new Map<string, CacheEntry<any>>();

/**
 * Tempo padrão de permanência em memória (gcTime) antes de coleta de lixo.
 * Mantém dados em cache durante a sessão mobile sem estourar memória.
 */
export const CACHE_GC_TIME = 15 * 60 * 1000;

/**
 * Tempos de validade (staleTime) por domínio de dados.
 * Evita refetches repetidos ao alternar entre abas no menu inferior.
 */
export const CACHE_TTL = {
  players: 5 * 60 * 1000,
  matches: 3 * 60 * 1000,
  seasons: 5 * 60 * 1000,
  ranking: 3 * 60 * 1000,
  monthly_payments: 2 * 60 * 1000,
  expenses: 2 * 60 * 1000,
  balance_adjustments: 2 * 60 * 1000,
  public_monthly_summary: 2 * 60 * 1000,
  notices: 1 * 60 * 1000,
  settings: 10 * 60 * 1000,
};

function pruneGarbageCollectedEntries(now: number) {
  for (const [key, entry] of cache.entries()) {
    if (!entry.promise && now - entry.timestamp > entry.gcTime) {
      cache.delete(key);
    }
  }
}

export async function getCachedData<T>(
  key: string,
  fetcher: Fetcher<T>,
  staleTime: number,
  gcTime: number = CACHE_GC_TIME
): Promise<T> {
  const now = Date.now();
  pruneGarbageCollectedEntries(now);

  const entry = cache.get(key);

  if (entry) {
    if (now - entry.timestamp < staleTime) {
      if (entry.promise) return entry.promise;
      if (entry.data !== null) return entry.data;
    }
  }

  const effectiveGcTime = Math.max(gcTime, staleTime);
  const promise = fetcher()
    .then((data) => {
      cache.set(key, { data, timestamp: Date.now(), gcTime: effectiveGcTime, promise: null });
      return data;
    })
    .catch((err) => {
      cache.delete(key);
      throw err;
    });

  cache.set(key, { data: entry?.data ?? null, timestamp: now, gcTime: effectiveGcTime, promise });
  return promise;
}

export function invalidateCache(prefix: string) {
  for (const key of cache.keys()) {
    if (
      key.startsWith(prefix) ||
      (prefix === 'monthly_payments' && key.startsWith('public_monthly_summary')) ||
      (prefix === 'expenses' && key.startsWith('public_monthly_summary')) ||
      (prefix === 'players' && key.startsWith('public_monthly_summary'))
    ) {
      cache.delete(key);
    }
  }
}

export function clearCache() {
  cache.clear();
}
