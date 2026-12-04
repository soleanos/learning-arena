# 09 — Données et base de test

## Moteurs de stockage (`STORE_MODE`)

| Mode | Usage | Persistance |
|---|---|---|
| `pglite` | **Local** : vrai PostgreSQL embarqué, sans installation | `~/.arena/pglite` (ou `PGLITE_DATA_DIR`) |
| `postgres` | Production / recette (PostgreSQL 14+) | Base externe ou volume Compose `arena-db` |
| `mongodb` | Production (MongoDB 6+) | Replica set ou autonome |
| `memory` | Tests automatisés | Aucune |

Toutes les implémentations respectent le même contrat `Store` ([packages/db/src/types.ts](../packages/db/src/types.ts)) et sont couvertes par les mêmes tests.

**Changer de `STORE_MODE` ne migre pas les données.**

## Migrations

Les migrations SQL ([migrations.ts](../packages/db/src/migrations.ts)) sont **verrouillées** (une seule instance les applique) et exécutées automatiquement au démarrage. Les collections et index MongoDB sont créés automatiquement. Un retour à une ancienne image n'annule pas une migration : prévoir une restauration de base.

## MongoDB sans transactions

Avec `MONGODB_TRANSACTIONS=false`, les transactions sont remplacées par des **verrous applicatifs à bail** (collection `leases`, expiration 30 s, nettoyage TTL). Limites :

- pas de rollback : un état partiel est possible après une erreur ou un arrêt ;
- lectures non verrouillées potentiellement intermédiaires ;
- baux non renouvelés : une opération > 30 s peut perdre l'exclusivité ;
- verrou non obtenu sous 15 s → `503`.

Préférer un **replica set** en production (économie, opérations concurrentes).

## Ce qui est versionné dans Git (et ce qui ne l'est pas)

Le [.gitignore](../.gitignore) garde le dépôt léger tout en conservant de quoi **recréer une base de test**.

| Versionné | Ignoré |
|---|---|
| Code, migrations, scripts | `node_modules/`, `.next/`, `dist/`, `out/`, `coverage/` |
| [.env.example](../.env.example), [docker-compose.yml](../docker-compose.yml) | `.env`, `.env.*` (secrets) |
| `data/academy-donnees-leger/` (jeu de données léger) | Autres contenus de `data/`, `.data/`, `pgdata/` |
| | `*.sqlite`, `*.db`, `*.dump`, `*.bak`, logs, `.idea/`, `.impeccable/` |

## Restaurer le jeu de données léger

Le dossier `data/academy-donnees-leger/` contient :

- `academy-donnees.sql` (~190 Ko) : schéma et lignes (parcours, modules, étapes, contenus générés, utilisateurs, progressions, documents) ;
- `restaurer.mjs` : charge ce SQL dans un PGlite neuf ;
- `LISEZ-MOI.txt` : procédure détaillée.

> Ce jeu contient des **données personnelles** : ne le partagez qu'avec des personnes autorisées.

Depuis la **racine du projet** (Arena arrêté) :

```powershell
npm ci
node .\data\academy-donnees-leger\restaurer.mjs <dossier-cible-absolu>
```

Le script refuse d'écraser un dossier existant. Sans argument, il crée `~\.academy\pglite` (nom historique) ; pour utiliser la base avec Arena, indiquez explicitement le dossier voulu et pointez `PGLITE_DATA_DIR` dessus :

```powershell
node .\data\academy-donnees-leger\restaurer.mjs "$env:USERPROFILE\.arena\pglite"
$env:STORE_MODE = "pglite"
$env:PGLITE_DATA_DIR = "$env:USERPROFILE\.arena\pglite"
$env:LLM_MODE = "mock"
npm run start:local
```

Activer ensuite **Passer administrateur** (Profil) pour consulter les parcours de l'instance.

## Échanger des parcours sans base : export/import JSON

Pour partager du **contenu** (et non des utilisateurs), préférer l'export JSON d'un parcours depuis l'administration : fichier portable, sans données personnelles, versionnable dans Git. Voir [03 — Administration](03-guide-administrateur.md#export-et-import-json).

## Sauvegardes

- PostgreSQL : `pg_dump` ; MongoDB : `mongodump`. Stockage **chiffré hors hôte**, restauration testée sur une base séparée.
- MongoDB sans transactions : suspendre les écritures pendant la sauvegarde.
- Ne pas copier les fichiers d'une base active comme unique sauvegarde.
- Avant chaque mise à jour applicative.

## Réinitialisation en démo

`POST /api/v1/me/reset` (`{"confirmation":"RESET"}`), uniquement en mode démo : efface parcours, entraînements, XP, séries, badges, gemmes, achats, cartes et scores de l'utilisateur. Libère ses trônes, annule les échanges ouverts concernés ; défis partagés et historiques terminés sont conservés ; les quotas IA ne sont pas remis à zéro.
