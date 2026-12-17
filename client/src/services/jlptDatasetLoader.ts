import type * as JlptDatasetModule from '../data/jlpt/jlptDataset';

export type JlptDatasetApi = Pick<
  typeof JlptDatasetModule,
  | 'getJLPTMcqQuestions'
  | 'getJLPTStarQuestions'
  | 'getJLPTReadingPassages'
  | 'getJLPTListeningItems'
>;

let loadedDataset: JlptDatasetApi | null = null;
let loadPromise: Promise<JlptDatasetApi> | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function isJlptDatasetLoaded(): boolean {
  return loadedDataset !== null;
}

export function getJlptDatasetSync(): JlptDatasetApi | null {
  return loadedDataset;
}

/**
 * Called synchronously when `jlptDataset.ts` evaluates (whether via static import
 * on JLPT pages or dynamic import via `ensureJlptDatasetLoaded()`).
 */
export function registerJlptDataset(api: JlptDatasetApi): void {
  if (loadedDataset) return;
  loadedDataset = api;
  notifyListeners();
}

export function subscribeJlptDataset(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function ensureJlptDatasetLoaded(): Promise<JlptDatasetApi> {
  if (loadedDataset) return Promise.resolve(loadedDataset);
  if (!loadPromise) {
    loadPromise = import('../data/jlpt/jlptDataset')
      .then((mod) => {
        if (!loadedDataset) {
          loadedDataset = mod;
          notifyListeners();
        }
        return loadedDataset;
      })
      .catch((err) => {
        loadPromise = null;
        throw err;
      });
  }
  return loadPromise;
}

/** Test-only reset helper for verifying lazy-load guards. */
export function __resetJlptDatasetLoaderForTests(): void {
  loadedDataset = null;
  loadPromise = null;
}
