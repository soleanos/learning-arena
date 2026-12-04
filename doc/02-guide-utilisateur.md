# 02 — Guide utilisateur

## Navigation

L'en-tête garde cinq entrées : **Apprendre, Parcours, S'entraîner, Arène, Cartes**. Le menu **Communauté** regroupe Classements, Événements et Boutique. Le menu de l'avatar regroupe profil, administration (si autorisé), mode démo, thème et sons. Sur mobile, le bouton **Plus** ouvre les mêmes entrées.

## Apprendre

### Créer un parcours
1. Ouvrez **Apprendre** : Lumi, le tuteur, engage la conversation.
2. Décrivez le sujet (ou choisissez une suggestion). Lumi pose quelques questions : niveau, objectif, temps par jour, contexte technique, langage de code, centres d'intérêt.
3. Vérifiez la **carte de brief**, puis confirmez. Si des parcours publics traitent déjà le même sujet, Arena vous les propose : vous pouvez suivre une copie au lieu de régénérer.
4. Le plan apparaît ; le contenu de chaque étape est généré au moment où vous l'ouvrez (la suivante est préparée en arrière-plan).

> **Administrateurs** : une case « Générer tout le parcours d'un coup avec l'IA » permet de produire tous les contenus d'emblée. Voir le [guide administrateur](03-guide-administrateur.md).

### Types d'étapes

| Type | Description |
|---|---|
| **Leçon** | Contenu en sections (slides) avec points à retenir |
| **Quiz** | Questions vérifiées, correction expliquée |
| **Flashcards** | Cartes recto/verso à retourner |
| **Jeux** | Memory, remise en ordre, vrai/faux chronométré, texte à trous, grand tri, mot mystère, trouve l'erreur |
| **Code** | Éditeur Monaco, fichiers multiples, exécution simulée par IA, revue, solution |
| **Boss** | Quiz de fin de module sur l'ensemble des leçons |

Les étapes se **déverrouillent une à une**. Chaque réussite rapporte de l'XP ; terminer un parcours rapporte un bonus de gemmes et un **certificat** (page dédiée du parcours).

### Exercices de code
- Au moins un fichier modifiable contient du code à compléter ou corriger, distinct de la solution.
- **Nouveau fichier** crée un fichier (sous-dossiers acceptés, ex. `src/utils/math.js`), jusqu'à 10 par exercice ; les fichiers JS/TS peuvent s'importer entre eux.
- Autocomplétion de mots-clés et d'extraits pour Python, Java, C#, Go, Rust, SQL, shell.
- **Agrandir** ouvre un espace de travail plein écran sans perdre code, fichier actif ni conversation. **Réduire** ou **Échap** revient à l'affichage normal. Sur grand écran, le tuteur se place à côté de l'éditeur ; sur petit écran, il devient un panneau flottant refermable.
- Consulter la solution **plafonne le score à 70 %**, même après rechargement.
- Régénérer une étape de code efface l'ancien brouillon local.

### Lumi, le tuteur
Disponible pendant la pratique pour expliquer, donner un indice ou reformuler, sans résoudre l'exercice à votre place. Lumi peut porter 23 accessoires (certains saisonniers).

## S'entraîner

### Dojo de revue de code
Un diff de merge request réaliste (JavaScript, TypeScript, Python, Java, C#, Go, SQL, Kotlin, PHP) sur un sujet libre facultatif. Vous commentez des lignes précises, demandez des indices, puis soumettez : vous recevez une **correction détaillée**, un score et la progression de vos compétences. En mode démo, le sujet est ignoré.

### Mises en situation
Parcours conversationnels par rôle (Business Analyst, Lead Dev, Dev). Interrogez des personnages, étudiez des documents d'incident, décidez par choix ou réponse libre ; des jauges évoluent selon vos décisions, puis un bilan évalue vos compétences. Les mises en situation IA privilégient le thème saisi ; le mode démo utilise des scénarios préécrits.

## L'Arène

| Mode | Principe |
|---|---|
| **Défi quotidien** | Une série de questions par jour |
| **Trônes thématiques** | Prenez et défendez le trône d'un thème |
| **Trônes éphémères** | *Trône du jour* (remis en jeu à minuit UTC) et *Trône de saison* ; le champion final reçoit une récompense et un tirage aléatoire |
| **Défis partageables** | Même série pour tous les collègues invités |
| **Salles synchronisées** | Parties en direct avec code de salle et jokers |
| **Table du Savoir** | Partie collective à table |
| **Le Million Tech** | Solo : 15 questions de difficulté croissante, objectif d'un million de **points fictifs** (aucune valeur monétaire) |

**Jokers en direct** (un de chaque par salle, utilisables une fois) : *Gel* (3 s sans répondre), *Ralentissement* (bonus de vitesse divisé par deux), *Bouclier* (protège et dissipe une attaque). Une seule attaque par joueur et par question ; aucune dans les 3 dernières secondes.

**Million Tech** : paliers sécurisés aux questions 5 et 10 ; une erreur ramène au dernier palier, un arrêt volontaire conserve le gain. Jokers uniques : **50/50**, **avis du public**, **expert virtuel** (non garantis). La partie survit au rechargement.

## Cartes métier

- **202 cartes**, **5 domaines** (Développement, Métier de l'assurance, Métier de la banque, Culture générale IT, Entreprise & management), **24 familles**.
- Booster quotidien gratuit ; boosters **Classique** (1 rare garantie), **Prestige** (1 épique garantie), **de Noël** (saisonnier).
- Chaque carte obtenue doit être **maîtrisée** par un quiz de 3 questions sans erreur (30 s d'attente après un échec). Seules les cartes maîtrisées servent aux duels.
- Doublons recyclables ; **échanges** entre collègues.

## Communauté

- **Classements** : XP « depuis toujours », saison, équipes ; palmarès des saisons passées.
- **Chat de saison** : 100 derniers messages, 280 caractères, 8 messages/minute, ouvert pendant une saison.
- **Événements** : calendrier de l'Avent (1er–25 décembre, une case par jour).
- **Boutique** : avatars, cadres animés, titres, accessoires de Lumi, palettes, jokers. Certains objets sont saisonniers.

## Profil et apparence

- **11 thèmes** — sombres : Dark, Synthwave, Aurora, Abysse, Braise, Onyx, Matrix ; clairs : Verdo, Sky, Horizon, Sakura.
- **Cadre**, **titre**, **avatar** (emoji gratuit ou acheté), **palette** (visible sous Dark uniquement).
- **Code de récupération** pour retrouver sa progression sur un autre navigateur en mode anonyme.
- **Mode démo → Laboratoire → Réinitialiser ma progression** pour tout retester.

### Ce que voient les autres

| Élément | Visible par les autres |
|---|---|
| Nom, avatar, niveau | Oui |
| Cadre et titre équipés | Oui (classements, chat) |
| Équipe | Oui |
| Accessoire de Lumi, palette, thème | Non (personnels) |

## Accessibilité

Navigation clavier, libellés explicites (pas d'information portée par la seule icône ou couleur), adaptation aux petits écrans, prise en charge de la **réduction des animations** (les animations de booster se réduisent à un fondu).
