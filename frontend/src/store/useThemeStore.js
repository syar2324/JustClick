import { create } from 'zustand';

const THEME_KEY = 'agentOs_theme';

function applyTheme(theme) {
  const html = document.documentElement;
  html.classList.remove('light', 'dark');
  html.classList.add(theme);
}

export const useThemeStore = create((set) => ({
  theme: localStorage.getItem(THEME_KEY) || 'dark',

  toggleTheme() {
    set((state) => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
      return { theme: next };
    });
  },

  setTheme(theme) {
    localStorage.setItem(THEME_KEY, theme);
    applyTheme(theme);
    set({ theme });
  },
}));
