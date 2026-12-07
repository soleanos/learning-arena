# Parcours publiés vers Arena Pocket (GitHub Pages)

Ce dossier reçoit les parcours exportés au format `arena-course` v1 pour la version mobile hors-ligne (**Arena Pocket**).

- **Mise à jour automatique depuis ton instance locale :**
  ```bash
  npm run publish:offline -- --push
  ```
- **Ajout manuel :** tu peux aussi copier ici n'importe quel fichier `.json` exporté depuis l'interface d'administration d'Arena, puis pousser sur `main`.

> Tant que ce dossier ne contient aucun fichier `.json`, le build GitHub Pages utilise automatiquement les fichiers présents dans `parcours/*.json`. Dès qu'au moins un `.json` est présent ici, seuls les parcours de `parcours/published/` sont publiés.
