import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const manifest = join(process.cwd(), "packages", "db", "package.json");
if (!existsSync(manifest)) throw new Error("Lancez cette commande depuis la racine du projet Academy.");
const require = createRequire(manifest);
const { PGlite } = require("@electric-sql/pglite");
const target = resolve(process.argv[2] || join(homedir(), ".academy", "pglite"));
if (existsSync(target)) throw new Error(`Le dossier ${target} existe deja. Sauvegardez-le ou choisissez un autre dossier ; aucune donnee n'a ete modifiee.`);
const sql = readFileSync(fileURLToPath(new URL("academy-donnees.sql", import.meta.url)), "utf8");
mkdirSync(dirname(target), { recursive: true });
mkdirSync(target);
const db = new PGlite(target);
try {
  await db.waitReady;
  await db.exec(sql);
  console.log(`Base restauree dans ${target}`);
} finally {
  await db.close();
}
