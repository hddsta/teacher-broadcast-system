import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import type { User } from '@/types/types';
import { userStore, logStore } from '@/services/store';

interface AuthContextType {
  user: User | null;
  login: (username: string, password: string) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
  refreshUser: () => void;
  isAuthenticated: boolean;
  hasPermission: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const stored = userStore.getCurrentUser();
    if (stored) {
      const fresh = userStore.getById(stored.id);
      setUser(fresh || stored);
    }
  }, []);

  const refreshUser = () => {
    const stored = userStore.getCurrentUser();
    if (stored) {
      const fresh = userStore.getById(stored.id);
      const updated = fresh || stored;
      setUser(updated);
      userStore.setCurrentUser(updated);
    }
  };

  const login = async (username: string, password: string) => {
    const found = userStore.getByUsername(username);
    if (!found) return { success: false, message: '账号不存在' };
    if (found.password !== password) return { success: false, message: '密码错误' };
    if (found.status === 'disabled') {
      const reason = found.disableReason?.trim();
      return { success: false, message: reason ? `账号已被禁用：${reason}` : '账号已被禁用，请联系管理员' };
    }
    setUser(found);
    userStore.setCurrentUser(found);
    const withLogin = { ...found, lastLoginAt: new Date().toISOString() };
    userStore.save(withLogin);
    userStore.setCurrentUser(withLogin);
    setUser(withLogin);
    logStore.add({ userId: found.id, username: found.displayName, action: '登录', detail: `用户 ${found.displayName} 登录系统` });
    return { success: true, message: '登录成功' };
  };

  const logout = () => {
    if (user) {
      logStore.add({ userId: user.id, username: user.displayName, action: '退出登录', detail: `用户 ${user.displayName} 退出系统` });
    }
    setUser(null);
    userStore.setCurrentUser(null);
  };

  const hasPermission = (perm: string) => {
    if (!user) return false;
    return user.permissions.includes(perm as import('@/types/types').Permission);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, refreshUser, isAuthenticated: !!user, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
