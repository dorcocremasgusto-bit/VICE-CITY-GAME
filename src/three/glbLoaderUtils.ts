const GLB_MAGIC_UINT32 = 0x46546c67; // "glTF" en little-endian

/**
 * Vérifie qu'un ArrayBuffer correspond bien à un fichier GLB complet et intact
 * (en-tête magique "glTF", version valide et taille déclarée <= taille reçue).
 */
export function isValidGlbBuffer(buffer: ArrayBuffer): boolean {
  if (!buffer || buffer.byteLength < 20) return false;
  const dv = new DataView(buffer);
  const magic = dv.getUint32(0, true);
  if (magic !== GLB_MAGIC_UINT32) return false;
  const version = dv.getUint32(4, true);
  if (version !== 2 && version !== 1) return false;
  const declaredLen = dv.getUint32(8, true);
  return declaredLen >= 20 && declaredLen <= buffer.byteLength;
}

/**
 * Résout une URL relative au répertoire public de l'application (fonctionne en dev,
 * en preview, en build de production et sur sous-chemins).
 */
export function resolvePublicModelUrl(filename: string): string {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}models/${filename}`;
}

async function fetchSingleGlbAttempt(
  url: string,
  timeoutMs: number,
  onProgress?: (fraction: number | null) => void,
): Promise<ArrayBuffer> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const isCrossOrigin = /^https?:\/\//i.test(url);
    const response = await fetch(url, {
      mode: isCrossOrigin ? 'cors' : 'same-origin',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const contentType = response.headers.get('content-type') || '';
    // Si un serveur SPA renvoie index.html (200 OK) pour une URL locale absente, rejeter immédiatement
    if (/text\/html/i.test(contentType)) {
      throw new Error('Réponse HTML inattendue au lieu d’un fichier GLB');
    }

    const contentEncoding = response.headers.get('content-encoding') || '';
    const rawContentLength = Number(response.headers.get('content-length')) || 0;
    const expectedLength = contentEncoding ? 0 : rawContentLength;

    let buffer: ArrayBuffer;
    if (!response.body || !expectedLength) {
      onProgress?.(null);
      buffer = await response.arrayBuffer();
      onProgress?.(1);
    } else {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.length;
          onProgress?.(Math.min(0.99, received / expectedLength));
        }
      }

      if (expectedLength > 0 && received < expectedLength) {
        throw new Error(`Téléchargement incomplet (${received}/${expectedLength} octets)`);
      }

      const out = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.length;
      }
      buffer = out.buffer;
      onProgress?.(1);
    }

    if (!isValidGlbBuffer(buffer)) {
      throw new Error('Fichier GLB invalide ou corrompu');
    }
    return buffer;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export interface CachedGlbFetcher {
  load: (onProgress?: (fraction: number | null) => void) => Promise<ArrayBuffer>;
  invalidate: () => void;
}

/**
 * Télécharge et met en cache un fichier GLB en essayant successivement plusieurs sources
 * (copie locale même origine -> miroir GitHub officiel) avec délai d'attente, validation
 * binaire GLB et invalidation automatique en cas d'échec ou d'erreur de parsing.
 */
export function createCachedGlbFetcher(
  urls: readonly string[],
  label: string,
  timeoutMs = 35000,
): CachedGlbFetcher {
  let cachedPromise: Promise<ArrayBuffer> | null = null;

  return {
    load: (onProgress?: (fraction: number | null) => void): Promise<ArrayBuffer> => {
      if (cachedPromise) {
        onProgress?.(1);
        return cachedPromise;
      }

      const activePromise = (async () => {
        const errors: string[] = [];
        for (let i = 0; i < urls.length; i++) {
          const url = urls[i];
          try {
            return await fetchSingleGlbAttempt(url, timeoutMs, onProgress);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            errors.push(msg);
            if (i < urls.length - 1) {
              await new Promise((r) => globalThis.setTimeout(r, 200));
            }
          }
        }
        const detail = errors[errors.length - 1] || 'Erreur réseau inconnue';
        throw new Error(`Échec du chargement du ${label} (${detail})`);
      })().catch((err) => {
        if (cachedPromise === activePromise) {
          cachedPromise = null;
        }
        throw err;
      });

      cachedPromise = activePromise;
      return activePromise;
    },
    invalidate: () => {
      cachedPromise = null;
    },
  };
}

const sharedUrlBufferCache = new Map<string, Promise<ArrayBuffer>>();

/**
 * Télécharge un fichier GLB en binaire pur (ArrayBuffer) hors du thread principal
 * avec cache partagé par URL. Évite tout double téléchargement (ex. Tesla partagée
 * entre la ville et le trafic) et n'exécute aucun parsing 3D pendant le prefetch réseau.
 */
export function fetchGlbBufferCached(
  url: string,
  timeoutMs = 45000,
): Promise<ArrayBuffer> {
  const existing = sharedUrlBufferCache.get(url);
  if (existing) return existing;

  const p = fetchSingleGlbAttempt(url, timeoutMs).catch((err) => {
    if (sharedUrlBufferCache.get(url) === p) {
      sharedUrlBufferCache.delete(url);
    }
    throw err;
  });

  sharedUrlBufferCache.set(url, p);
  return p;
}

/**
 * Retire une entrée du cache binaire partagé (ex. si le parsing GLTF échoue)
 * pour permettre un retéléchargement propre.
 */
export function invalidateGlbBufferCache(url: string): void {
  sharedUrlBufferCache.delete(url);
}

/**
 * File unique sérialisée pour le parsing GLTFLoader.parse afin d'éviter de saturer
 * le thread principal (freezes UI / clics bloqués) lorsque plusieurs gros GLB
 * finissent de télécharger en même temps.
 */
let parseQueueTail: Promise<void> = Promise.resolve();

export function enqueueGlbParse<T>(task: () => Promise<T>, yieldMs = 16): Promise<T> {
  const run = parseQueueTail.then(async () => {
    const result = await task();
    if (yieldMs > 0) {
      await new Promise<void>((r) => globalThis.setTimeout(r, yieldMs));
    }
    return result;
  });
  parseQueueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
