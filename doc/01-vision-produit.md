# 01 — Vision produit

## Mission

Permettre à des professionnels de **pratiquer, comprendre leurs erreurs et progresser** grâce à des formations interactives générées à la demande, dans un environnement ludique mais sérieux.

Arena part d'un constat : on retient ce que l'on pratique, pas ce que l'on lit. La plateforme remplace le catalogue de cours figés par une expérience **vivante** : l'apprenant décrit ce qu'il veut maîtriser, l'IA construit le parcours, et la gamification entretient la régularité.

## Public

Professionnels qui se forment au travers de parcours, d'exercices de code, de revues et de mises en situation, sur ordinateur ou petit écran. Ils peuvent solliciter le tuteur **Lumi** pendant un exercice. Quatre profils d'usage :

| Profil | Besoin | Réponse d'Arena |
|---|---|---|
| **Apprenant** | Monter en compétence sur un sujet précis, à son rythme | Parcours sur mesure, quiz, jeux, code, tuteur |
| **Développeur / équipe tech** | S'entraîner à la revue de code et aux situations de terrain | Dojo de revue, mises en situation par rôle |
| **Collègue / communauté** | Se challenger, collectionner, échanger | Arène, classements, cartes, saisons |
| **Administrateur / formateur** | Piloter, relire, publier, animer | Console d'administration complète |

## Les cinq piliers

### 1. Apprendre — des parcours générés à la demande
Un chat d'accueil recueille le sujet, le niveau, l'objectif, le temps disponible et le contexte (technique ou non). L'IA propose un **plan** (modules, étapes) puis génère le contenu de chaque étape quand l'apprenant y arrive : leçons en slides, quiz vérifiés, flashcards, sept mini-jeux, exercices de code avec éditeur, boss de fin de module.

### 2. S'entraîner — pratiquer comme au travail
- **Dojo de revue de code** : de vraies merge requests à commenter, ligne par ligne, notées par un coach IA.
- **Mises en situation** : parcours conversationnels pour Business Analyst, Lead Dev et Dev, avec personnages, documents d'incident, décisions, jauges et bilan de compétences.

### 3. Jouer — l'Arène
Défi quotidien, trônes thématiques et éphémères, défis partageables, salles synchronisées avec jokers, Table du Savoir et **Le Million Tech**.

### 4. Collectionner et progresser
202 cartes métier, boosters, échanges, duels ; XP, gemmes, niveaux, ~60 badges, séries, classements individuels et d'équipe, boutique cosmétique, saisons et événements (calendrier de l'Avent).

### 5. Piloter — l'administration
Revue et publication de parcours, **export/import JSON** d'un parcours complet, **génération IA intégrale en un clic**, gestion des joueurs et des saisons, annonces globales, horloge simulée, webhooks Teams, métriques d'usage IA.

## Principes de conception

Issus de [PRODUCT.md](../PRODUCT.md) :

- Conserver les thèmes et les habitudes d'utilisation existants.
- Proposer plus d'espace de travail **sur demande**, pas par défaut.
- Garder l'aide accessible pendant la pratique.
- Donner la priorité à la **lisibilité** du contenu et du code.
- Adapter la disposition à l'espace disponible.

**Personnalité de marque** : ludique, professionnelle, lisible. Lumi accompagne l'apprentissage sans prendre la place du travail de l'utilisateur.

**À éviter** : refonte visuelle des écrans existants, interfaces surchargées, panneaux trop étroits pour lire du code ou les explications du tuteur.

## Différenciateurs

- **Zéro friction au démarrage** : mode mock + base embarquée, sans Docker ni clé IA.
- **IA maîtrisée** : sorties validées par schéma, régénération en cas de non-conformité (jamais de contenu factice substitué), budgets, disjoncteur, repli configurable.
- **Prêt pour l'entreprise** : SSO (OIDC ou proxy), RBAC par e-mail, MongoDB ou PostgreSQL, API OpenAPI 3.1, webhooks Teams signés, journalisation sans données sensibles.
- **Communauté vivante** : saisons, trônes, chat, événements, échanges de cartes.
- **Accessible** : navigation clavier, petits écrans, réduction des animations, libellés explicites.

## Indicateurs de succès suggérés

| Axe | Indicateur |
|---|---|
| Engagement | Utilisateurs actifs hebdomadaires, séries moyennes, boosters quotidiens ouverts |
| Apprentissage | Taux de complétion des parcours, score moyen des quiz, progression des compétences en revue |
| Contenu | Parcours publiés, taux d'adoption du catalogue, parcours réutilisés vs régénérés |
| Coût IA | Tokens par utilisateur et par jour, taux de repli, taux d'échec de génération |
| Communauté | Participation aux saisons, salles jouées, échanges de cartes |
