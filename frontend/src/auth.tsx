import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";
import type { AuthUser, LoginResponse, Role } from "./types";

type AuthCtx = {
  user: AuthUser | null;
  loading: boolean;
  login: (identifier: string, password: string, expectedRole?: Role) => Promise<AuthUser>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get<AuthUser>("/auth/me");
      setUser(res.data);
    } catch {
      localStorage.removeItem("token");
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const login = async (identifier: string, password: string, expectedRole?: Role) => {
    const res = await api.post<LoginResponse>("/auth/login", {
      identifier,
      password,
      ...(expectedRole ? { expected_role: expectedRole } : {}),
    });
    localStorage.setItem("token", res.data.access_token);
    const u: AuthUser = { ...res.data };
    setUser(u);
    return u;
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, login, logout, refresh }}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(Ctx);
