import { defineConfig } from "tsup";

// Bundle unique de l'API : les paquets internes (@arena/*, livrés en TypeScript) sont intégrés,
// les dépendances npm restent externes et sont installées dans l'image.
export default defineConfig({
  entry: ["src/main.ts"],
  format: ["esm"],
  platform: "node",
  target: "node20",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  splitting: false,
  noExternal: [/^@arena\//],
  // Pilotes de base de données (dépendances de @arena/db) : chargés depuis node_modules.
  external: ["pg", "mongodb", "@electric-sql/pglite"],
});

