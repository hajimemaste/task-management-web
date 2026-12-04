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

export const PRIMARY = "#1F5EFF";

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
            colorText: isDark ? "#EDEEF0" : "#16181D",
            colorTextSecondary: isDark ? "#9BA1AB" : "#7A7F88",
            colorBgLayout: isDark ? "#0E1015" : "#EEEFF2",
            colorBgContainer: isDark ? "#171A21" : "#FFFFFF",
            colorBgElevated: isDark ? "#1D2129" : "#FFFFFF",
            colorBorder: isDark ? "#2A2F39" : "#E3E5E9",
            colorBorderSecondary: isDark ? "#232730" : "#EEF0F2",
            boxShadowSecondary: "0 12px 40px rgba(16, 24, 40, 0.12)",
          },
          components: {
            Layout: { headerBg: "transparent", headerPadding: "0 24px", bodyBg: isDark ? "#0E1015" : "#EEEFF2" },
            Menu: {
              itemBorderRadius: 12,
              itemHeight: 44,
              itemMarginInline: 12,
              itemBg: "transparent",
              itemSelectedBg: isDark ? "rgba(31,94,255,0.18)" : "#EEF3FF",
              itemSelectedColor: isDark ? "#A9C1FF" : PRIMARY,
            },
            Card: { headerFontSize: 16, headerHeight: 60, paddingLG: 22, headerBg: "transparent" },
            Table: {
              headerBg: "transparent",
              headerColor: isDark ? "#9BA1AB" : "#7A7F88",
              headerSplitColor: "transparent",
              headerBorderRadius: 0,
              rowHoverBg: isDark ? "#1E222B" : "#F6F7F9",
              borderColor: isDark ? "#232730" : "#F0F1F3",
              cellPaddingBlock: 14,
              cellPaddingBlockMD: 12,
              cellPaddingInline: 12,
              cellPaddingInlineMD: 10,
            },
            Button: { fontWeight: 500, primaryShadow: "none", defaultShadow: "none", dangerShadow: "none" },
            Segmented: {
              trackBg: isDark ? "#20242C" : "#F1F2F4",
              itemSelectedBg: isDark ? "#2B303A" : "#FFFFFF",
              borderRadius: 10,
            },
            Tag: { defaultBg: isDark ? "#232730" : "#F3F4F6" },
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
