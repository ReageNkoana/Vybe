import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    mode: "dark",
    primary: { main: "#a855f7" },
    secondary: { main: "#f43f8c" },
    background: { default: "#09090f", paper: "#151521" },
    text: { primary: "#f8fafc", secondary: "#9ca3af" },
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
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 12, paddingInline: 18, minHeight: 42 },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { border: "1px solid rgba(255,255,255,.09)", borderRadius: 20 },
      },
    },
  },
});
