# 06 — Configuration

Toutes les variables sont décrites dans [.env.example](../.env.example). Les commandes Node locales lisent `.env.local` puis `.env` (priorité aux variables déjà définies dans le terminal) ; Docker Compose lit `.env`.

## IA

| Variable | Valeurs | Usage |
|---|---|---|
| `LLM_MODE` | `mock`, `openai`, `copilot`, `litellm` | Fournisseur (`copilot` = poste local VS Code uniquement) |
| `LLM_OPENAI_BASE_URL`, `LLM_OPENAI_VERSION`, `LLM_OPENAI_API_KEY` | URL, version, secret | Endpoint OpenAI-compatible : `BASE/VERSION/chat/completions` |
| `LITELLM_BASE_URL`, `LITELLM_API_KEY` | URL, secret | Passerelle LiteLLM |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `AZURE_API_KEY`, `AZURE_API_BASE` | secrets | Clés fournisseur transmises à LiteLLM |
| `LLM_MODEL` | texte | Modèle principal (jamais affiché dans l'UI) |
| `LLM_MODEL_FAST` | texte | Modèle léger (chats, extraction, simulation) ; vide = `LLM_MODEL` |
| `LLM_TASK_TIERS` | `tâche=heavy\|light,…` | Réaffecte une tâche à un modèle |
| `LLM_MAX_TOKENS`, `LLM_TEMPERATURE`, `LLM_TIMEOUT_MS`, `LLM_JSON_MODE` | nombres / booléen | Paramètres d'appel |
| `LLM_FALLBACK_MOCK` | `true`, `false` | Repli sur le mock en cas de panne (mettre `false` en production) |
| `LLM_USER_DAILY_TOKENS`, `LLM_USER_DAILY_REQUESTS`, `LLM_GLOBAL_DAILY_TOKENS` | entiers | Budgets quotidiens |
| `LLM_MAX_CONCURRENCY`, `LLM_CIRCUIT_THRESHOLD`, `LLM_CIRCUIT_COOLDOWN_MS` | entiers | Capacité et disjoncteur |

## Stockage

| Variable | Valeurs | Usage |
|---|---|---|
| `STORE_MODE` | `pglite`, `postgres`, `mongodb`, `memory` | Moteur de données |
| `PGLITE_DATA_DIR` | chemin | Dossier PGlite |
| `DATABASE_URL`, `POSTGRES_PASSWORD` | URI, secret | PostgreSQL |
| `MONGODB_URI`, `MONGODB_DB`, `MONGODB_TRANSACTIONS` | URI, nom, booléen | MongoDB (`false` = sans replica set) |

## Réseau et exécution

| Variable | Usage |
|---|---|
| `API_HOST`, `API_PORT` | Écoute de l'API (`127.0.0.1:3001` ; `0.0.0.0` en image Docker) |
| `PORT`, `ARENA_PORT` | Port du front (local) / port publié dans Compose |
| `API_INTERNAL_URL` | Adresse de l'API vue par le front (URL interne serveur) |
| `PUBLIC_URL` | URL publique (cookies, SSO, liens) |
| `NEXT_PUBLIC_BASE_PATH` | Préfixe de déploiement (ex. `/arena`), fixé **au build** |
| `COOKIE_SECURE` | `true` derrière HTTPS |
| `LOG_LEVEL`, `API_BODY_LIMIT` | Niveau de logs, taille maximale des requêtes |
| `COMPOSE_PROFILES` | `postgres`, `mongo`, `mongo-standalone` (un seul), `litellm` en complément, ou vide |

## Authentification et administration

| Variable | Usage |
|---|---|
| `AUTH_MODE` | `browser`, `sso`, `hybrid` |
| `AUTH_SECRET` | Secret de session (≥ 32 caractères) |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_SCOPES`, `OIDC_REDIRECT_URI`, `OIDC_EMAIL_CLAIM` | OpenID Connect natif (callback `PUBLIC_URL/api/auth/callback`) |
| `AUTH_TRUSTED_HEADER`, `AUTH_TRUSTED_NAME_HEADER`, `AUTH_PROXY_SIGNATURE` | SSO par reverse proxy de confiance |
| `ADMIN_EMAILS`, `ADMIN_USER_IDS` | Administrateurs (RBAC) |
| `ADMIN_API_KEY` | Clé d'administration pour l'API (≥ 24 caractères conseillés) |
| `ADMIN_STARTER_GEMS` | Dotation de gemmes aux administrateurs |
| `ADMIN_TIME_TRAVEL` | Autorise l'horloge simulée |
| `DEMO_ADMIN` | Administrateur de démo (poste local uniquement) |

## Apparence et événements

| Variable | Usage |
|---|---|
| `BRAND_NAME` | Nom affiché |
| `DEFAULT_THEME` | `academy`, `synthwave`, `aurora`, `abysse`, `braise`, `onyx`, `matrix`, `verdo`, `sky`, `horizon`, `sakura` (l'ancienne valeur `ca` devient `verdo`) |
| `EVENTS_PREVIEW_DATE` | Force la date des seuls événements (préférer l'horloge simulée) |

> Les identifiants historiques du thème Dark (`academy`) sont conservés pour compatibilité visuelle.

## Intégrations

| Variable | Usage |
|---|---|
| `TEAMS_WEBHOOK_URL` | Webhook Teams par environnement |
| `WEBHOOK_ALLOWED_HOSTS` | Hôtes supplémentaires autorisés |
| `WEBHOOK_ALLOW_PRIVATE` | Autoriser les IP privées (garder `false`) |

## Feature flags

| Flag | Module |
|---|---|
| `FEATURE_QUIZ_VERIFICATION` | Vérification IA des quiz |
| `FEATURE_TUTOR` | Tuteur Lumi |
| `FEATURE_LEADERBOARD` | Classements |
| `FEATURE_PREFETCH` | Pré-génération de l'étape suivante |
| `FEATURE_THEME_SWITCH` | Sélecteur de thème |
| `FEATURE_REVIEW_DOJO` | Dojo de revue |
| `FEATURE_SCENARIOS` | Mises en situation |
| `FEATURE_ARENA` | Arène |
| `FEATURE_CARDS` | Cartes |
| `FEATURE_SHOP` | Boutique |
| `FEATURE_TEAMS` | Intégration Teams |
| `FEATURE_PUBLIC_API` | API publique v1 |
| `FEATURE_RUNTIME_TOGGLE` | Bascule runtime vers le mode simulé depuis l'UI (`false` en production) |

## Recettes

**Démo locale** : `LLM_MODE=mock`, `STORE_MODE=pglite`, `AUTH_MODE=browser`.

**Recette partagée** : `STORE_MODE=postgres`, `LLM_MODE=litellm`, `AUTH_MODE=browser`, `ADMIN_TIME_TRAVEL=true`.

**Production** : `STORE_MODE=postgres|mongodb`, `LLM_MODE=openai|litellm`, `LLM_FALLBACK_MOCK=false`, `AUTH_MODE=sso`, `ADMIN_EMAILS=…`, `COOKIE_SECURE=true`, `ADMIN_TIME_TRAVEL=false`, `FEATURE_RUNTIME_TOGGLE=false`, budgets IA définis.
