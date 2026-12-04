# 12 — Gamification et économie

## XP et niveaux

Chaque étape réussie rapporte de l'**XP** selon son type et le score (voir [gamification.ts](../packages/domain/src/gamification.ts)).

| Type | XP de base | Seuil de réussite |
|---|---|---|
| Leçon | 20 | — |
| Flashcards | 15 | — |
| Jeu | 30 | — |
| Quiz | 40 | 50 % |
| Code | 60 | 70 % |
| Boss | 100 | 60 % |

- Quiz, jeux, code et boss : XP = base × (0,5 + 0,5 × score) ; **bonus de 25 %** pour un score parfait.
- Seule la **première complétion** rapporte de l'XP ; les rejeux ne rapportent pas d'XP supplémentaire.
- Niveau *n* → *n+1* : 100 + 50 × (n − 1) XP (progression douce).
- Dix titres de niveau : Curieux·se, Apprenti·e, Explorateur·rice, Aventurier·ère, Initié·e, Expert·e en herbe, Virtuose, Maître·sse, Sage, Légende.
- Terminer un parcours : bonus de **100 gemmes**.

## Gemmes

Monnaie douce, gagnée par les étapes, badges, événements, récompenses de saison et de trône, publication d'un parcours (+150), adoption d'un parcours public par d'autres (+10 pour l'auteur). Dépensée en boutique et en boosters. Le solde ne devient jamais négatif ; les mouvements sont journalisés et idempotents.

## Séries

Une série s'incrémente chaque jour d'activité ; elle est affichée sur le profil et alimente des badges. Les dates passent par l'horloge métier (simulable).

## Badges

Près de **60 badges** en six familles : **apprentissage, régularité, pratique, arène, cartes, collection**. Attribués automatiquement après chaque progression ; notifiés à l'écran.

## Classements

- **Depuis toujours** (XP cumulée), **saison** (XP gagnée entre les dates de la saison), **équipes**.
- Palmarès des saisons passées. Les joueurs bannis disparaissent des classements.

## Saisons

Gérées par les administrateurs (pas de chevauchement). À la clôture, récompenses par rang — le podium reçoit des titres et le cadre **Lauriers** exclusifs. Chat de saison pendant la période. Objets « ⏳ Saison » achetables uniquement pendant une saison. Clôture idempotente, déclenchée à la consultation.

## Trônes

- **Thématiques** : prenez le trône d'un sujet en battant le champion.
- **Éphémères** : *Trône du jour* (minuit UTC) et *Trône de saison*. Le champion final reçoit une récompense de base et un tirage (gemmes, boosters, jokers, titres et cadre exclusifs).
- Chaque tentative reçoit sa **propre série de questions** (conservée au rechargement) ; défis et salles partagent une série commune pour l'équité. Historique personnel de 200 questions pour limiter les répétitions.

## Boutique

Avatars, **cadres animés** (Brasier, Givre, Circuit, Plasma, Foudre, Aurore, Glitch, Galaxie, Royal, Arc-en-ciel, Sakura, Matrice, Émeraude…), titres, **accessoires de Lumi** (23), **palettes** de fond (Dark), jokers. Certains objets exigent un niveau ; d'autres sont saisonniers. Achats **idempotents** et transactionnels.

## Cartes

202 cartes, 5 domaines, 24 familles. Raretés avec récompenses proportionnelles. Boosters : quotidien gratuit, **Classique** (1 rare garantie), **Prestige** (1 épique garantie), **Noël** (1 épique garantie, 1–25 décembre). Maîtrise par quiz de 3 questions sans erreur (30 s de pénalité). Doublons recyclables, échanges entre collègues, duels avec cartes maîtrisées.

## Événements

**Calendrier de l'Avent** « Fêtes de fin d'année » : une case par jour du 1er au 25 décembre (heure de Paris), à ouvrir le jour même ; cadeaux variés (gemmes, boosters, objets exclusifs). L'onglet Noël de la boutique propose des objets saisonniers. Pour tester hors saison : **horloge simulée** (administration).

## Le Million Tech

Jeu solo de 15 questions de difficulté croissante, objectif d'un million de **points fictifs** : aucun gain d'argent, aucune conversion en gemmes. Paliers aux questions 5 et 10, jokers 50/50, public simulé, expert virtuel (une fois par partie). Partie conservée côté serveur.

## Équilibrage

Les constantes (XP de base, seuils, prix, récompenses) vivent dans `packages/domain` ([gamification.ts](../packages/domain/src/gamification.ts), [economy/catalog.ts](../packages/domain/src/economy/catalog.ts), [cards/catalog.ts](../packages/domain/src/cards/catalog.ts)) : un ajustement se fait en un endroit, partagé par le front et l'API, et se teste avec les tests de gamification.
