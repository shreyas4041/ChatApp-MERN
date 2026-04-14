import { createTheme } from "@mui/material/styles";
import { grey, common, teal } from "@mui/material/colors";

export const getAppTheme = (mode) => {
  const lightPalette = {
    primary: {
      main: "#6366F1",
      light: "#818CF8",
      dark: "#4F46E5",
      contrastText: common.white,
    },
    secondary: {
      main: "#14B8A6",
      light: teal[300],
      dark: teal[700],
      contrastText: common.white,
    },
    error: {
      main: "#EF4444",
    },
    warning: {
      main: "#F59E0B",
    },
    info: {
      main: "#3B82F6",
    },
    success: {
      main: "#10B981",
    },
    background: {
      default: "#F8FAFC",
      paper: "#FFFFFF",
      sidebar: "#FFFFFF",
      chat: "#F1F5F9",
      nav: "#1E293B",
    },
    text: {
      primary: "#1E293B",
      secondary: "#64748B",
      muted: "#94A3B8",
      disabled: grey[400],
      contrastText: common.white,
      navText: "#CBD5E1",
      navActive: "#818CF8",
    },
    divider: "#E2E8F0",
    border: "#CBD5E1",
    action: {
      hover: "rgba(99, 102, 241, 0.08)",
      selected: "rgba(99, 102, 241, 0.16)",
      sidebarSelected: "rgba(99, 102, 241, 0.12)",
      sidebarHover: "rgba(99, 102, 241, 0.06)",
      disabledBackground: "#F1F5F9",
      disabled: grey[400],
    },
    message: {
      own: "linear-gradient(135deg, #6366F1 0%, #4F46E5 100%)",
      other: "#F1F5F9",
      ownText: "#FFFFFF",
      otherText: "#1E293B",
    },
    chat: {
      inputBg: "#FFFFFF",
      inputBorder: "#E2E8F0",
      dateChipBg: "rgba(99, 102, 241, 0.08)",
      dateChipText: "#6366F1",
      skeletonBg: "rgba(99, 102, 241, 0.08)",
      emptyBg: "#F8FAFC",
      emptyText: "#94A3B8",
    },
    glass: {
      light: "rgba(255, 255, 255, 0.7)",
      medium: "rgba(255, 255, 255, 0.5)",
      dark: "rgba(255, 255, 255, 0.1)",
    },
  };

  const darkPalette = {
    primary: {
      main: "#818CF8",
      light: "#A5B4FC",
      dark: "#6366F1",
      contrastText: common.white,
    },
    secondary: {
      main: "#2DD4BF",
      light: teal[300],
      dark: teal[600],
      contrastText: common.white,
    },
    error: {
      main: "#F87171",
    },
    warning: {
      main: "#FBBF24",
    },
    info: {
      main: "#60A5FA",
    },
    success: {
      main: "#34D399",
    },
    background: {
      default: "#0F172A",
      paper: "#1E293B",
      sidebar: "#1E293B",
      chat: "#0F172A",
      nav: "#0F172A",
    },
    text: {
      primary: "#F8FAFC",
      secondary: "#94A3B8",
      muted: "#64748B",
      disabled: "#475569",
      contrastText: common.white,
      navText: "#94A3B8",
      navActive: "#818CF8",
    },
    divider: "#334155",
    border: "#475569",
    action: {
      hover: "rgba(129, 140, 248, 0.12)",
      selected: "rgba(129, 140, 248, 0.2)",
      sidebarSelected: "rgba(129, 140, 248, 0.2)",
      sidebarHover: "rgba(129, 140, 248, 0.1)",
      disabledBackground: "#334155",
      disabled: "#64748B",
    },
    message: {
      own: "linear-gradient(135deg, #818CF8 0%, #6366F1 100%)",
      other: "#334155",
      ownText: "#FFFFFF",
      otherText: "#E2E8F0",
    },
    chat: {
      inputBg: "#1E293B",
      inputBorder: "#334155",
      dateChipBg: "rgba(129, 140, 248, 0.15)",
      dateChipText: "#818CF8",
      skeletonBg: "rgba(129, 140, 248, 0.1)",
      emptyBg: "#0F172A",
      emptyText: "#64748B",
    },
    glass: {
      light: "rgba(30, 41, 59, 0.7)",
      medium: "rgba(30, 41, 59, 0.5)",
      dark: "rgba(30, 41, 59, 0.1)",
    },
  };

  const palette = mode === "light" ? lightPalette : darkPalette;

  return createTheme({
    palette: {
      mode: mode,
      ...palette,
    },
    typography: {
      fontFamily: '"Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      h1: { fontWeight: 700, fontSize: "2.5rem" },
      h2: { fontWeight: 700, fontSize: "2rem" },
      h3: { fontWeight: 600, fontSize: "1.75rem" },
      h4: { fontWeight: 600, fontSize: "1.5rem" },
      h5: { fontWeight: 600, fontSize: "1.25rem" },
      h6: { fontWeight: 600, fontSize: "1rem" },
      subtitle1: { fontWeight: 500, fontSize: "0.9375rem" },
      body1: { fontSize: "0.875rem" },
      body2: { fontSize: "0.75rem" },
      caption: { fontSize: "0.65rem" },
    },
    shape: {
      borderRadius: 12,
    },
    components: {
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: palette.primary.main,
            color: palette.primary.contrastText,
            boxShadow: "none",
          },
        },
      },
      MuiToolbar: {
        styleOverrides: {
          root: {},
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: "none",
            borderRadius: 10,
            padding: "10px 20px",
            fontWeight: 600,
            fontSize: "0.875rem",
            boxShadow: "none",
            "&:hover": {
              boxShadow: "0 4px 12px rgba(99, 102, 241, 0.25)",
            },
            "&.MuiButton-containedPrimary": {
              backgroundColor: palette.primary.main,
              color: palette.primary.contrastText,
              "&:hover": {
                backgroundColor: palette.primary.dark,
              },
              "&.Mui-disabled": {
                backgroundColor: palette.action.disabledBackground,
                color: palette.text.disabled,
              },
            },
            "&.MuiButton-outlinedPrimary": {
              borderColor: palette.primary.main,
              color: palette.primary.main,
              borderWidth: 2,
              "&:hover": {
                borderColor: palette.primary.dark,
                color: palette.primary.dark,
                backgroundColor: palette.action.hover,
              },
              "&.Mui-disabled": {
                borderColor: palette.action.disabled,
                color: palette.text.disabled,
              },
            },
            "&.MuiButton-textPrimary": {
              color: palette.primary.main,
              "&:hover": {
                backgroundColor: palette.action.hover,
              },
            },
            "&.MuiButton-colorInherit": {
              color: "inherit",
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            color: palette.text.secondary,
            borderRadius: 10,
            transition: "all 0.2s ease",
            "&:hover": {
              backgroundColor: palette.action.hover,
              color: palette.primary.main,
            },
            "&.MuiIconButton-colorInherit": {
              color: "inherit",
            },
            "&.Mui-disabled": {
              color: palette.action.disabled,
            },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
        },
      },
      MuiTextField: {
        styleOverrides: {
          root: {},
          "& .MuiOutlinedInput-root": {
            borderRadius: 10,
            padding: "4px 12px",
            backgroundColor: palette.chat.inputBg,
            "& fieldset": {
              border: `1px solid ${palette.chat.inputBorder}`,
            },
            "&:hover fieldset": {
              borderColor: palette.primary.main,
            },
            "&.Mui-focused fieldset": {
              border: `2px solid ${palette.primary.main}`,
            },
            "&.Mui-disabled": {
              backgroundColor: palette.action.disabledBackground,
              color: palette.text.disabled,
              "& fieldset": {
                borderColor: palette.action.disabledBackground,
              },
            },
          },
          "& .MuiInputBase-input": {
            fontSize: "0.875rem",
            color: palette.text.primary,
            "&::placeholder": {
              color: palette.text.secondary,
              opacity: 1,
            },
            "&.Mui-disabled": {
              color: palette.text.disabled,
            },
          },
          "& .MuiInputLabel-outlined": {
            color: palette.text.secondary,
          },
          "& .MuiFormHelperText-outlined": {
            color: palette.text.secondary,
          },
        },
      },
      MuiListItem: {
        styleOverrides: {
          root: {
            padding: "12px 16px",
            alignItems: "center",
            borderRadius: 10,
            margin: "2px 8px",
            transition: "all 0.2s ease",
            "&:hover": {
              backgroundColor: palette.action.sidebarHover,
            },
          },
        },
      },
      MuiBadge: {
        styleOverrides: {
          badge: {
            fontSize: "0.7rem",
            minWidth: "18px",
            height: "18px",
            padding: "0 5px",
            fontWeight: 600,
          },
        },
      },
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: palette.background.default,
            overflow: "hidden",
          },
          "@keyframes ripple": {
            "0%": { transform: "scale(.8)", opacity: 1 },
            "100%": { transform: "scale(2.4)", opacity: 0 },
          },
          ".ql-editor-content": {
            "& p": { margin: "0 !important" },
            "& h1, h2, h3, h4, h5, h6": { margin: "0.5em 0 !important" },
            "& strong": { fontWeight: "bold !important" },
            "& em": { fontStyle: "italic !important" },
            "& u": { textDecoration: "underline !important" },
            "& ol, & ul": {
              paddingLeft: "1.5em !important",
              margin: "0.5em 0 !important",
            },
            "& pre": {
              whiteSpace: "pre-wrap !important",
              wordWrap: "break-word !important",
              backgroundColor: mode === "light" ? "#1E293B" : "#0F172A",
              color: mode === "light" ? "#E2E8F0" : "#F8FAFC",
              padding: "0.75em",
              borderRadius: "8px",
              fontFamily: "monospace",
              fontSize: "0.85em",
              overflowX: "auto",
            },
            "& a": {
              color: palette.primary.light,
              textDecoration: "underline",
            },
            "& blockquote": {
              borderLeft: `4px solid ${palette.primary.main}`,
              paddingLeft: "1em",
              color: palette.text.secondary,
              fontStyle: "italic",
              margin: "0.5em 0",
            },
            "& .ql-align-center": { textAlign: "center" },
            "& .ql-align-right": { textAlign: "right" },
            "& .ql-align-justify": { textAlign: "justify" },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            bgcolor: palette.background.paper,
            borderRadius: 16,
            boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
            transition: "all 0.3s ease-in-out",
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: {
            padding: "20px 24px",
            borderBottom: `1px solid ${palette.divider}`,
            fontWeight: 600,
          },
        },
      },
      MuiDialogContent: {
        styleOverrides: {
          root: {
            padding: "24px",
            "&.MuiDialogContent-dividers": {
              borderTop: `1px solid ${palette.divider}`,
              borderBottom: `1px solid ${palette.divider}`,
              padding: "16px 24px",
            },
          },
        },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: {
            padding: "16px 24px",
            borderTop: `1px solid ${palette.divider}`,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            fontWeight: 500,
          },
        },
      },
      MuiAvatar: {
        styleOverrides: {
          root: {
            border: "2px solid transparent",
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: mode === "light" ? "#1E293B" : "#334155",
            borderRadius: 8,
            padding: "6px 12px",
            fontSize: "0.75rem",
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            borderRadius: 12,
            boxShadow: "0 10px 40px rgba(0, 0, 0, 0.12)",
            border: `1px solid ${palette.divider}`,
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            margin: "2px 6px",
            padding: "8px 12px",
            "&:hover": {
              backgroundColor: palette.action.hover,
            },
          },
        },
      },
    },
  });
};