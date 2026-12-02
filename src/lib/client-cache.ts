"use client";

interface CacheEntry<T = unknown> {
  data: T;
  fetchedAt: number;
}

const MAX_CACHE_ENTRIES = 80;
const DEFAULT_FRESH_MS = 15_000;

const responseCache = new Map<string, CacheEntry>();
const inflightRequests = new Map<string, Promise<unknown>>();

function isBlockedFromCache(url: string): boolean {
  return (
    url.startsWith("/api/vault") ||
    url.startsWith("/api/auth/") ||
    url.startsWith("/api/cli/tokens")
  );
}

function setCacheEntry<T>(url: string, data: T): void {
  if (isBlockedFromCache(url)) return;
  if (responseCache.size >= MAX_CACHE_ENTRIES && !responseCache.has(url)) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(url, { data, fetchedAt: Date.now() });
}

/**
 * Retorna os dados em cache imediatamente (mesmo se estiverem prontos para
 * revalidação em segundo plano) para renderização instantânea (0ms) ao trocar de aba.
 */
export function getCachedJson<T>(url: string): T | null {
  if (isBlockedFromCache(url)) return null;
  const entry = responseCache.get(url);
  return entry ? (entry.data as T) : null;
}

/**
 * Busca JSON com deduplicação de requisições em andamento (in-flight) e cache em memória.
 * Quando `maxAgeMs` > 0 e o cache ainda está fresco, evita refetch redundante.
 */
export async function fetchJsonCached<T>(
  url: string,
  options?: { maxAgeMs?: number; force?: boolean }
): Promise<T> {
  const maxAgeMs = options?.maxAgeMs ?? 0;
  const force = options?.force ?? false;

  if (!force && maxAgeMs > 0 && !isBlockedFromCache(url)) {
    const cached = responseCache.get(url);
    if (cached && Date.now() - cached.fetchedAt < maxAgeMs) {
      return cached.data as T;
    }
  }

  if (!force) {
    const inflight = inflightRequests.get(url);
    if (inflight) return inflight as Promise<T>;
  }

  const promise = (async () => {
    const res = await fetch(url);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        (errData as { error?: string }).error ?? `Erro HTTP ${res.status}`
      );
    }
    const json = (await res.json()) as T;
    setCacheEntry(url, json);
    return json;
  })();

  inflightRequests.set(url, promise);
  try {
    return await promise;
  } finally {
    if (inflightRequests.get(url) === promise) {
      inflightRequests.delete(url);
    }
  }
}

/**
 * Pré-carrega silenciosamente um endpoint (ex.: ao passar o mouse no menu lateral)
 * se ele não tiver sido buscado nos últimos 15 segundos.
 */
export function prefetchJson(url: string, freshMs = DEFAULT_FRESH_MS): void {
  if (isBlockedFromCache(url)) return;
  const cached = responseCache.get(url);
  if (cached && Date.now() - cached.fetchedAt < freshMs) return;
  if (inflightRequests.has(url)) return;
  void fetchJsonCached(url).catch(() => {
    // Prefetch silencioso nunca quebra a UI
  });
}

/**
 * Invalida entradas de cache (ex.: após criar/editar/excluir um registro).
 */
export function invalidateApiCache(prefix?: string): void {
  if (!prefix) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (key.startsWith(prefix)) {
      responseCache.delete(key);
    }
  }
}

export function clearApiCache(): void {
  responseCache.clear();
  inflightRequests.clear();
}
