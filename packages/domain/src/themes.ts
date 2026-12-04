export const THEMES = [
  { id: "academy", label: "Dark", tone: "dark" },
  { id: "synthwave", label: "Synthwave", tone: "dark" },
  { id: "aurora", label: "Aurora", tone: "dark" },
  { id: "abysse", label: "Abysse", tone: "dark" },
  { id: "braise", label: "Braise", tone: "dark" },
  { id: "onyx", label: "Onyx", tone: "dark" },
  { id: "matrix", label: "Matrix", tone: "dark" },
  { id: "verdo", label: "Verdo", tone: "light" },
  { id: "sky", label: "Sky", tone: "light" },
  { id: "horizon", label: "Horizon", tone: "light" },
  { id: "sakura", label: "Sakura", tone: "light" },
] as const;

export type ThemeName = (typeof THEMES)[number]["id"];

export function parseTheme(value: string | undefined): ThemeName | undefined {
  if (value === "ca") return "verdo";
  return THEMES.find((theme) => theme.id === value)?.id;
}
