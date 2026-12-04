# Créer un parcours complet avec ChatGPT (0 appel IA dans Arena)

Tu peux créer des parcours entiers avec ton abonnement ChatGPT, puis les importer dans Arena avec **100 % des étapes déjà prêtes** (aucune génération à la volée).

## Mode d'emploi en 3 étapes

1. **Dans Arena → [Parcours](/courses)**, clique sur **Importer JSON**, puis sur **Copier le prompt ChatGPT**.
2. **Dans ChatGPT**, crée un **Projet** (ou un Custom GPT) nommé *« Créateur de parcours Arena »* et colle ce prompt dans les **Instructions du projet** *(une seule fois !)*.
   - Ensuite, pour chaque nouveau sujet, ouvre une conversation dans ce projet et écris simplement : *« Crée un parcours sur [ton sujet], niveau [débutant/intermédiaire/avancé], orienté [ton objectif] »*.
   - ChatGPT te propose d'abord le plan → valide-le → il génère toutes les étapes en Python et te donne un lien de téléchargement `parcours-xxx.json`.
3. **Glisse-dépose le `.json`** dans la fenêtre **Importer JSON** d'Arena :
   - Arena vérifie instantanément chaque module et chaque étape avant import.
   - Si tout est vert (`X/X étapes prêtes — 0 appel IA requis`), clique sur **Importer et ouvrir**.
   - S'il y a la moindre erreur de format sur une étape, clique sur **Copier les erreurs pour ChatGPT**, colle le message dans ChatGPT, télécharge le fichier corrigé et redépose-le.

> Le prompt exact utilisé par l'application est centralisé dans [packages/domain/src/chatgpt-prompt.ts](../packages/domain/src/chatgpt-prompt.ts) et validé par [packages/domain/src/course-import.ts](../packages/domain/src/course-import.ts).
