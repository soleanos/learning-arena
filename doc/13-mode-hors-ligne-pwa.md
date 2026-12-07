# 13 — Mode hors-ligne mobile (Arena Pocket & GitHub Pages)

**Arena Pocket** (`apps/pocket`) est une Progressive Web App (PWA) 100 % statique et autonome qui permet de suivre tes parcours Arena sur téléphone **sans serveur, sans base de données et sans appel LLM**, hébergée gratuitement sur **GitHub Pages**.

## Ce qui est inclus sur mobile

- **Parcours publiés uniquement** : seuls les parcours de [`parcours/published/`](../parcours/published/) (ou, tant que ce dossier est vide, les parcours prêts dans [`parcours/`](../parcours/)) sont compilés.
- **Contenus complets et validés** : les étapes dont le contenu n'a pas encore été généré (`content: null`) sont automatiquement filtrées pour éviter toute page cassée.
- **Tous les formats pédagogiques** :
  - Leçons en diapositives + questions éclair
  - Quiz et Boss de fin de parcours
  - Flashcards
  - Les 7 mini-jeux (Memory, Remets dans l'ordre, Vrai ou faux, Texte à trous, Le grand tri, Mot mystère, Trouvez l'erreur)
  - Défis de code en **mode lecture mobile** (mission, objectifs interactifs, fichiers colorés, indices progressifs, solution et validation sans IDE)
- **Gamification locale** : XP, niveaux, séries quotidiennes, évolution du compagnon, 23 badges hors-ligne, certificat imprimable/PDF et sauvegarde JSON exportable.
- **Zéro fonctionnalité serveur** : pas d'Arène multijoueur, pas de Dojo de revue, pas de Scénarios, pas de Boutique, pas de tuteur IA ni de création de parcours.

---

## Activation initiale sur GitHub Pages (à faire une seule fois)

1. Ouvre ton dépôt sur GitHub → **Settings** → **Pages**.
2. Dans **Build and deployment → Source**, choisis **GitHub Actions**.
3. Pousse la branche `main` (ou lance manuellement le workflow **Deploy Arena Pocket to GitHub Pages** dans l'onglet **Actions**).
4. Ton URL publique apparaît ensuite (par exemple `https://<utilisateur>.github.io/learning-arena/`).

> Note : sur un compte GitHub gratuit, GitHub Pages est **public**. N'y publie pas de parcours contenant des informations internes confidentielles.

---

## Publier tes parcours depuis ton PC en une commande

1. En local dans Arena, génère idéalement toutes les étapes de tes parcours (en mode admin : case *« Générer tout le parcours d'un coup avec l'IA »* ou en parcourant/régénérant les étapes), puis **publie** le parcours depuis l'administration.
2. Arrête le serveur local (`Ctrl+C`) si tu utilises PGlite, puis exécute :

```bash
npm run publish:offline -- --push
```

Options utiles :

- `--strict` : refuse d'exporter un parcours s'il reste des étapes non générées.
- `--all` : exporte aussi tes parcours privés (pratique pour réviser avant de publier).
- `--push` : fait automatiquement `git add parcours/published`, `git commit` et `git push`, ce qui déclenche la mise à jour de GitHub Pages.

Tu peux aussi simplement déposer un fichier `.json` exporté depuis l'admin Arena dans `parcours/published/` et faire un `git push`.

### Compléter les étapes manquantes d'un JSON avant publication

Si un fichier exporté contient encore des étapes non générées (`"content": null`), tu peux les compléter automatiquement en ligne de commande via le moteur officiel d'Arena (`LiteLlmAiService` + validation Zod + vérification des quiz) :

```bash
# Avec GEMINI_API_KEY défini dans ton environnement (utilise gemini-3.8-flash en reasoning=medium par défaut)
npm run complete:course -- parcours/mon-parcours.json --model gemini-3.8-flash --reasoning medium
```

Le script génère d'abord les leçons (pour alimenter le contexte des étapes suivantes), puis les quiz, mini-jeux, flashcards et exercices de code en sauvegardant après chaque étape dans `parcours/published/<nom-du-fichier>.json`.

Options utiles :

- `--out <dest.json>` : choisir un autre chemin de sortie.
- `--in-place` : compléter directement le fichier source.
- `--concurrency <n>` : ajuster le parallélisme par vague (défaut : `2`).

---

## Installer sur ton téléphone

1. Ouvre l'URL GitHub Pages une première fois avec Internet sur ton téléphone.
2. **Android (Chrome / Edge / Brave)** : appuie sur **« Installer sur mon téléphone »** (ou menu `⋮` → *Installer l'application*).
3. **iPhone / iPad (Safari)** : appuie sur **Partager** puis **« Sur l'écran d'accueil »**. *(Astuce iOS : lancer la PWA depuis l'écran d'accueil protège ton stockage local contre la purge automatique de Safari après 7 jours d'inactivité.)*
4. Une fois installée, tout fonctionne **sans connexion** (avion, train, métro). Lorsque tu republies un parcours sur GitHub Pages et que tu rouvres l'application en ligne, un bandeau te propose de mettre à jour en un clic tout en conservant ta progression.
