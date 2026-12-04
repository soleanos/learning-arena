# 03 — Guide administrateur

L'**Administration** est accessible depuis le menu de l'avatar. Les endpoints d'administration exigent une **clé API** (`Authorization: Bearer <ADMIN_API_KEY>`) ou un **utilisateur administrateur** (`ADMIN_EMAILS` ou `ADMIN_USER_IDS`).

En local, le profil propose « Passer administrateur » (administrateur de démo) pour tester sans SSO. Ce bouton n'existe que si **toutes** ces conditions sont réunies : authentification `browser`, stockage local (`pglite`/`memory`), serveur sur `127.0.0.1` lancé par le script local, `PUBLIC_URL` en localhost et requête issue de la boucle locale. Il est inopérant en déploiement.

## Vue d'ensemble

Usage IA, budgets, configuration active, métriques et file de revue (badge dans l'en-tête quand des parcours attendent une relecture).

## Parcours générés

Section **Parcours générés** : tous les parcours de l'instance, filtrables (À relire, Publics, Privés, Tous), avec recherche (titre, sujet, auteur) et pagination par 25.

### Actions par parcours

| Action | Effet |
|---|---|
| **Consulter** | Plan détaillé (modules, étapes) pour relecture |
| **Lancer** | Crée une **copie personnelle de test** pour un parcours d'un autre auteur, sans toucher à sa progression ni le rendre public. Les parcours de l'admin s'ouvrent directement ; les relances réutilisent la copie existante |
| **Exporter** | Télécharge le parcours complet en JSON (voir ci-dessous) |
| **Supprimer** | Supprime définitivement le parcours, sa progression et sa publication. Les copies des autres utilisateurs sont conservées |

### Revue et publication

Les apprenants peuvent proposer leurs parcours à la publication. L'administrateur peut :

- **Publier pour tous** (aussi sans demande préalable) ;
- **Refuser** une proposition avec une note à l'auteur (400 caractères) ;
- **Retirer du catalogue** un parcours public.

L'auteur reçoit une récompense à la première publication. Une copie de test ne peut pas être republiée comme un parcours original.

### Export et import JSON

**Exporter** produit `parcours-<titre>.json`, au format portable :

```json
{
  "format": "arena-course",
  "version": 1,
  "exportedAt": "2026-11-27T16:00:00.000Z",
  "brief": { "topic": "Git", "level": "debutant", "goal": "", "language": "français", "…": "…" },
  "plan": {
    "title": "…", "tagline": "…", "description": "…", "emoji": "🎓", "color": "violet",
    "skills": ["…"], "estimatedMinutes": 120,
    "modules": [
      { "title": "…", "description": "…", "emoji": "📘",
        "steps": [ { "type": "lesson", "title": "…", "summary": "…", "gameKind": null, "content": { "…": "…" } } ] }
    ]
  }
}
```

- Le fichier contient la **structure** et les **contenus générés** de chaque étape (`content`, `null` si non généré).
- Il **ne contient ni progression, ni identifiants, ni publication**.

**Importer un parcours (JSON)** crée une copie dans l'espace de l'administrateur :

- le fichier est validé (format `arena-course`, version 1, plan conforme) ; sinon l'import est refusé ;
- le contenu de chaque étape est revalidé selon son type ; un contenu invalide est ignoré et **régénéré à la demande** ;
- un message indique le nombre de contenus repris (ex. « 12/15 contenus »).

Cas d'usage : sauvegarder un parcours, le transférer entre instances (recette → production), le versionner dans Git, le partager sans donner accès à la base.

API : `GET /api/v1/admin/courses/{id}/export` et `POST /api/v1/admin/courses/import`.

### Génération complète par IA (admin uniquement)

Dans le chat de création, une fois le brief prêt, les administrateurs voient la case **« Générer tout le parcours d'un coup avec l'IA (admin) »**.

- Sans la case : comportement standard — chaque étape est générée à l'ouverture, seule la première est préparée.
- Avec la case : après création du plan, **toutes les étapes sont générées en arrière-plan** : d'abord les leçons (dont dépendent les quiz, jeux et boss), puis le reste, trois étapes en parallèle.
- Ouvrir une étape en cours de génération attend la fin de cette génération (pas de doublon).
- Les étapes en échec restent à l'état « erreur » et se régénèrent à l'ouverture.
- Le serveur refuse l'option aux non-admins (403). La génération tourne dans le processus serveur : un redémarrage l'interrompt, les étapes restantes seront alors générées à l'ouverture.

Combinée à l'export, cette option permet de **produire, relire puis diffuser** un parcours complet sans attendre les apprenants.

### Nettoyage des anciens parcours

**Nettoyer les anciens parcours** compte (aperçu) puis supprime, après confirmation, les parcours créés **strictement avant** la date choisie (minuit UTC), tous auteurs et statuts confondus. Irréversible : modules, étapes, progression et publication sont retirés ; les copies personnelles déjà créées par d'autres sont conservées ; les récompenses historiques ne sont pas annulées.

## Joueurs

Rechercher un joueur par nom ou identifiant (ou **Moi**), puis :

- **Gemmes** : créditer ou débiter avec un motif (jamais de solde négatif ; opérations idempotentes via `Idempotency-Key`).
- **Niveau** : fixer un niveau (XP placée au début du niveau) ou appliquer un delta d'XP.
- **XP de saison** : bonus ou pénalité sur la saison en cours (impossible après clôture).
- **Bannir / débannir** : le joueur reçoit un 403 sur toute l'API, un bandeau « compte suspendu », et disparaît des classements. Un admin ne peut pas se bannir ; les admins configurés ne sont jamais bloqués. Effet immédiat sur l'instance, **15 s au plus** sur les autres réplicas.

> Le bannissement exige `AUTH_MODE=sso` (identités durables). En `browser`/`hybrid`, l'API répond 409 (exception : administrateur de démo local).

Chaque action est tracée (auteur, date, détail) dans l'historique de la fiche.

## Saisons

Créer une saison (nom, emoji, dates), modifier ses dates, l'**arrêter** ou l'**annuler**, en programmer une nouvelle. **Pas de chevauchement.** Le classement de saison compte l'XP gagnée entre les deux dates. À la clôture, chaque participant est récompensé selon son rang (podium : titres et cadre *Lauriers* exclusifs). La clôture et la remise des récompenses sont **idempotentes**, déclenchées à la consultation (aucune tâche planifiée). Les administrateurs peuvent supprimer un message du chat de saison.

## Annonces en direct

Publie un bandeau global (titre + message, texte brut) visible sur toutes les pages, actualisé sous 5 s. **Une seule annonce active** à la fois, jusqu'à retrait ou remplacement. Lecture publique : `GET /api/v1/announcements`.

## Horloge simulée

Avance la date de toute l'application (saisons, trônes, boutique de Noël, Avent, défi quotidien, séries) puis revient à la date réelle. Stockée en base, partagée entre réplicas, signalée par une pastille dans l'en-tête. **Activée par défaut en stockage local, désactivée sur base partagée** (`ADMIN_TIME_TRAVEL=true` pour l'autoriser en recette ; à laisser `false` en production).

## Webhooks et Teams

Créer des webhooks sur événements (dont début/fin de saison, trône gardé jusqu'au bout) : cartes adaptatives Teams, **signatures HMAC** pour les webhooks génériques, contrôle **SSRF** (HTTPS, hôtes Teams filtrés, IP privées refusées). Tester un webhook, envoyer un digest manuel. Variables : `TEAMS_WEBHOOK_URL`, `WEBHOOK_ALLOWED_HOSTS`, `WEBHOOK_ALLOW_PRIVATE` (garder `false`).

## Bonnes pratiques

- Désigner les admins par e-mail (`ADMIN_EMAILS`) et protéger `ADMIN_API_KEY` (jamais côté navigateur).
- Relire avant de publier : un parcours public est suivi par tous.
- Exporter régulièrement les parcours de référence.
- Garder `FEATURE_RUNTIME_TOGGLE=false` en production.
