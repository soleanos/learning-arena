# 10 — Développement et tests

## Prérequis

Node.js 22/24 LTS, npm. Monorepo **npm workspaces** : `packages/*` et `apps/*`.

```
arena/
├─ apps/
│  ├─ api/          API Fastify (tsup)
│  └─ web/          Front Next.js
├─ packages/
│  ├─ db/           Contrat Store + PostgreSQL / PGlite / MongoDB / mémoire
│  └─ domain/       Schémas Zod, gamification, catalogues
├─ scripts/         start-local.mjs, smoke-api.mjs
├─ litellm/         Configuration d'exemple LiteLLM
├─ data/            Jeu de données léger (versionné)
├─ doc/             Cette documentation
└─ .github/         Workflow CI, agents, skills, pont VS Code Copilot
```

## Commandes

```bash
npm ci                 # installation reproductible
npm run typecheck      # TypeScript strict (domain, db, api, web)
npm test               # tests unitaires + stores mémoire, PGlite, MongoDB
npm run build          # API (tsup) puis front (Next.js)
npm run start:local    # build optimisé + API + front
npm run dev:local      # rechargement à chaud
npm run dev:api        # API seule
npm run dev:web        # front seul
```

Sous Windows avec politique d'exécution restrictive : `npm.cmd`, `npx.cmd`. Pour cibler un test : `npx vitest run src/admin-tools.test.ts` depuis `apps/api`.

## Conventions

- **TypeScript strict**, schémas Zod comme source de vérité (types inférés).
- Le contenu partagé front/API vit dans `packages/domain` (aucune dépendance serveur/navigateur).
- Un nouveau stockage ou une nouvelle opération passe par le contrat `Store` puis **toutes** les implémentations.
- Les routes de l'API v1 se déclarent avec `route({ method, path, summary, tags, auth, body, handler })` dans [v1.ts](../apps/api/src/api/v1.ts) : la spécification OpenAPI en découle.
- `auth: "admin"` impose clé API ou administrateur ; `"public"` ouvre la route.
- Les textes utilisateur transmis à l'IA passent par `guardUserText`.
- Commentaires uniquement quand le code mérite une précision.
- Front : thèmes et habitudes existants conservés (voir [PRODUCT.md](../PRODUCT.md)) ; vérifier les conventions de la version de Next.js installée dans `node_modules/next/dist/docs/`.

## Ajouter une fonctionnalité

1. Modéliser dans `packages/domain` (schéma Zod, types).
2. Étendre le `Store` si besoin (memory, postgres, mongo) et la migration SQL.
3. Implémenter le service dans `apps/api/src/<domaine>/`.
4. Exposer la route (v1 ou `routes/`), déclarer `auth`, corps et réponse.
5. Construire l'UI dans `apps/web/src/components/…` et la page.
6. Tester (Vitest), puis `npm run typecheck`.

## Tests

| Type | Où | Détail |
|---|---|---|
| Unitaires | `*.test.ts(x)` à côté du code | Domaine, services, composants |
| Stores | `packages/db`, `apps/api` | Mémoire, PGlite, MongoDB replica set et autonome (serveurs jetables ; vérifier qu'ils ne sont pas ignorés) |
| Smoke API | `npm run test:smoke -- <url>` | Parcours bout en bout |

### Smoke test

À lancer **uniquement sur une instance de test et une base jetable** (il crée des joueurs, crédite des gemmes, modifie saisons et date simulée) avec `LLM_MODE=mock`, `AUTH_MODE=browser`, `DEMO_ADMIN=false`, `ADMIN_TIME_TRAVEL=true` et `ADMIN_API_KEY` (≥ 24 caractères) :

```powershell
$env:ADMIN_API_KEY='cle-reservee-au-smoke-test-local-2026'
npm run test:smoke -- http://127.0.0.1:3000
```

Pour tester le bannissement : instance `AUTH_MODE=sso` avec `AUTH_TRUSTED_HEADER=x-user` et `SMOKE_TRUSTED_HEADER=x-user` ; pour le relais signé, `SMOKE_PROXY_SIGNATURE` identique à `AUTH_PROXY_SIGNATURE`. Ajouter `/arena` à l'URL si le front est construit avec ce préfixe. **Jamais en production.**

## CI

GitHub Actions ([.github/workflows/ci.yml](../.github/workflows/ci.yml)) : installation, typecheck, tests (dont MongoDB autonome sur service jetable) et build de production. Voir [05](05-installation-deploiement.md#pipeline-cicd).

## Outillage annexe

- `.github/skills/` : guides de design UI (`impeccable`).
- Pont VS Code : [.github/tools/vscode-copilot-bridge](../.github/tools/vscode-copilot-bridge/README.md).
