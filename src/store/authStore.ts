import { create } from 'zustand';
import * as Keychain from 'react-native-keychain';
import { setTokens, clearTokens } from '../api/client';
import { auth } from '../api/endpoints';

const SERVICE = {
  tokens: 'com.sampleapp.tokens',
  user: 'com.sampleapp.user',
};

type User = {
  user_id: number;
  email: string;
  first_name: string;
  last_name: string;
};

type AuthStore = {
  user: User | null;
  userId: number | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (access: string, refresh: string, user: User) => Promise<void>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
};

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  userId: null,
  isAuthenticated: false,
  isLoading: true,

  login: async (access, refresh, user) => {
    await Keychain.setGenericPassword('tokens', JSON.stringify({ access, refresh }), { service: SERVICE.tokens });
    await Keychain.setGenericPassword('user', JSON.stringify(user), { service: SERVICE.user });
    setTokens(access, refresh);
    set({ user, userId: user.user_id, isAuthenticated: true });
  },

  logout: async () => {
    await Keychain.resetGenericPassword({ service: SERVICE.tokens });
    await Keychain.resetGenericPassword({ service: SERVICE.user });
    clearTokens();
    set({ user: null, userId: null, isAuthenticated: false });
  },

  restoreSession: async () => {
    try {
      const tokenCreds = await Keychain.getGenericPassword({ service: SERVICE.tokens });
      const userCreds = await Keychain.getGenericPassword({ service: SERVICE.user });

      if (tokenCreds && userCreds) {
        const { access, refresh } = JSON.parse(tokenCreds.password);
        const cachedUser = JSON.parse(userCreds.password) as User;
        setTokens(access, refresh);

        // Set cached user immediately so the app loads fast
        set({ user: cachedUser, userId: cachedUser.user_id, isAuthenticated: true });

        // Then refresh profile from server in the background
        try {
          const res = await auth.me();
          const freshUser = res.data as User;
          await Keychain.setGenericPassword('user', JSON.stringify(freshUser), { service: SERVICE.user });
          set({ user: freshUser, userId: freshUser.user_id });
        } catch {
          // Network error — cached user is still valid, stay logged in
        }
      }
    } catch {
      // Corrupted storage — start fresh
    } finally {
      set({ isLoading: false });
    }
  },
}));
