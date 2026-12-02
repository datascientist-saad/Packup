'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { get, post } from '@/lib/api';
import { CartLine, SessionUser } from '@/lib/types';

type AuthValue = {
  user: SessionUser | null;
  ready: boolean;
  setUser: (user: SessionUser | null) => void;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthValue>({ user: null, ready: false, setUser: () => undefined, refresh: async () => undefined });

export function useAuth() {
  return useContext(AuthContext);
}

type CartValue = {
  lines: CartLine[];
  later: CartLine[];
  loading: boolean;
  add: (productId: string, quantity: number) => Promise<void>;
  setQty: (line: CartLine, quantity: number) => Promise<void>;
  remove: (line: CartLine) => Promise<void>;
  saveForLater: (line: CartLine) => Promise<void>;
  moveToCart: (line: CartLine) => Promise<void>;
  refresh: () => Promise<void>;
};

const CartContext = createContext<CartValue | null>(null);

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('Cart is unavailable.');
  return value;
}

const GUEST_KEY = 'pc_cart';
const LATER_KEY = 'pc_later';

function readPairs(key: string) {
  if (typeof window === 'undefined') return [] as Array<{ productId: string; quantity: number }>;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function price(items: Array<{ productId: string; quantity: number }>) {
  if (!items.length) return [] as CartLine[];
  const data = await post<{ items: CartLine[] }>('/pricing', { items });
  return data.items;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient());
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [later, setLater] = useState<CartLine[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!localStorage.getItem('pc_token')) {
      setUser(null);
      return;
    }
    try {
      setUser(await get<SessionUser>('/auth/me'));
    } catch {
      setUser(null);
    }
  }, []);

  const refreshCart = useCallback(async () => {
    setLoading(true);
    try {
      if (localStorage.getItem('pc_token')) {
        const cart = await get<{ items: CartLine[] }>('/cart');
        setLines(cart.items);
        setLater(await price(readPairs(LATER_KEY)));
      } else {
        setLines(await price(readPairs(GUEST_KEY)));
        setLater(await price(readPairs(LATER_KEY)));
      }
    } catch {
      setLines([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setReady(true));
  }, [refreshUser]);

  useEffect(() => {
    if (!ready || !user || user.onboardingCompleted) return;
    const path = window.location.pathname;
    if (path.includes('/onboarding') || path.includes('/auth/callback')) return;
    const locale = path.startsWith('/ar') ? 'ar' : 'en';
    window.location.replace(`/${locale}/onboarding`);
  }, [ready, user]);

  useEffect(() => {
    if (!ready) return;
    const guest = readPairs(GUEST_KEY);
    if (user && guest.length) {
      post('/cart/merge', { items: guest })
        .then(() => localStorage.removeItem(GUEST_KEY))
        .finally(refreshCart);
      return;
    }
    refreshCart();
  }, [ready, user, refreshCart]);

  const cart = useMemo<CartValue>(() => {
    const writeGuest = (next: Array<{ productId: string; quantity: number }>) => localStorage.setItem(GUEST_KEY, JSON.stringify(next));
    return {
      lines,
      later,
      loading,
      refresh: refreshCart,
      async add(productId, quantity) {
        if (user) {
          await post('/cart/items', { productId, quantity });
        } else {
          const pairs = readPairs(GUEST_KEY);
          const found = pairs.find((row) => row.productId === productId);
          if (found) found.quantity += quantity;
          else pairs.push({ productId, quantity });
          writeGuest(pairs);
        }
        await refreshCart();
      },
      async setQty(line, quantity) {
        if (user) {
          await fetchQty(line.id, quantity);
        } else {
          const pairs = readPairs(GUEST_KEY).flatMap((row) => {
            if (row.productId !== line.productId) return [row];
            return quantity > 0 ? [{ productId: row.productId, quantity }] : [];
          });
          writeGuest(pairs);
        }
        await refreshCart();
      },
      async remove(line) {
        if (user) await fetchQty(line.id, 0);
        else writeGuest(readPairs(GUEST_KEY).filter((row) => row.productId !== line.productId));
        await refreshCart();
      },
      async saveForLater(line) {
        const saved = readPairs(LATER_KEY);
        if (!saved.some((row) => row.productId === line.productId)) saved.push({ productId: line.productId, quantity: line.quantity });
        localStorage.setItem(LATER_KEY, JSON.stringify(saved));
        await this.remove(line);
      },
      async moveToCart(line) {
        localStorage.setItem(LATER_KEY, JSON.stringify(readPairs(LATER_KEY).filter((row) => row.productId !== line.productId)));
        await this.add(line.productId, line.quantity);
      },
    };
  }, [lines, later, loading, refreshCart, user]);

  return (
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ user, ready, setUser, refresh: refreshUser }}>
        <CartContext.Provider value={cart}>{children}</CartContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

async function fetchQty(id: string, quantity: number) {
  const { patch, del } = await import('@/lib/api');
  if (quantity <= 0) await del(`/cart/items/${id}`);
  else await patch(`/cart/items/${id}`, { quantity });
}
