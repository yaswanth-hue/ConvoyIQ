import { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../models/authApi.js';
import { clearToken, getToken, setToken } from '../models/apiClient.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  useEffect(() => {
    if (!getToken()) return;
    authApi.me().then(setUser).catch(() => clearToken()).finally(() => setLoading(false));
  }, []);

  const finish = (r) => { setToken(r.token); setUser(r.user); };
  const login = async (email, password) => finish(await authApi.login(email, password));
  const register = async (name, email, password) => finish(await authApi.register(name, email, password));
  const logout = () => { clearToken(); setUser(null); };

  return <Ctx.Provider value={{ user, loading, login, register, logout }}>{children}</Ctx.Provider>;
}
