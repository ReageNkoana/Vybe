import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createTheme, ThemeProvider as MuiThemeProvider } from "@mui/material/styles";

export type ThemePreference = "dark" | "light" | "system";

type ThemeContextValue = {
  preference: ThemePreference;
  resolvedTheme: "dark" | "light";
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = "vybe-ui-settings";

function readPreference(): ThemePreference {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return saved.theme === "light" || saved.theme === "system" ? saved.theme : "dark";
  } catch {
    return "dark";
  }
}

export function VybeThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(readPreference);
  const [systemIsDark, setSystemIsDark] = useState(
    () => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true,
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = (event: MediaQueryListEvent) => setSystemIsDark(event.matches);
    setSystemIsDark(media.matches);
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  const resolvedTheme = preference === "system" ? (systemIsDark ? "dark" : "light") : preference;

  useEffect(() => {
    document.documentElement.dataset.vybeTheme = resolvedTheme;
    document.documentElement.style.colorScheme = resolvedTheme;
    document.body.dataset.vybeTheme = resolvedTheme;
  }, [resolvedTheme]);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    try {
      const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...existing, theme: next }));
    } catch {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme: next }));
    }
  };

  const theme = useMemo(() => createTheme({
    palette: {
      mode: resolvedTheme,
      primary: { main: "#a855f7" },
      secondary: { main: "#f43f8c" },
      background: resolvedTheme === "dark"
        ? { default: "#09090f", paper: "#151521" }
        : { default: "#f7f5fa", paper: "#ffffff" },
      text: resolvedTheme === "dark"
        ? { primary: "#f8fafc", secondary: "#9ca3af" }
        : { primary: "#211a2b", secondary: "#716879" },
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: '"DM Sans", sans-serif',
      h1: { fontFamily: '"Space Grotesk", sans-serif', fontWeight: 700 },
      h2: { fontFamily: '"Space Grotesk", sans-serif', fontWeight: 700 },
      h3: { fontFamily: '"Space Grotesk", sans-serif', fontWeight: 600 },
      button: { textTransform: "none", fontWeight: 700 },
    },
    components: {
      MuiButton: { styleOverrides: { root: { borderRadius: 12, paddingInline: 18, minHeight: 42 } } },
      MuiDialog: {
        styleOverrides: {
          paper: {
            border: resolvedTheme === "dark" ? "1px solid rgba(255,255,255,.09)" : "1px solid rgba(37,25,48,.12)",
            borderRadius: 20,
          },
        },
      },
    },
  }), [resolvedTheme]);

  return (
    <ThemeContext.Provider value={{ preference, resolvedTheme, setPreference }}>
      <MuiThemeProvider theme={theme}>{children}</MuiThemeProvider>
    </ThemeContext.Provider>
  );
}

export function useVybeTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useVybeTheme must be used inside VybeThemeProvider");
  return context;
}
