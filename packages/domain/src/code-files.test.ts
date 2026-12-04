import { describe, expect, it } from "vitest";
import { CodeRequestSchema, isSafeFilePath } from "./schemas";

describe("chemins de fichiers de code", () => {
  it("accepte les sous-dossiers et refuse les chemins dangereux", () => {
    expect(isSafeFilePath("src/utils/math.js")).toBe(true);
    for (const bad of ["../secret.js", "a/../b.js", "/etc/passwd", "a//b.js", "dir/", "./a.js", "a b.js"]) {
      expect(isSafeFilePath(bad)).toBe(false);
    }
  });

  it("autorise plus de 5 fichiers dans une soumission mais pas un chemin invalide", () => {
    const stepId = "6f1b1f0e-6a5c-4c52-9a5e-0d7a3f1f2b10";
    const files = Array.from({ length: 8 }, (_, i) => ({ name: `src/f${i}.js`, content: "" }));
    expect(CodeRequestSchema.safeParse({ stepId, files }).success).toBe(true);
    expect(CodeRequestSchema.safeParse({ stepId, files: [{ name: "../x.js", content: "" }] }).success).toBe(false);
  });
});
