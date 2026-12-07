import { resolve } from "node:path";
import { tsImport } from "tsx/esm/api";
import type { Plugin } from "vite";
import type { BuildCatalogOptions, BuildCatalogResult } from "../src/lib/catalog-builder";

async function loadBuilder(): Promise<(options: BuildCatalogOptions) => BuildCatalogResult> {
  const mod = (await tsImport("../src/lib/catalog-builder.ts", import.meta.url)) as {
    buildPocketCatalog: (options: BuildCatalogOptions) => BuildCatalogResult;
  };
  return mod.buildPocketCatalog;
}

export function catalogPlugin({ repoRoot, pocketDir }: { repoRoot: string; pocketDir: string }): Plugin {
  const outDir = resolve(pocketDir, "public", "data");
  const parcoursDir = resolve(repoRoot, "parcours");

  const runBuild = async () => {
    const buildPocketCatalog = await loadBuilder();
    const result = buildPocketCatalog({ repoRoot, outDir });
    const count = result.courses.length;
    const totalReady = result.courses.reduce((s, c) => s + c.readySteps, 0);
    console.log(`[arena-pocket] Catalogue (${result.catalog.source}) : ${count} parcours, ${totalReady} étapes prêtes`);
    if (result.skipped.length > 0) {
      for (const s of result.skipped) {
        console.warn(`[arena-pocket] Ignoré (${s.file}) : ${s.reason}`);
      }
    }
  };

  return {
    name: "arena-pocket-catalog",
    async buildStart() {
      await runBuild();
    },
    configureServer(server) {
      server.watcher.add(parcoursDir);
      const onChange = (changedPath: string) => {
        if (!changedPath.startsWith(parcoursDir) || !changedPath.toLowerCase().endsWith(".json")) return;
        void runBuild().then(() => server.ws.send({ type: "full-reload" }));
      };
      server.watcher.on("add", onChange);
      server.watcher.on("change", onChange);
      server.watcher.on("unlink", onChange);
    },
  };
}
