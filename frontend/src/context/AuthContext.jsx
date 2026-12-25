import { createContext, useContext, useState } from 'react';
import api from '../api';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem('pos_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getHomeRouteForRole(role) {
  return role === 'owner' ? '/dashboard' : '/billing';
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('pos_token'));
  const [role, setRole] = useState(() => localStorage.getItem('pos_role'));
  const [user, setUser] = useState(() => readStoredUser());

  const isAuthenticated = Boolean(token && role);

  async function login(username, password) {
    const { data } = await api.post('/auth/login', { username, password });

    const resolvedUser = data.user || { username, role: data.role };
    const resolvedRole = resolvedUser?.role || data.role;
    const resolvedToken = data.token || 'session-only';

    if (!resolvedRole) {
      throw new Error('Login response did not include a user role');
    }

    localStorage.setItem('pos_token', resolvedToken);
    localStorage.setItem('pos_role', resolvedRole);
    localStorage.setItem('pos_user', JSON.stringify(resolvedUser));

    setToken(resolvedToken);
    setRole(resolvedRole);
    setUser(resolvedUser);

    return { token: resolvedToken, role: resolvedRole, user: resolvedUser };
  }

  function logout() {
    localStorage.removeItem('pos_token');
    localStorage.removeItem('pos_role');
    localStorage.removeItem('pos_user');
    setToken(null);
    setRole(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        role,
        isAuthenticated,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
