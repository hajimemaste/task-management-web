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

export const PRIMARY = "#6C3BEA";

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
            colorInfo: PRIMARY,
            colorSuccess: "#16A34A",
            colorWarning: "#F59E0B",
            colorError: "#EF4444",
            borderRadius: 10,
            borderRadiusLG: 20,
            borderRadiusSM: 8,
            controlHeight: 38,
            fontSize: 14,
            fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif",
            colorText: isDark ? "#EFEDF5" : "#1B1633",
            colorTextSecondary: isDark ? "#A19BB3" : "#7B7592",
            colorBgLayout: isDark ? "#0F0D17" : "#F3F1FB",
            colorBgContainer: isDark ? "#18151F" : "#FFFFFF",
            colorBgElevated: isDark ? "#1F1B29" : "#FFFFFF",
            colorBorder: isDark ? "#2D2839" : "#E4DEF4",
            colorBorderSecondary: isDark ? "#25212F" : "#F0ECFA",
            boxShadowSecondary: "0 12px 40px rgba(76, 29, 149, 0.14)",
          },
          components: {
            Layout: { headerBg: "transparent", headerPadding: "0 24px", bodyBg: isDark ? "#0F0D17" : "#F3F1FB" },
            Menu: {
              itemBorderRadius: 12,
              itemHeight: 44,
              itemMarginInline: 12,
              itemBg: "transparent",
              itemSelectedBg: isDark ? "rgba(139,108,246,0.18)" : "#F1ECFE",
              itemSelectedColor: isDark ? "#C4B5FD" : PRIMARY,
            },
            Card: { headerFontSize: 16, headerHeight: 60, paddingLG: 22, headerBg: "transparent" },
            Table: {
              headerBg: "transparent",
              headerColor: isDark ? "#A19BB3" : "#6B6584",
              headerSplitColor: "transparent",
              headerBorderRadius: 0,
              rowHoverBg: isDark ? "#201C2A" : "#F9F7FE",
              borderColor: isDark ? "#25212F" : "#F2EFFA",
              cellPaddingBlock: 14,
              cellPaddingBlockMD: 12,
              cellPaddingInline: 12,
              cellPaddingInlineMD: 10,
            },
            Button: { fontWeight: 500, primaryShadow: "none", defaultShadow: "none", dangerShadow: "none" },
            Segmented: {
              trackBg: isDark ? "#221E2C" : "#F1EDFB",
              itemSelectedBg: isDark ? "#2E2940" : "#FFFFFF",
              borderRadius: 10,
            },
            Tag: { defaultBg: isDark ? "#25212F" : "#F4F1FC" },
            Modal: { borderRadiusLG: 22 },
            Drawer: { paddingLG: 24 },
            Alert: { borderRadiusLG: 14 },
            Tabs: { itemSelectedColor: PRIMARY, inkBarColor: PRIMARY },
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
