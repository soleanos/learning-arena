# 05 — Installation et déploiement

## Prérequis

- **Node.js 22 LTS ou 24 LTS** (minimum 20.19) et npm.
- Pour Docker : Docker Engine/Desktop et **Compose v2.20+**.
- Aucun Docker, PostgreSQL, compte IA ni clé API n'est nécessaire pour une **première utilisation locale**.

## Démarrage local (le plus simple)

Windows :

```powershell
.\run-local.ps1
```

Windows, macOS, Linux :

```bash
npm run start:local
```

Le script installe les dépendances si besoin, construit la **version optimisée** (API puis front) et lance :

- l'API sur <http://127.0.0.1:3001> (`API_PORT`) ;
- le front sur <http://127.0.0.1:3000> (attendre « Ready »), qui relaie `/api/*`.

Par défaut : **IA mock + PGlite** (PostgreSQL embarqué) ; données persistées dans `%USERPROFILE%\.arena\pglite` (Windows) ou `~/.arena/pglite`. Arrêt : `Ctrl+C`.

| Besoin | Commande |
|---|---|
| Rechargement à chaud | `npm run dev:local` |
| API seule | `npm run dev:api` (port 3001) |
| Front seul | `npm run dev:web` (port 3000) |
| Autre port | `$env:PORT='3100'; .\run-local.ps1` |

Les réglages se font dans `.env.local` (copie de [.env.example](../.env.example), jamais versionné). Le lanceur ne remplace pas les variables déjà définies.

Si PowerShell bloque `npm`/`npx` (politique d'exécution), utiliser `npm.cmd` / `npx.cmd` ou `node .\scripts\start-local.mjs`.

## Recréer une base de test locale

Le dépôt embarque un jeu de données léger (`data/academy-donnees-leger/`). Voir [09 — Données](09-donnees.md#restaurer-le-jeu-de-données-léger).

## Docker Compose

Deux images non-root : [arena-api](../apps/api/Dockerfile) et [arena-web](../apps/web/Dockerfile) (Next *standalone*). Exécuter depuis la **racine**. Seul le front est publié (`ARENA_PORT`, 3000) ; l'API n'écoute que sur `127.0.0.1:3001`.

```powershell
Copy-Item .env.example .env
```

> L'exemple est configuré pour le local (`STORE_MODE=pglite`) : **choisir une recette ci-dessous avant Compose**. Compose lit `.env`, **pas** `.env.local`.

Générer un secret distinct pour `POSTGRES_PASSWORD`, `ADMIN_API_KEY`, `AUTH_SECRET` :

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### PostgreSQL fourni par Compose

```dotenv
COMPOSE_PROFILES=postgres
STORE_MODE=postgres
POSTGRES_PASSWORD=<secret-hexadécimal>
DATABASE_URL=
PUBLIC_URL=http://localhost:3000
COOKIE_SECURE=false
AUTH_MODE=browser
LLM_MODE=mock
```

`DATABASE_URL` reste vide : Compose la construit. Données dans le volume `arena-db` ; migrations SQL appliquées automatiquement (verrouillées).

```bash
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

### MongoDB (replica set)

```dotenv
COMPOSE_PROFILES=mongo
STORE_MODE=mongodb
MONGODB_URI=mongodb://mongo:27017/?replicaSet=rs0
MONGODB_DB=arena
MONGODB_TRANSACTIONS=true
```

Replica set mono-nœud initialisé automatiquement (volume `arena-mongo`), transactions multi-documents actives.

### MongoDB autonome

```dotenv
COMPOSE_PROFILES=mongo-standalone
STORE_MODE=mongodb
MONGODB_URI=mongodb://mongo-standalone:27017
MONGODB_DB=arena
MONGODB_TRANSACTIONS=false
```

Voir les limites (pas d'ACID) dans [09 — Données](09-donnees.md#mongodb-sans-transactions).

### Base externe / managée

`COMPOSE_PROFILES=` (vide) et :

```dotenv
STORE_MODE=postgres
DATABASE_URL=postgres://utilisateur:mot-de-passe-encode@hote:5432/arena?sslmode=require
```

ou `STORE_MODE=mongodb` + `MONGODB_URI` + `MONGODB_DB`. Cosmos DB en mode RU n'est pas supporté. Changer de `STORE_MODE` **ne migre pas** les données.

### IA

```bash
# LiteLLM local
docker compose --profile litellm up -d --build
```

avec `LLM_MODE=litellm`, `LITELLM_BASE_URL=http://litellm:4000`, `LITELLM_API_KEY`, `LLM_MODEL` et une clé fournisseur. Ou `LLM_MODE=openai` + `LLM_OPENAI_*`. En production : `LLM_FALLBACK_MOCK=false` pour signaler les pannes plutôt que servir du simulé. Détails : [08 — IA](08-intelligence-artificielle.md).

### Vérifier

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/health
docker compose logs --tail=100 api web
```

`status=ok`, `database=up`, stockage attendu. Les bases Mongo fournies n'ont **pas d'authentification** : environnement local/isolé uniquement.

## Sans Docker

```bash
npm ci
npm run typecheck
npm run build
```

Deux processus supervisés (service Windows, systemd…) :

```bash
npm run start:api
npm run start:web
```

- `API_HOST=0.0.0.0` seulement si l'API doit être joignable depuis un autre hôte ; `API_INTERNAL_URL` côté front.
- `PORT` du front : à définir dans l'**environnement du processus** (la CLI Next ne lit pas `.env`).
- Conserver tout le monorepo ; `start:local` n'est pas un superviseur de production.

## Kubernetes / cloud

1. Construire et pousser :
   ```bash
   docker build -f apps/api/Dockerfile -t registre/arena-api:1.0.0 .
   docker build -f apps/web/Dockerfile -t registre/arena-web:1.0.0 .
   ```
2. Provisionner une base managée (Azure Database for PostgreSQL, Atlas…).
3. Déployer l'API (`API_HOST=0.0.0.0`, port 3001), secrets en coffre (`DATABASE_URL`/`MONGODB_URI`, `AUTH_SECRET`, `OIDC_CLIENT_SECRET`, `LLM_OPENAI_API_KEY`, `ADMIN_API_KEY`). Readiness `GET /api/health`, liveness TCP 3001, *startup probe* tolérante aux migrations.
4. Déployer le front avec `API_INTERNAL_URL` = service API interne ; il ne reçoit aucun secret.
5. Ingress TLS, `PUBLIC_URL` public, `COOKIE_SECURE=true`.

## Sous-chemin `/arena` (basePath)

Pour servir l'application sous `https://domaine/arena/` : construire le front avec `NEXT_PUBLIC_BASE_PATH=/arena`, **ne pas retirer le préfixe** dans le proxy. Les pages de l'Arène sont alors sous `/arena/arena`. Sondes de santé préfixées.

## Mise en production

- TLS sur le proxy, `COOKIE_SECURE=true`, ports de base et de passerelle non exposés.
- `AUTH_MODE=sso` recommandé (voir [11](11-securite-accessibilite-exploitation.md)).
- Plusieurs réplicas → base partagée.
- `ADMIN_TIME_TRAVEL=false`, `FEATURE_RUNTIME_TOGGLE=false`, `DEMO_ADMIN` ignoré.
- Reverse proxy : timeout lecture ≥ **360 s**, pas de buffering des réponses streamées (Nginx : `proxy_buffering off; proxy_read_timeout 360s;`), taille max alignée sur `API_BODY_LIMIT` (10 Mio), pas de cache CDN sur `/api/*`.

## Mises à jour

- Variables modifiées : `docker compose up -d --force-recreate api web` (un `restart` ne les recharge pas).
- Code modifié : `docker compose up -d --build api web`. Épingler les deux images ensemble (pas de `latest`).
- **Sauvegarder la base avant** toute mise à jour ; un retour d'image n'annule pas une migration.
- **Jamais `docker compose down -v`** pour une mise à jour (supprime les données).

## Pipeline CI/CD

[.github/workflows/ci.yml](../.github/workflows/ci.yml) exécute l'installation reproductible (`npm ci`), la vérification TypeScript (`npm run typecheck`), les tests automatisés (dont MongoDB autonome sur un service jetable) et le build de production (`npm run build`) sur chaque push et pull request.
