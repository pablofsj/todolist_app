import { useEffect, useState, type ReactNode } from 'react';

import { createUser, lockoutRemaining, nextLockState, normalizeUsername, unlockUser } from '../lib/auth';
import { AuthContext, type AuthValue } from '../lib/auth-context';
import { getSessionUser, loadLock, loadUsers, saveLock, saveUsers, setSessionUser } from '../lib/storage';

const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<string | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [rememberedUser, setRememberedUser] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    void getSessionUser()
      .then(async (session) => {
        if (!session) return;
        const users = await loadUsers();
        if (active && users.some((candidate) => candidate.username === session)) {
          setRememberedUser(session);
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = async (username: string, password: string) => {
    const name = normalizeUsername(username);
    const now = Date.now();
    const lock = await loadLock(name);

    const remaining = lockoutRemaining(lock, now);
    if (remaining > 0) {
      throw new Error(`Demasiados intentos fallidos. Espera ${remaining} segundos.`);
    }

    try {
      const { users, key: vaultKey } = await unlockUser(await loadUsers(), name, password);
      await saveUsers(users);
      await saveLock(name, null);
      await setSessionUser(name);

      setUser(name);
      setKey(vaultKey);
      setRememberedUser(name);
    } catch (error) {
      await saveLock(name, nextLockState(lock, now));
      throw error;
    }
  };

  const register = async (username: string, password: string) => {
    const { users, key: vaultKey } = await createUser(await loadUsers(), username, password);
    await saveUsers(users);

    const name = normalizeUsername(username);
    await setSessionUser(name);
    setUser(name);
    setKey(vaultKey);
    setRememberedUser(name);
  };

  const logout = async () => {
    await setSessionUser(null);
    setUser(null);
    setKey(null);
    setRememberedUser(null);
  };

  const value: AuthValue = { user, key, rememberedUser, ready, login, register, logout };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthProvider;
