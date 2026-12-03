import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { kuroAuth, kuroGoogleProvider } from '../core/kuro_vault.ts';

/**
 * ログインユーザー専用のFirebase認証状態コンテキスト。
 */
interface KuroAuthState {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const KuroAuthContext = createContext<KuroAuthState | null>(null);

export function KuroAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(kuroAuth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  async function signInWithGoogle() {
    setAuthError(null);
    try {
      await signInWithPopup(kuroAuth, kuroGoogleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    }
  }

  async function logout() {
    setAuthError(null);
    await signOut(kuroAuth);
  }

  return (
    <KuroAuthContext.Provider value={{ user, authReady, authError, signInWithGoogle, logout }}>
      {children}
    </KuroAuthContext.Provider>
  );
}

export function useKuroAuth() {
  const ctx = useContext(KuroAuthContext);
  if (!ctx) throw new Error('useKuroAuth must be used inside KuroAuthProvider');
  return ctx;
}
