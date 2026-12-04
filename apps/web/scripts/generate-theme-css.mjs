// Génère src/app/theme-palettes.css à partir de la palette par défaut de Tailwind :
//  - thèmes clairs Verdo, Sky, Horizon et Sakura : nuances inversées (50 ↔ 950, 100 ↔ 900…)
//    et accents adaptés à chaque identité visuelle ;
//  - thèmes sombres Synthwave, Aurora, Abysse, Braise, Onyx et Matrix : fonds et accents recolorés ;
//  - palettes cosmétiques achetables dans la boutique (thème sombre uniquement).
// Usage : node scripts/generate-theme-css.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const themeCss = readFileSync(join(dirname(require.resolve("tailwindcss/package.json")), "theme.css"), "utf8");

const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const palette = {};
for (const [, family, shade, value] of themeCss.matchAll(/--color-([a-z]+)-(\d+):\s*([^;]+);/g)) {
  (palette[family] ??= {})[shade] = value.trim();
}

const scale = (hexes) => Object.fromEntries(SHADES.map((s, i) => [s, hexes[i]]));
const VERDO_GREEN = scale(["#ebf6f1", "#d2ecdf", "#a6d8c1", "#6fbf9c", "#2f9f74", "#00855f", "#006f4e", "#005c41", "#004a35", "#003b2a", "#00261b"]);
const VERDO_TEAL = scale(["#e9f7f7", "#cdeeee", "#9cdcdd", "#62c5c6", "#22aeb0", "#009b9d", "#008284", "#006a6c", "#005557", "#004547", "#002d2e"]);
const VERDO_RED = scale(["#fdecec", "#fbd3d4", "#f6a7a9", "#f17477", "#ee464b", "#ed1c24", "#c8141b", "#a31016", "#7f0d11", "#600a0d", "#3d0608"]);
const SKY_BLUE = scale(["#eff8fd", "#d9effa", "#b2def2", "#7dc5e9", "#40a4d5", "#1689c2", "#0070ad", "#005b8d", "#00466d", "#00344f", "#002335"]);
const SKY_CYAN = scale(["#edfbff", "#d3f4fc", "#a5e8f7", "#69d8f0", "#35c3e6", "#12abdb", "#0086b0", "#006b8e", "#00536f", "#003e53", "#002b39"]);
const HORIZON_GREEN = scale(["#eefaf4", "#d3f3e4", "#a5e6ca", "#6bd2ab", "#32b98a", "#00a174", "#00875b", "#006d49", "#00563a", "#00432d", "#002e1f"]);
const HORIZON_MINT = scale(["#f1faf3", "#dcf2e0", "#b9e5c4", "#8ad2a0", "#58bb7a", "#36a55f", "#238549", "#1a6a39", "#14532d", "#104024", "#0a2c19"]);

const mirror = (values) => Object.fromEntries(SHADES.map((s) => [s, values[1000 - s]]));
const declare = (family, values) => SHADES.map((s) => `  --color-${family}-${s}: ${values[s]};`).join("\n");

const LIGHT_THEMES = {
  verdo: { primary: VERDO_GREEN, secondary: VERDO_TEAL, ink: "#10241e", background: "#f2f6f4", surface: "#f8faf9", muted: "#e9f0ed", accent: "#006f4e", accent2: "#009b9d", lumi: "#34b38a" },
  sky: { primary: SKY_BLUE, secondary: SKY_CYAN, ink: "#122b40", background: "#f2f7fb", surface: "#f8fbfd", muted: "#e5f0f8", accent: "#0070ad", accent2: "#12abdb", lumi: "#40a4d5" },
  horizon: { primary: HORIZON_GREEN, secondary: HORIZON_MINT, ink: "#132e25", background: "#f2f8f4", surface: "#f8fcf9", muted: "#e5f1e9", accent: "#00875b", accent2: "#238549", lumi: "#32b98a" },
  sakura: { primary: palette.pink, secondary: palette.fuchsia, ink: "#3b1026", background: "#fdf2f6", surface: "#fff7fa", muted: "#fbe4ee", accent: "#db2777", accent2: "#c026d3", lumi: "#f472b6" },
};
const DARK_THEMES = {
  synthwave: { primary: "pink", secondary: "orange", tertiary: "cyan", ink: ["#0d0221", "#140630", "#1d0a44", "#2a1059"], text: "#fbe7ff", lumi: ["#f472b6", "#9d174d", "#be185d", "#fde68a", "#fb923c", "#22d3ee"] },
  aurora: { primary: "emerald", secondary: "violet", tertiary: "cyan", ink: ["#03121a", "#061b26", "#0a2632", "#10343f"], text: "#e3fbf3", lumi: ["#34d399", "#047857", "#059669", "#ede9fe", "#a7f3d0", "#a78bfa"] },
  abysse: { primary: "blue", secondary: "sky", tertiary: "teal", ink: ["#020617", "#06102a", "#0b1a3a", "#12254d"], text: "#e0ecff", lumi: ["#60a5fa", "#1d4ed8", "#2563eb", "#e0f2fe", "#7dd3fc", "#2dd4bf"] },
  braise: { primary: "orange", secondary: "red", tertiary: "amber", ink: ["#0f0705", "#1a0d08", "#25130c", "#331b11"], text: "#fff1e6", lumi: ["#fb923c", "#c2410c", "#ea580c", "#fff7ed", "#fdba74", "#f87171"] },
  onyx: { primary: "amber", secondary: "yellow", tertiary: "stone", ink: ["#050505", "#0d0d0c", "#161513", "#22201c"], text: "#f5efe1", lumi: ["#fbbf24", "#92400e", "#b45309", "#fef3c7", "#fde68a", "#facc15"] },
  matrix: { primary: "green", secondary: "lime", tertiary: "emerald", ink: ["#010a04", "#021208", "#041a0c", "#072513"], text: "#d9fbe5", lumi: ["#4ade80", "#166534", "#15803d", "#ecfccb", "#bbf7d0", "#a3e635"] },
};
const darkThemes = Object.entries(DARK_THEMES).map(([name, theme]) => {
  const families = { violet: palette[theme.primary], purple: palette[theme.primary], indigo: palette[theme.primary], fuchsia: palette[theme.secondary], pink: palette[theme.secondary], cyan: palette[theme.tertiary] };
  const colors = Object.entries(families).map(([family, values]) => declare(family, values)).join("\n");
  const [l1, l2, l3, belly1, belly2, glow] = theme.lumi;
  return `html[data-theme="${name}"] {
  --color-ink-950: ${theme.ink[0]};
  --color-ink-900: ${theme.ink[1]};
  --color-ink-800: ${theme.ink[2]};
  --color-ink-700: ${theme.ink[3]};
  --theme-text: ${theme.text};
  --lumi-1: ${l1};
  --lumi-2: ${l2};
  --lumi-3: ${l3};
  --lumi-belly-1: ${belly1};
  --lumi-belly-2: ${belly2};
  --lumi-glow: ${glow};
${colors}
}`;
}).join("\n\n");

const lightThemes = Object.entries(LIGHT_THEMES).map(([name, theme]) => {
  const families = { ...palette, violet: theme.primary, purple: theme.primary, indigo: theme.primary, fuchsia: theme.secondary, cyan: theme.secondary, rose: VERDO_RED, red: VERDO_RED };
  const colors = Object.entries(families).map(([family, values]) => declare(family, mirror(values))).join("\n");
  return `html[data-theme="${name}"] {
  color-scheme: light;
  --color-white: ${theme.ink};
  --color-ink-950: ${theme.background};
  --color-ink-900: ${theme.surface};
  --color-ink-800: #ffffff;
  --color-ink-700: ${theme.muted};
  --theme-ink: ${theme.ink};
  --theme-primary: ${theme.accent};
  --theme-secondary: ${theme.accent2};
  --lumi-1: ${theme.lumi};
  --lumi-2: ${theme.accent};
  --lumi-3: ${theme.primary[700]};
  --lumi-belly-1: ${theme.secondary[50]};
  --lumi-belly-2: ${theme.secondary[200]};
  --lumi-glow: ${theme.accent2};
${colors}
}`;
}).join("\n\n");

// Éléments toujours sombres (cartes à collectionner, bannières) : on y restaure la palette d'origine
// pour que « text-white », « text-amber-200 »… restent lisibles sur leurs fonds colorés en thème clair.
const lightSelector = Object.keys(LIGHT_THEMES).map((name) => `[data-theme="${name}"]`).join(", ");
const darkScope = `html:is(${lightSelector}) .dark-scope {
  color-scheme: dark;
  color: #fff;
  --color-white: #fff;
${Object.entries(palette).map(([family, values]) => declare(family, values)).join("\n")}
}`;

const COSMETIC = {
  ocean: { violet: "sky", fuchsia: "teal", cyan: "cyan" },
  forest: { violet: "green", fuchsia: "lime", cyan: "emerald" },
  sunset: { violet: "orange", fuchsia: "rose", cyan: "amber" },
  mono: { violet: "neutral", fuchsia: "zinc", cyan: "stone" },
  neon: { violet: "purple", fuchsia: "pink", cyan: "lime" },
  royal: { violet: "indigo", fuchsia: "amber", cyan: "yellow" },
  glacier: { violet: "sky", fuchsia: "indigo", cyan: "slate" },
  volcan: { violet: "red", fuchsia: "orange", cyan: "yellow" },
  "season-eclipse": { violet: "amber", fuchsia: "indigo", cyan: "yellow" },
};
const cosmetics = Object.entries(COSMETIC)
  .map(([name, mapping]) => {
    const body = Object.entries(mapping)
      .map(([target, source]) => declare(target, palette[source]))
      .join("\n");
    return `html[data-palette="${name}"][data-theme="academy"] {\n${body}\n}`;
  })
  .join("\n\n");

const css = `/* Fichier généré par scripts/generate-theme-css.mjs : ne pas modifier à la main. */

${lightThemes}

${darkThemes}

${darkScope}

${cosmetics}
`;

writeFileSync(new URL("../src/app/theme-palettes.css", import.meta.url), css);
console.log(`theme-palettes.css généré (${css.length} octets, ${Object.keys(LIGHT_THEMES).length} thèmes clairs, ${Object.keys(DARK_THEMES).length} thèmes sombres).`);
