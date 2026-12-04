# 07 — API

- Spécification : `GET /api/openapi.json` (**OpenAPI 3.1**), générée depuis la déclaration des routes.
- API publique versionnée : `/api/v1/*`. Erreurs au format **RFC 9457** (`application/problem+json`).
- Santé : `GET /api/health` (`status`, `database`, stockage).
- Page d'aide développeurs dans l'interface : `/developers`.

## Authentification

| Contexte | Mécanisme |
|---|---|
| Utilisateur | Session anonyme **httpOnly** (`browser`), identité SSO (OIDC ou en-tête de proxy de confiance) |
| Administration | `Authorization: Bearer <ADMIN_API_KEY>` **ou** session d'un administrateur (`ADMIN_EMAILS`/`ADMIN_USER_IDS`) |
| SSO natif | `GET /api/auth/login`, `GET /api/auth/callback`, `POST /api/auth/logout` |

Les achats et opérations d'admin acceptent l'en-tête `Idempotency-Key`.

## Parcours

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/api/courses` | Parcours de l'utilisateur |
| POST | `/api/courses` | Créer un parcours `{ brief, generateAll? }` — `generateAll` réservé aux admins (403 sinon) |
| GET / DELETE | `/api/courses/{id}` | Détail / suppression |
| GET | `/api/steps/{id}` | Contenu d'une étape (génération à la demande) |
| POST | `/api/steps/{id}/complete` | Terminer une étape `{ score, maxScore }` |
| POST | `/api/steps/{id}/regenerate` | Régénérer le contenu |
| POST | `/api/onboarding/chat` | Chat d'accueil (streaming) |
| POST | `/api/onboarding/brief` | Extraire un brief d'une conversation |
| POST | `/api/tutor` | Question à Lumi |
| POST | `/api/code/run`, `/api/code/review` | Exécution simulée / revue de code |

## Catalogue et publication (v1)

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/api/v1/catalog/courses` | Parcours publics |
| POST | `/api/v1/catalog/courses/{id}/adopt` | Suivre une copie |
| POST | `/api/v1/courses/similar` | Parcours proches d'un sujet |
| GET / POST | `/api/v1/courses/{id}/publication` | État / demande de publication |

## Entraînement

`/api/reviews` (liste, `{id}`, `{id}/hint`, `{id}/submit`) et `/api/scenarios` (liste, `{id}`, `{id}/ask`, `{id}/answer`, `{id}/tip`).

## Administration — parcours

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/api/v1/admin/courses?status=` | Liste (`all`, `private`, `pending`, `public`, `rejected`, `withdrawn`) |
| GET | `/api/v1/admin/courses/{id}` | Plan détaillé |
| POST | `/api/v1/admin/courses/{id}/review` | `{ decision: approve\|reject\|withdraw, note? }` |
| POST | `/api/v1/admin/courses/{id}/launch` | Copie de test pour l'admin |
| GET | `/api/v1/admin/courses/{id}/export` | **Export JSON complet** |
| POST | `/api/v1/admin/courses/import` | **Import JSON** (format `arena-course` v1) → `{ id, title, steps, contents }` |
| DELETE | `/api/v1/admin/courses/{id}` | Suppression |
| GET / POST | `/api/v1/admin/courses/purge` | Compter / purger avant `?before=AAAA-MM-JJ` |

## Administration — autres

| Domaine | Endpoints |
|---|---|
| Vue d'ensemble | `GET /api/v1/admin/overview` |
| Joueurs | `GET /admin/users?q=`, `GET /admin/users/{id}`, `POST /admin/users/{id}/gems`, `/level`, `/season`, `POST\|DELETE /admin/users/{id}/ban` ; `POST /admin/rewards` |
| Saisons | `GET\|POST /admin/seasons`, `PATCH /admin/seasons/{id}`, `POST /admin/seasons/{id}/stop`, `DELETE /admin/seasons/{id}/chat/{messageId}` |
| Annonces | `GET\|POST\|DELETE /admin/announcements` |
| Horloge | `GET\|POST /admin/clock` |
| Webhooks | `GET\|POST /admin/webhooks`, `POST /admin/webhooks/{id}/test`, `DELETE /admin/webhooks/{id}`, `POST /admin/digest` |
| Démo | `POST /admin/me/refill` |

(Tous préfixés par `/api/v1`.)

## Communauté et jeu

| Domaine | Endpoints |
|---|---|
| Saisons | `GET /seasons`, `/seasons/{id}`, `/leaderboards/season`, `/me/rewards`, `GET\|POST /seasons/current/chat` (`?since=`) |
| Annonces | `GET /announcements` (public) |
| Événements | `GET /events`, `POST /events/advent/claim` |
| Profil | `GET /api/me`, `POST /api/me/restore`, `POST /api/v1/me/reset` (démo, `{"confirmation":"RESET"}`) |
| Classement | `GET /api/leaderboard` |

L'Arène, les cartes et la boutique sont décrits dans la spécification OpenAPI.

## Erreurs

```json
{ "type": "about:blank", "title": "Forbidden", "status": 403, "detail": "Génération complète réservée aux administrateurs" }
```

Codes courants : `400` validation, `401` non authentifié, `403` interdit/banni, `404` introuvable, `409` conflit (ex. bannissement hors SSO), `429` limite de débit ou budget IA, `503` verrou ou IA indisponible.

## Exemples

```bash
# Exporter un parcours
curl -H "Authorization: Bearer $ADMIN_API_KEY" \
  http://localhost:3000/api/v1/admin/courses/<id>/export -o parcours.json

# Importer
curl -X POST -H "Authorization: Bearer $ADMIN_API_KEY" -H "Content-Type: application/json" \
  --data @parcours.json http://localhost:3000/api/v1/admin/courses/import
```

> Avec une clé d'API (sans session), l'import crée le parcours pour l'utilisateur rattaché au contexte courant ; privilégier une session administrateur.
