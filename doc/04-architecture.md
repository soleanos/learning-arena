# 04 — Architecture

## Vue d'ensemble

```mermaid
flowchart LR
  B[Navigateur] -- HTTPS --> P[Reverse proxy / ingress<br/>TLS, SSO éventuel]
  P --> W[web — Next.js<br/>port 3000, sans état]
  W -- "/api/* relayé<br/>API_INTERNAL_URL" --> A[api — Fastify<br/>port 3001, sans état]
  P -. "/api/* direct (option)" .-> A
  A --> D[(PostgreSQL / PGlite<br/>MongoDB / mémoire)]
  A --> L[Passerelle IA<br/>OpenAI-compatible, LiteLLM, Copilot]
  A --> T[Webhooks Teams / HTTP]
```

Trois composants **déployés et mis à l'échelle indépendamment** :

| Composant | Dossier | Rôle |
|---|---|---|
| Front | [apps/web](../apps/web) | Pages Next.js (rendu serveur + client). Aucun accès direct à la base ; relaie `/api/*` vers l'API (même origine pour le navigateur : cookies et SSO inchangés) |
| API | [apps/api](../apps/api) | Serveur Fastify : routes `/api/*`, IA, gamification, API publique v1, SSO OIDC. Seul composant connecté à la base |
| Données | [packages/db](../packages/db) | Contrat `Store` et ses implémentations |
| Domaine | [packages/domain](../packages/domain) | Schémas Zod, règles de gamification, catalogues partagés (sans dépendance serveur ni navigateur) |

## Pile technique

- **Langage** : TypeScript strict, Node.js 22/24 LTS (≥ 20.19).
- **Front** : Next.js (App Router, sortie *standalone*), React, Tailwind, Framer Motion, Monaco Editor, Lucide.
- **API** : Fastify, validation Zod, OpenAPI 3.1, erreurs RFC 9457, bundle tsup.
- **Données** : PostgreSQL 14+, PGlite (PostgreSQL embarqué), MongoDB 6+ (replica set ou autonome), mémoire (tests).
- **Tests** : Vitest. **CI** : GitHub Actions ([.github/workflows/ci.yml](../.github/workflows/ci.yml)).

> Le front utilise une version de Next.js qui diffère des usages courants : consulter `node_modules/next/dist/docs/` avant de modifier ses conventions (voir [AGENTS.md](../AGENTS.md)).

## Découpage du code

### apps/api/src

| Dossier | Contenu |
|---|---|
| `app.ts`, `main.ts` | Serveur Fastify et table des routes ; démarrage, arrêt propre |
| `routes/` | Handlers HTTP historiques (`/api/courses`, `/api/steps`, `/api/reviews`, `/api/scenarios`, `/api/tutor`, `/api/onboarding`, `/api/code`, `/api/auth`, `/api/health`…) |
| `api/` | Routeur v1 (`v1.ts`), validation, idempotence, génération OpenAPI |
| `ai/` | Services IA (OpenAI-compatible, LiteLLM, mock), prompts, garde-fous, routage de modèles, budgets, disjoncteur |
| `server/` | Contexte de requête, apprentissage (`learning.ts`), pratique, progression, administration, annonces, bannissements, horloge, SSO, limitation de débit |
| `courses/` | Publication/revue (`publication.ts`) et administration (`administration.ts` : lancement, suppression, purge, export/import) |
| `arena/` | Moteur de jeu, Table du Savoir, Million Tech |
| `cards/` | Cartes, boosters, échanges, duels |
| `economy/` | Portefeuille, récompenses, classements |
| `seasons/` | Saisons et chat |
| `events/` | Calendrier de l'Avent et événements |
| `integrations/` | Webhooks et Teams |

### apps/web/src

| Dossier | Contenu |
|---|---|
| `app/` | Pages : accueil, `courses`, `learn/[stepId]`, `practice`, `review`, `scenarios`, `arena/*`, `cards/*`, `shop`, `leaderboard`, `events`, `profile`, `admin`, `developers` |
| `components/` | Composants UI, chat d'accueil, éditeur de code, jeux, administration (`admin/*`), cartes, saisons |
| `lib/` | Utilitaires client, configuration serveur, chemins avec `basePath` |

### packages/domain/src

Schémas Zod (briefs, plans, contenus d'étape par type, revues), gamification (XP, niveaux, badges), catalogues (cartes, économie, thèmes), questions d'arène, horloge métier.

### packages/db/src

`types.ts` (contrat `Store`), `postgres.ts`, `sql-driver.ts`, `mongo.ts`, `memory.ts`, `migrations.ts` (migrations SQL verrouillées et automatiques), `reset.ts`, `shared.ts` (aplatissement plan → modules/étapes, vues).

## Modèle de données (concepts)

```mermaid
erDiagram
  USER ||--o{ COURSE : possède
  COURSE ||--|{ MODULE : contient
  MODULE ||--|{ STEP : contient
  USER ||--o{ ACTIVITY : génère
  USER ||--o{ WALLET_TX : "mouvements de gemmes"
  COURSE ||--o| COURSE_PUB : "publication"
  COURSE ||--o{ COURSE_ADOPTION : "copies"
```

- **Course** : brief, titre, description, compétences, durée estimée, dates.
- **Module / Step** : position globale des étapes, type, `gameKind`, statut (`locked` → `available` → `completed`), `contentStatus` (`pending`, `generating`, `ready`, `error`), `content` JSON validé, score, XP.
- **Documents** : le `Store` expose aussi un stockage documentaire générique (`docGet/docPut/docList/docDelete`) utilisé notamment pour `course_pubs` (publications), `course_adoptions` (copies), annonces, saisons, réglages d'horloge, etc.
- Autres domaines : utilisateurs, activité, portefeuille et boutique, cartes et échanges, arène (trônes, salles), revues, scénarios.

## Flux principaux

### Création d'un parcours

```mermaid
sequenceDiagram
  participant U as Apprenant
  participant W as Front
  participant A as API
  participant I as IA
  participant S as Store
  U->>W: Chat d'accueil → brief confirmé
  W->>A: POST /api/courses {brief, generateAll?}
  A->>I: planCourse(brief)
  I-->>A: plan (modules, étapes)
  A->>S: createCourse + aplatissement
  alt generateAll (admin)
    A--)I: génération de toutes les étapes (leçons puis le reste)
  else standard
    A--)I: pré-génération de la 1re étape
  end
  A-->>W: { id, newBadges }
```

### Ouverture d'une étape

`GET /api/steps/{id}` → vérifie que l'étape n'est pas verrouillée → `ensureStepContent` : si le contenu n'est pas prêt, génération **dédupliquée** (les appels concurrents partagent la même promesse) → validation par schéma → persistance → réponse. L'étape suivante est préparée en arrière-plan.

### Complétion d'une étape

Calcul d'XP selon le type et le score → écriture atomique (progression, déverrouillage de l'étape suivante) → application de la progression (XP, gemmes, badges, activité) → événements éventuels (webhooks).

## Principes transverses

- **Sans état** : front et API se répliquent librement ; l'état est en base. Les protections process-locales (disjoncteur, limite de débit) sont complétées par la passerelle en multi-réplicas.
- **Transactions** : opérations critiques (achats, gemmes, trônes) transactionnelles ; MongoDB autonome → verrous applicatifs à bail (voir [09](09-donnees.md)).
- **Idempotence** : achats et opérations d'admin supportent `Idempotency-Key` ; clôtures de saison idempotentes.
- **Horloge métier** : toutes les règles de date passent par un module d'horloge permettant la simulation.
- **Observabilité** : journaux JSON avec `reqId`, événements `arena.step_generation.*` et `arena.llm.*`, sans prompts ni secrets.
