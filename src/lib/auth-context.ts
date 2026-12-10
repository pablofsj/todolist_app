import { createContext, useContext } from 'react';

export interface AuthValue {
  user: string | null;
  /** Llave de la bóveda; solo existe con la sesión desbloqueada. */
  key: CryptoKey | null;
  /** Último usuario de la sesión vigente, para precargar el ingreso. */
  rememberedUser: string | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthValue | null>(null);

export const useAuth = (): AuthValue => {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth debe usarse dentro de AuthProvider.');
  return value;
};
