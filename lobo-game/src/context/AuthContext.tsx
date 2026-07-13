import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { auth } from '../firebase';

interface AuthState {
  user: User | null;
  status: 'loading' | 'ready' | 'error';
  error: string | null;
}

const AuthContext = createContext<AuthState>({ user: null, status: 'loading', error: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, status: 'loading', error: null });

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async user => {
      if (!active) return;
      if (user) {
        setState({ user, status: 'ready', error: null });
        return;
      }
      try {
        const credential = await signInAnonymously(auth);
        if (active) setState({ user: credential.user, status: 'ready', error: null });
      } catch {
        if (active) setState({ user: null, status: 'error', error: 'Unable to initialize a secure game session.' });
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const value = useMemo(() => state, [state]);
  if (state.status === 'loading') {
    return <div className="app-status" role="status">Starting your secure game session…</div>;
  }
  if (state.status === 'error') {
    return <div className="app-status error-message" role="alert">{state.error}</div>;
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// The hook intentionally shares the provider module so consumers cannot import the raw context.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  return useContext(AuthContext);
}
