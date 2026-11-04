import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ConfigProvider, theme as antdTheme, App as AntApp } from "antd";
import viVN from "antd/locale/vi_VN";
import dayjs from "dayjs";
import "dayjs/locale/vi";

dayjs.locale("vi");

type Mode = "light" | "dark";
const KEY = "tm_admin_theme";

const ThemeCtx = createContext<{ mode: Mode; toggle: () => void }>({
  mode: "light",
  toggle: () => {},
});

const readInitial = (): Mode => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* ignore */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

export const PRIMARY = "#4F46E5";

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [mode, setMode] = useState<Mode>(readInitial);

  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* ignore */
    }
  }, [mode]);

  const value = useMemo(
    () => ({ mode, toggle: () => setMode((m) => (m === "light" ? "dark" : "light")) }),
    [mode],
  );

  const isDark = mode === "dark";

  return (
    <ThemeCtx.Provider value={value}>
      <ConfigProvider
        locale={viVN}
        theme={{
          algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          token: {
            colorPrimary: PRIMARY,
            borderRadius: 10,
            fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif",
            colorBgLayout: isDark ? "#0B0F19" : "#F4F6FB",
            colorBgContainer: isDark ? "#131A2A" : "#FFFFFF",
            colorBorderSecondary: isDark ? "#1F2937" : "#EEF0F5",
          },
          components: {
            Layout: {
              siderBg: isDark ? "#0F1524" : "#FFFFFF",
              headerBg: "transparent",
              headerPadding: "0 24px",
            },
            Menu: {
              itemBorderRadius: 10,
              itemHeight: 42,
              itemMarginInline: 10,
              itemBg: "transparent",
              itemSelectedBg: isDark ? "rgba(79,70,229,0.22)" : "#EEF2FF",
              itemSelectedColor: isDark ? "#C7D2FE" : PRIMARY,
            },
            Card: { headerFontSize: 15 },
            Table: {
              headerBg: isDark ? "#182033" : "#F8FAFC",
              headerColor: isDark ? "#CBD5E1" : "#475569",
              rowHoverBg: isDark ? "#1A2338" : "#F8FAFF",
            },
          },
        }}
      >
        <AntApp>{children}</AntApp>
      </ConfigProvider>
    </ThemeCtx.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useThemeMode = () => useContext(ThemeCtx);
