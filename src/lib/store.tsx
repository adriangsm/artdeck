import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_DATA, localRepository, newId, type Settings, type UserData, type UserDataRepository } from './storage';
import { setServerUrl } from './tcgdex';
import type { CollectionItem, SealedItem, Transaction, WishlistItem } from './types';

type NewCollectionItem = Omit<CollectionItem, 'id' | 'addedAt'>;
type NewWishlistItem = Omit<WishlistItem, 'id' | 'addedAt'>;
type NewTransaction = Omit<Transaction, 'id'>;
type NewSealedItem = Omit<SealedItem, 'id' | 'addedAt'>;

interface Store extends UserData {
  ready: boolean;
  addToCollection(item: NewCollectionItem): void;
  updateCollectionItem(id: string, patch: Partial<CollectionItem>): void;
  removeFromCollection(id: string): void;
  addToWishlist(item: NewWishlistItem): void;
  removeFromWishlist(id: string): void;
  isWished(cardId: string, lang: string): boolean;
  addTransaction(t: NewTransaction): void;
  removeTransaction(id: string): void;
  addSealed(item: NewSealedItem): void;
  updateSealed(id: string, patch: Partial<SealedItem>): void;
  removeSealed(id: string): void;
  updateSettings(patch: Partial<Settings>): void;
  /** Sustituye todos los datos (restaurar copia de seguridad). */
  replaceAll(data: UserData): void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children, repository = localRepository }: { children: ReactNode; repository?: UserDataRepository }) {
  const [data, setData] = useState<UserData>(DEFAULT_DATA);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);
  useEffect(() => {
    repository.load().then((d) => {
      setData(d);
      loaded.current = true;
      setReady(true);
    });
  }, [repository]);

  useEffect(() => {
    if (loaded.current) repository.save(data).catch(() => {});
  }, [data, repository]);

  // El cliente del catálogo necesita saber si hay servidor propio.
  setServerUrl(data.settings.priceServer);

  const update = useCallback((fn: (d: UserData) => UserData) => setData(fn), []);

  const store = useMemo<Store>(
    () => ({
      ...data,
      ready,
      addToCollection: (item) =>
        update((d) => ({
          ...d,
          collection: [{ ...item, id: newId(), addedAt: new Date().toISOString() }, ...d.collection],
        })),
      updateCollectionItem: (id, patch) =>
        update((d) => ({
          ...d,
          collection: d.collection.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        })),
      removeFromCollection: (id) => update((d) => ({ ...d, collection: d.collection.filter((c) => c.id !== id) })),
      addToWishlist: (item) =>
        update((d) => ({
          ...d,
          wishlist: [{ ...item, id: newId(), addedAt: new Date().toISOString() }, ...d.wishlist],
        })),
      removeFromWishlist: (id) => update((d) => ({ ...d, wishlist: d.wishlist.filter((w) => w.id !== id) })),
      isWished: (cardId, lang) => data.wishlist.some((w) => w.cardId === cardId && w.lang === lang),
      addTransaction: (t) =>
        update((d) => ({
          ...d,
          transactions: [{ ...t, id: newId() }, ...d.transactions].sort((a, b) => b.date.localeCompare(a.date)),
        })),
      removeTransaction: (id) => update((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== id) })),
      addSealed: (item) =>
        update((d) => ({ ...d, sealed: [{ ...item, id: newId(), addedAt: new Date().toISOString() }, ...(d.sealed ?? [])] })),
      updateSealed: (id, patch) => update((d) => ({ ...d, sealed: (d.sealed ?? []).map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      removeSealed: (id) => update((d) => ({ ...d, sealed: (d.sealed ?? []).filter((x) => x.id !== id) })),
      updateSettings: (patch) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } })),
      replaceAll: (next) => update(() => next),
    }),
    [data, ready, update],
  );

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore debe usarse dentro de StoreProvider');
  return s;
}
