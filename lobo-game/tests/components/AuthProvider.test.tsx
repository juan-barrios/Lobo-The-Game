import { render, screen, waitFor } from '@testing-library/react';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';

function Probe() {
  const { user } = useAuth();
  return <div>uid:{user?.uid}</div>;
}

afterEach(() => {
  vi.mocked(onAuthStateChanged).mockImplementation((_auth, callback) => {
    callback({ uid: 'test-anonymous-uid', isAnonymous: true } as never);
    return vi.fn();
  });
  vi.mocked(signInAnonymously).mockResolvedValue({ user: { uid: 'test-anonymous-uid', isAnonymous: true } } as never);
});

describe('Firebase Anonymous Authentication initialization', () => {
  it('shows an authentication loading state until Firebase resolves', () => {
    vi.mocked(onAuthStateChanged).mockImplementationOnce(() => vi.fn());
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(screen.getByRole('status')).toHaveTextContent(/secure game session/i);
  });

  it('signs in anonymously when no persisted Firebase user exists', async () => {
    vi.mocked(onAuthStateChanged).mockImplementationOnce((_auth, callback) => {
      callback(null);
      return vi.fn();
    });
    vi.mocked(signInAnonymously).mockResolvedValueOnce({ user: { uid: 'new-anonymous-uid', isAnonymous: true } } as never);
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('uid:new-anonymous-uid')).toBeInTheDocument());
  });

  it('shows a safe error when anonymous sign-in fails', async () => {
    vi.mocked(onAuthStateChanged).mockImplementationOnce((_auth, callback) => {
      callback(null);
      return vi.fn();
    });
    vi.mocked(signInAnonymously).mockRejectedValueOnce(new Error('provider unavailable'));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/unable to initialize/i));
  });
});
