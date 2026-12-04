# 08 — Intelligence artificielle

Arena utilise l'IA pour **planifier** les parcours, **générer** leurs contenus, **vérifier** les quiz, **tuteurer**, **corriger** les revues et animer les mises en situation et l'Arène. L'IA est **optionnelle** : le mode `mock` fournit du contenu préécrit pour démonstration et tests.

## Fournisseurs (`LLM_MODE`)

| Mode | Usage |
|---|---|
| `mock` | Contenus simulés, sans réseau. Démo, tests, première prise en main |
| `openai` | Endpoint compatible OpenAI (passerelle d'entreprise) |
| `litellm` | Passerelle LiteLLM (multi-fournisseurs) |
| `copilot` | **Poste local uniquement** : pont VS Code vers GitHub Copilot |

### Endpoint compatible OpenAI

```dotenv
LLM_MODE=openai
LLM_OPENAI_BASE_URL=https://votre-passerelle.example.com
LLM_OPENAI_VERSION=v1
LLM_OPENAI_API_KEY=<clé>
LLM_MODEL=…
LLM_MODEL_FAST=…
LLM_MAX_TOKENS=16384
LLM_TIMEOUT_MS=120000
```

L'URL appelée est `BASE_URL/VERSION/chat/completions`. Les secrets vont dans `.env.local` ou un coffre, **jamais dans Git**.

### LiteLLM

```dotenv
LLM_MODE=litellm
LITELLM_BASE_URL=http://localhost:4000
LITELLM_API_KEY=…
LLM_MODEL=gpt-4o-mini
```

[litellm/config.yaml](../litellm/config.yaml) donne une configuration d'exemple ; les clés fournisseur se déclarent dans l'environnement de LiteLLM. Le profil Compose `litellm` démarre une passerelle locale.

### Pont GitHub Copilot (local)

Extension VS Code facultative ([.github/tools/vscode-copilot-bridge](../.github/tools/vscode-copilot-bridge/README.md)) exposant l'API Language Model officielle sur loopback (`127.0.0.1`), avec jeton éphémère ; elle ne lit ni n'exporte de jeton GitHub. Commande **Arena Copilot Bridge: démarrer**, puis `LLM_MODE=copilot`. **Jamais en déploiement partagé.**

## Routage des modèles

Deux paliers : **heavy** (`LLM_MODEL`) et **light** (`LLM_MODEL_FAST`, retombe sur `LLM_MODEL` si vide).

| Tâche | Palier par défaut |
|---|---|
| `coursePlan`, `stepGeneration`, `quizVerification` | heavy |
| `codeReview`, `reviewGeneration`, `reviewGrading` | heavy |
| `scenarioSetup`, `scenarioTurn` | heavy |
| `arenaQuestions`, `arenaVerification` | heavy |
| `onboardingChat`, `briefExtraction`, `tutorChat`, `characterChat`, `codeSimulation` | light |

Surcharge : `LLM_TASK_TIERS=scenarioTurn=light,tutorChat=heavy` (voir [model-routing.ts](../apps/api/src/ai/model-routing.ts)).

## Fiabilité des réponses

- Les réponses structurées sont **validées par schéma Zod**, les blocs Markdown conservés.
- Erreurs de syntaxe JSON récupérables : **réparées** et journalisées.
- Contenu non conforme : **régénéré** (jusqu'à trois tentatives), **jamais** remplacé par du contenu démo.
- Réponse **tronquée** signalée par la passerelle : régénérée plus courte, puis erreur explicite.
- Quiz : vérification IA optionnelle (`FEATURE_QUIZ_VERIFICATION`) ; les questions d'Arène dont la vérification échoue sont écartées.
- Revues : les lignes > 400 caractères, entrées multilignes et corrections > 2500 caractères sont rejetées et renvoyées à la boucle de correction, **jamais tronquées en silence**.
- Exercices de code : au moins un fichier modifiable distinct de la solution.

## Garde-fous

Entrées utilisateur (sujet, objectif, centres d'intérêt, messages) passées par des garde-fous : longueur, modération, nettoyage. Le tuteur ne résout pas l'exercice à la place de l'apprenant. Les modèles ne sont jamais affichés dans l'interface.

## Capacité et coûts

| Mécanisme | Variables |
|---|---|
| Budgets quotidiens (par utilisateur, global) | `LLM_USER_DAILY_TOKENS`, `LLM_USER_DAILY_REQUESTS`, `LLM_GLOBAL_DAILY_TOKENS` |
| Concurrence maximale | `LLM_MAX_CONCURRENCY` |
| Disjoncteur | `LLM_CIRCUIT_THRESHOLD`, `LLM_CIRCUIT_COOLDOWN_MS` |
| Repli | `LLM_FALLBACK_MOCK` (`false` en production) |
| Limite de débit | Création de parcours : 5 / période et par utilisateur |

Leviers d'économie : modèle léger pour les chats, génération **à la demande**, **réutilisation** du catalogue public (suggestion de parcours existants avant régénération), historique de questions pour limiter les régénérations, **import/export** de parcours pour éviter de regénérer.

La **génération complète** (option admin) consomme l'équivalent de tous les contenus d'un parcours d'un coup : à réserver aux parcours destinés à être publiés.

## Observabilité

Événements `arena.step_generation.*` (début, durée, fin, échec) et `arena.llm.*` (modèle, limite effective de tokens, fin de réponse, échecs JSON : syntaxe, schéma, troncature), via le logger Fastify avec `reqId`, **y compris pour la pré-génération en arrière-plan**. Aucun prompt, réponse brute, clé ou e-mail n'est journalisé.

```bash
docker logs --since 10m -f arena-api
```
