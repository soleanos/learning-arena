"use client";

import { transform } from "sucrase";
import type { TestResult } from "@arena/domain/schemas";

export interface RunLog {
  level: "log" | "info" | "warn" | "error";
  text: string;
}

export interface RunOutcome {
  logs: RunLog[];
  tests: TestResult[];
  error: string | null;
  durationMs: number;
}

/* Code exécuté dans le Web Worker : mini système de modules CommonJS + mini framework de test façon Jest. */
const WORKER_SOURCE = String.raw`
const fmt = (v) => {
  if (typeof v === "string") return v;
  if (v instanceof Error) return v.name + ": " + v.message;
  if (typeof v === "function") return "[Function " + (v.name || "anonyme") + "]";
  if (v === undefined) return "undefined";
  try { return JSON.stringify(v, null, 2); } catch { return String(v); }
};
const deepEqual = (a, b) => {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (a instanceof Map && b instanceof Map) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && deepEqual(v, b.get(k)));
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((v) => b.has(v));
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
};
self.onmessage = async (event) => {
  const { modules, entry, tests } = event.data;
  const logs = [];
  const push = (level) => (...args) => logs.push({ level, text: args.map(fmt).join(" ") });
  const consoleProxy = { log: push("log"), info: push("info"), warn: push("warn"), error: push("error"), debug: push("log"), table: push("log") };
  const cache = {};
  const dirOf = (key) => (key.includes("/") ? key.slice(0, key.lastIndexOf("/")) : "");
  const normalize = (p) => {
    const out = [];
    for (const seg of p.split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") out.pop(); else out.push(seg);
    }
    return out.join("/");
  };
  const EXTS = [".js", ".ts", ".mjs", ".cjs", ".tsx", ".jsx", ".json"];
  const resolve = (name, dir) => {
    const raw = String(name);
    const n = normalize(raw.startsWith(".") && dir ? dir + "/" + raw : raw);
    const candidates = [n, ...EXTS.map((e) => n + e), ...EXTS.map((e) => n + "/index" + e)];
    return candidates.find((c) => Object.prototype.hasOwnProperty.call(modules, c));
  };
  const requireFrom = (dir) => (name) => {
    const key = resolve(name, dir);
    if (!key) throw new Error("Module introuvable : " + name);
    if (cache[key]) return cache[key].exports;
    const module = { exports: {} };
    cache[key] = module;
    if (key.endsWith(".json")) {
      module.exports = JSON.parse(modules[key]);
    } else {
      new Function("module", "exports", "require", "console", modules[key])(module, module.exports, requireFrom(dirOf(key)), consoleProxy);
    }
    return module.exports;
  };
  const requireFn = requireFrom("");
  const registered = [];
  const test = (name, fn) => registered.push({ name: String(name), fn });
  const describe = (_name, fn) => fn();
  const expect = (actual) => {
    const build = (negate) => {
      const check = (pass, message) => {
        if (negate ? pass : !pass) throw new Error((negate ? "[not] " : "") + message);
      };
      return {
        toBe: (e) => check(Object.is(actual, e), "Attendu " + fmt(e) + ", reçu " + fmt(actual)),
        toEqual: (e) => check(deepEqual(actual, e), "Attendu " + fmt(e) + ", reçu " + fmt(actual)),
        toStrictEqual: (e) => check(deepEqual(actual, e), "Attendu " + fmt(e) + ", reçu " + fmt(actual)),
        toBeTruthy: () => check(!!actual, "Attendu une valeur vraie, reçu " + fmt(actual)),
        toBeFalsy: () => check(!actual, "Attendu une valeur fausse, reçu " + fmt(actual)),
        toBeNull: () => check(actual === null, "Attendu null, reçu " + fmt(actual)),
        toBeUndefined: () => check(actual === undefined, "Attendu undefined, reçu " + fmt(actual)),
        toBeDefined: () => check(actual !== undefined, "Attendu une valeur définie"),
        toBeNaN: () => check(Number.isNaN(actual), "Attendu NaN, reçu " + fmt(actual)),
        toContain: (e) => check(actual != null && typeof actual.includes === "function" && actual.includes(e), fmt(actual) + " devrait contenir " + fmt(e)),
        toHaveLength: (n) => check(actual != null && actual.length === n, "Longueur attendue " + n + ", reçue " + (actual == null ? "aucune" : actual.length)),
        toHaveProperty: (k) => check(actual != null && k in Object(actual), "Propriété " + fmt(k) + " absente"),
        toMatch: (re) => check(typeof actual === "string" && (re instanceof RegExp ? re.test(actual) : actual.includes(re)), fmt(actual) + " ne correspond pas à " + String(re)),
        toBeCloseTo: (e, digits = 2) => check(Math.abs(actual - e) < Math.pow(10, -digits) / 2, "Attendu ≈ " + e + ", reçu " + fmt(actual)),
        toBeGreaterThan: (e) => check(actual > e, fmt(actual) + " devrait être > " + e),
        toBeGreaterThanOrEqual: (e) => check(actual >= e, fmt(actual) + " devrait être ≥ " + e),
        toBeLessThan: (e) => check(actual < e, fmt(actual) + " devrait être < " + e),
        toBeLessThanOrEqual: (e) => check(actual <= e, fmt(actual) + " devrait être ≤ " + e),
        toBeInstanceOf: (c) => check(actual instanceof c, "Mauvais type d'instance"),
        toThrow: (expected) => {
          let threw = false, err;
          try { actual(); } catch (e) { threw = true; err = e; }
          const msgOk = expected === undefined || (err && (expected instanceof RegExp ? expected.test(err.message) : typeof expected === "string" ? String(err.message).includes(expected) : err instanceof expected));
          check(threw && msgOk, threw ? "L'erreur levée ne correspond pas : " + fmt(err) : "La fonction aurait dû lever une erreur");
        },
      };
    };
    const matchers = build(false);
    matchers.not = build(true);
    return matchers;
  };
  const results = [];
  try {
    if (tests) {
      new Function("require", "test", "it", "describe", "expect", "console", tests)(requireFn, test, test, describe, expect, consoleProxy);
      for (const t of registered) {
        try {
          await t.fn();
          results.push({ name: t.name, passed: true, error: null });
        } catch (e) {
          results.push({ name: t.name, passed: false, error: e && e.message ? e.message : String(e) });
        }
      }
    } else {
      requireFn(entry);
    }
    self.postMessage({ logs, tests: results, error: null });
  } catch (e) {
    self.postMessage({ logs, tests: results, error: e && e.message ? (e.name || "Error") + ": " + e.message : String(e) });
  }
};
`;

const SCRIPT_RE = /\.(jsx?|tsx?|mjs|cjs)$/;

function compile(name: string, code: string): string {
  if (!SCRIPT_RE.test(name)) return code;
  const isTs = /\.tsx?$/.test(name);
  return transform(code, { transforms: isTs ? ["typescript", "imports"] : ["imports"], filePath: name }).code;
}

export function runInBrowser(files: { name: string; content: string }[], tests: string | null, timeoutMs = 4000): Promise<RunOutcome> {
  const started = performance.now();
  const modules: Record<string, string> = {};
  try {
    for (const f of files) modules[f.name] = compile(f.name, f.content);
  } catch (error) {
    return Promise.resolve({ logs: [], tests: [], error: `Erreur de syntaxe : ${(error as Error).message}`, durationMs: 0 });
  }
  let compiledTests: string | null = null;
  if (tests) {
    try {
      compiledTests = compile("tests.spec.ts", tests);
    } catch (error) {
      return Promise.resolve({ logs: [], tests: [], error: `Erreur dans les tests : ${(error as Error).message}`, durationMs: 0 });
    }
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
    const worker = new Worker(url);
    const finish = (outcome: Omit<RunOutcome, "durationMs">) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({ ...outcome, durationMs: Math.round(performance.now() - started) });
    };
    const timer = setTimeout(
      () => finish({ logs: [], tests: [], error: `Temps d'exécution dépassé (${timeoutMs / 1000} s) : une boucle infinie se cache peut-être dans ton code 🔁` }),
      timeoutMs,
    );
    worker.onmessage = (e: MessageEvent<Omit<RunOutcome, "durationMs">>) => finish(e.data);
    worker.onerror = (e) => finish({ logs: [], tests: [], error: e.message || "Erreur d'exécution" });
    worker.postMessage({ modules, entry: files[0]?.name ?? "", tests: compiledTests });
  });
}

export function isRunnableInBrowser(language: string): boolean {
  return language === "javascript" || language === "typescript";
}
