export const CARD_DOMAINS = ["dev", "assurance", "banque", "culture", "entreprise"] as const;
export type CardDomain = (typeof CARD_DOMAINS)[number];

export const DOMAIN_META: Record<CardDomain, { label: string; icon: string; color: string }> = {
  dev: { label: "Développement", icon: "💻", color: "#8b5cf6" },
  assurance: { label: "Métiers de l'assurance", icon: "☂️", color: "#10b981" },
  banque: { label: "Métiers de la banque", icon: "🏦", color: "#3b82f6" },
  culture: { label: "Culture générale IT", icon: "📡", color: "#06b6d4" },
  entreprise: { label: "Entreprise & management", icon: "💼", color: "#f59e0b" },
};

export const CARD_FAMILIES = [
  "code",
  "archi",
  "securite",
  "data",
  "ops",
  "qualite",
  "methodes",
  "ia",
  "epargne",
  "iard",
  "prevoyance",
  "actuariat",
  "credit",
  "paiements",
  "marches",
  "conformite",
  "histoire",
  "reseaux",
  "systemes",
  "web",
  "projet",
  "management",
  "finance",
  "rse",
] as const;
export type CardFamily = (typeof CARD_FAMILIES)[number];
export const RARITIES = ["commune", "rare", "epique", "legendaire"] as const;
export type Rarity = (typeof RARITIES)[number];
export const STATS = ["impact", "complexite", "adoption", "longevite"] as const;
export type StatKey = (typeof STATS)[number];

export interface ConceptCard {
  id: string;
  name: string;
  family: CardFamily;
  rarity: Rarity;
  emoji: string;
  definition: string;
  tip: string;
  stats: Record<StatKey, number>;
}

export const FAMILY_META: Record<CardFamily, { label: string; color: string; color2: string; icon: string; domain: CardDomain }> = {
  code: { label: "Code", color: "#3b82f6", color2: "#1d4ed8", icon: "💻", domain: "dev" },
  archi: { label: "Architecture", color: "#8b5cf6", color2: "#6d28d9", icon: "🏛️", domain: "dev" },
  securite: { label: "Sécurité", color: "#ef4444", color2: "#b91c1c", icon: "🛡️", domain: "dev" },
  data: { label: "Données", color: "#10b981", color2: "#047857", icon: "🗄️", domain: "dev" },
  ops: { label: "DevOps & Cloud", color: "#f59e0b", color2: "#b45309", icon: "🚀", domain: "dev" },
  qualite: { label: "Qualité & tests", color: "#14b8a6", color2: "#0f766e", icon: "🧪", domain: "dev" },
  methodes: { label: "Méthodes", color: "#ec4899", color2: "#be185d", icon: "🧭", domain: "dev" },
  ia: { label: "Intelligence artificielle", color: "#06b6d4", color2: "#0e7490", icon: "🤖", domain: "dev" },
  epargne: { label: "Épargne & retraite", color: "#22c55e", color2: "#15803d", icon: "🌱", domain: "assurance" },
  iard: { label: "IARD & dommages", color: "#f97316", color2: "#c2410c", icon: "🏠", domain: "assurance" },
  prevoyance: { label: "Prévoyance & santé", color: "#e11d48", color2: "#9f1239", icon: "🩺", domain: "assurance" },
  actuariat: { label: "Technique & réglementation", color: "#0d9488", color2: "#115e59", icon: "📊", domain: "assurance" },
  credit: { label: "Crédit", color: "#6366f1", color2: "#4338ca", icon: "🏡", domain: "banque" },
  paiements: { label: "Moyens de paiement", color: "#0ea5e9", color2: "#0369a1", icon: "💳", domain: "banque" },
  marches: { label: "Marchés & placements", color: "#eab308", color2: "#a16207", icon: "📈", domain: "banque" },
  conformite: { label: "Conformité & risques", color: "#64748b", color2: "#334155", icon: "⚖️", domain: "banque" },
  histoire: { label: "Histoire de l'informatique", color: "#a855f7", color2: "#7e22ce", icon: "🕰️", domain: "culture" },
  reseaux: { label: "Réseaux & Internet", color: "#38bdf8", color2: "#0284c7", icon: "📡", domain: "culture" },
  systemes: { label: "Matériel & systèmes", color: "#818cf8", color2: "#4f46e5", icon: "🖥️", domain: "culture" },
  web: { label: "Web & numérique", color: "#f43f5e", color2: "#be123c", icon: "🌍", domain: "culture" },
  projet: { label: "Gestion de projet", color: "#d97706", color2: "#92400e", icon: "📅", domain: "entreprise" },
  management: { label: "Management & soft skills", color: "#c026d3", color2: "#86198f", icon: "🧑‍🤝‍🧑", domain: "entreprise" },
  finance: { label: "Finance d'entreprise", color: "#0891b2", color2: "#155e75", icon: "💰", domain: "entreprise" },
  rse: { label: "RSE & numérique responsable", color: "#65a30d", color2: "#3f6212", icon: "♻️", domain: "entreprise" },
};

export const familiesOf = (domain: CardDomain) => CARD_FAMILIES.filter((f) => FAMILY_META[f].domain === domain);

export const RARITY_META: Record<Rarity, { label: string; weight: number; recycle: number }> = {
  commune: { label: "Commune", weight: 70, recycle: 5 },
  rare: { label: "Rare", weight: 22, recycle: 20 },
  epique: { label: "Épique", weight: 7, recycle: 60 },
  legendaire: { label: "Légendaire", weight: 1, recycle: 200 },
};

export const STAT_LABELS: Record<StatKey, string> = { impact: "Impact", complexite: "Complexité", adoption: "Adoption", longevite: "Longévité" };

/** Récompense versée une seule fois, à la réussite du quiz de maîtrise d'une carte. */
export const MASTERY_REWARDS: Record<Rarity, { xp: number; coins: number }> = {
  commune: { xp: 10, coins: 5 },
  rare: { xp: 15, coins: 10 },
  epique: { xp: 25, coins: 20 },
  legendaire: { xp: 40, coins: 40 },
};

type Row = [id: string, name: string, family: CardFamily, rarity: Rarity, emoji: string, definition: string, tip: string, stats: [number, number, number, number]];

const ROWS: Row[] = [
  ["variable", "Variable", "code", "commune", "📦", "Un nom associé à une valeur en mémoire, que le programme peut lire et modifier.", "Un bon nom de variable vaut mieux qu'un commentaire.", [55, 10, 99, 95]],
  ["fonction", "Fonction", "code", "commune", "🔧", "Un bloc de code nommé et réutilisable qui reçoit des paramètres et renvoie un résultat.", "Une fonction, une responsabilité.", [70, 20, 99, 95]],
  ["boucle", "Boucle", "code", "commune", "🔁", "Une structure qui répète des instructions tant qu'une condition est vraie ou pour chaque élément d'une collection.", "Méfiez-vous des requêtes en base à l'intérieur d'une boucle.", [50, 15, 98, 95]],
  ["recursion", "Récursivité", "code", "rare", "🪆", "Une fonction qui s'appelle elle-même sur un sous-problème plus petit, jusqu'à un cas de base.", "Sans cas de base, c'est le dépassement de pile assuré.", [60, 65, 55, 90]],
  ["closure", "Closure", "code", "epique", "🎁", "Une fonction qui capture les variables de l'environnement où elle a été créée, même après sa sortie.", "Pratique pour l'encapsulation, piégeuse dans les boucles avec var.", [65, 75, 70, 70]],
  ["asynchrone", "Programmation asynchrone", "code", "legendaire", "⏳", "Un modèle où les opérations lentes (réseau, disque) ne bloquent pas l'exécution, via callbacks, promesses ou async/await.", "Toute promesse doit être attendue ou gérée explicitement.", [90, 80, 92, 75]],

  ["api-rest", "API REST", "archi", "commune", "🔌", "Un style d'architecture d'API fondé sur des ressources, les verbes HTTP et des échanges sans état.", "Bon code HTTP, bon contrat : vos consommateurs vous remercieront.", [80, 35, 95, 80]],
  ["microservices", "Microservices", "archi", "rare", "🧩", "Une architecture découpée en services autonomes, déployables indépendamment et alignés sur des domaines métier.", "On ne découpe pas pour la mode : on découpe là où le métier se découpe.", [80, 85, 75, 60]],
  ["hexagonale", "Architecture hexagonale", "archi", "rare", "⬡", "Le domaine métier au centre, isolé de l'extérieur par des ports (interfaces) et des adaptateurs.", "La base de données est un détail d'implémentation.", [75, 70, 55, 75]],
  ["event-driven", "Architecture événementielle", "archi", "epique", "📣", "Les composants communiquent en publiant et consommant des événements, sans se connaître directement.", "Pensez idempotence : un événement peut arriver deux fois.", [85, 80, 65, 75]],
  ["cap", "Théorème CAP", "archi", "epique", "🔺", "En cas de partition réseau, un système distribué doit choisir entre cohérence et disponibilité.", "Toute architecture distribuée fait ce compromis, explicitement ou non.", [70, 85, 50, 90]],
  ["ddd", "Domain-Driven Design", "archi", "legendaire", "🗺️", "Une approche qui aligne le modèle logiciel sur le métier : langage omniprésent, contextes délimités, agrégats.", "Le langage du code doit être celui des experts métier.", [90, 90, 55, 85]],

  ["https", "HTTPS", "securite", "commune", "🔒", "Le protocole HTTP sécurisé par TLS : chiffrement, intégrité et authentification du serveur.", "Pas d'exception, même en interne.", [90, 30, 99, 85]],
  ["hachage", "Hachage de mots de passe", "securite", "commune", "🧂", "Transformation irréversible d'un mot de passe avec un sel et un algorithme lent (bcrypt, Argon2).", "Jamais de MD5 ni de SHA-1 pour des mots de passe.", [85, 40, 85, 85]],
  ["injection-sql", "Injection SQL", "securite", "rare", "💉", "Une attaque qui détourne une requête construite par concaténation de données non maîtrisées.", "Requêtes paramétrées, toujours.", [90, 35, 60, 95]],
  ["xss", "Cross-Site Scripting", "securite", "rare", "🕷️", "L'injection de scripts exécutés dans le navigateur d'autres utilisateurs.", "Échappez les sorties et déployez une Content-Security-Policy.", [80, 45, 55, 90]],
  ["zero-trust", "Zero Trust", "securite", "epique", "🚫", "Un modèle où aucune requête n'est considérée comme fiable par défaut, même depuis le réseau interne.", "Vérifiez explicitement, accordez le moindre privilège, supposez la compromission.", [90, 75, 60, 75]],
  ["chiffrement-asym", "Cryptographie asymétrique", "securite", "legendaire", "🗝️", "Un couple de clés publique et privée : l'une chiffre ou vérifie, l'autre déchiffre ou signe.", "La clé privée ne quitte jamais son propriétaire.", [95, 90, 85, 95]],

  ["index", "Index", "data", "commune", "📇", "Une structure qui accélère les recherches sur une ou plusieurs colonnes, au prix d'écritures plus lentes.", "Indexez ce que vous filtrez souvent, mesurez avant et après.", [75, 40, 95, 95]],
  ["transaction", "Transaction ACID", "data", "commune", "🔐", "Un ensemble d'opérations atomique, cohérent, isolé et durable : tout ou rien.", "Débit et crédit dans la même transaction, toujours.", [90, 50, 95, 95]],
  ["jointure", "Jointure SQL", "data", "commune", "🔗", "L'assemblage de lignes de plusieurs tables selon une condition de correspondance.", "INNER pour l'intersection, LEFT pour garder tout le côté gauche.", [70, 35, 95, 95]],
  ["normalisation", "Normalisation", "data", "rare", "📐", "L'organisation des tables pour éliminer les redondances et les anomalies de mise à jour.", "Normalisez par défaut, dénormalisez en connaissance de cause.", [65, 60, 70, 95]],
  ["nosql", "Bases NoSQL", "data", "epique", "🍃", "Des bases non relationnelles (document, clé-valeur, colonne, graphe) taillées pour des besoins précis.", "Choisissez le modèle selon vos requêtes, pas selon la mode.", [75, 60, 75, 65]],
  ["event-sourcing", "Event Sourcing", "data", "legendaire", "📜", "Stocker la suite des événements plutôt que l'état courant, reconstruit par rejeu.", "Audit complet gratuit, mais complexité réelle : à réserver aux bons domaines.", [80, 95, 35, 70]],

  ["git", "Git", "ops", "commune", "🌿", "Le gestionnaire de versions distribué qui trace l'historique du code et permet le travail en branches.", "Des commits petits, atomiques et bien décrits.", [95, 45, 99, 85]],
  ["ci", "Intégration continue", "ops", "commune", "🔄", "Chaque changement est intégré, construit et testé automatiquement, plusieurs fois par jour.", "Un build cassé se répare avant tout le reste.", [90, 40, 95, 80]],
  ["conteneur", "Conteneur", "ops", "rare", "📦", "Un environnement d'exécution isolé et portable, construit à partir d'une image immuable.", "Une image, une version précise : jamais « latest » en production.", [90, 50, 95, 70]],
  ["kubernetes", "Kubernetes", "ops", "epique", "☸️", "L'orchestrateur qui déploie, redimensionne et maintient des conteneurs selon un état déclaré.", "Readiness, liveness, requests et limits : les quatre fondamentaux.", [90, 90, 85, 70]],
  ["iac", "Infrastructure as Code", "ops", "rare", "🏗️", "L'infrastructure décrite dans des fichiers versionnés, relus et appliqués automatiquement.", "Si ce n'est pas dans le code, ça n'existe pas.", [85, 60, 75, 75]],
  ["observabilite", "Observabilité", "ops", "legendaire", "🔭", "La capacité à comprendre l'état interne d'un système grâce aux logs, métriques et traces.", "On n'améliore que ce que l'on mesure.", [95, 75, 70, 80]],

  ["test-unitaire", "Test unitaire", "qualite", "commune", "✅", "Un test rapide et isolé qui vérifie le comportement d'une petite unité de code.", "Un test doit pouvoir échouer.", [80, 30, 95, 95]],
  ["revue-code", "Revue de code", "qualite", "commune", "👀", "La relecture d'un changement par un pair avant intégration, pour partager et fiabiliser.", "Commentez le code, jamais la personne.", [85, 40, 92, 95]],
  ["tdd", "Test-Driven Development", "qualite", "rare", "🔴", "Écrire le test d'abord, le faire passer avec le code minimal, puis refactorer.", "Rouge, vert, refactor : un rythme court et sûr.", [75, 60, 45, 85]],
  ["refactoring", "Refactoring", "qualite", "rare", "🧹", "Améliorer la structure du code sans changer son comportement observable.", "Pas de refactoring sans filet de tests.", [85, 55, 80, 95]],
  ["mutation", "Tests de mutation", "qualite", "epique", "🧬", "Introduire volontairement des défauts dans le code pour vérifier que les tests les détectent.", "Une couverture de 100 % ne prouve pas que vos tests vérifient quelque chose.", [65, 75, 25, 70]],
  ["clean-code", "Clean Code", "qualite", "legendaire", "✨", "Un ensemble de pratiques pour un code lisible : nommage, petites fonctions, responsabilités claires.", "Le code est lu bien plus souvent qu'il n'est écrit.", [90, 60, 85, 95]],

  ["user-story", "User Story", "methodes", "commune", "📝", "Un besoin formulé du point de vue de l'utilisateur : en tant que, je veux, afin de.", "Des critères d'acceptation testables, sinon ce n'est qu'une intention.", [80, 30, 95, 85]],
  ["sprint", "Sprint", "methodes", "commune", "🏃", "Un cycle court et fixe pendant lequel l'équipe livre un incrément potentiellement utilisable.", "Un sprint ne s'allonge pas : on réduit le périmètre.", [70, 25, 92, 80]],
  ["retro", "Rétrospective", "methodes", "rare", "🔍", "Un temps régulier où l'équipe inspecte sa façon de travailler et décide d'améliorations.", "Une rétro sans action, c'est une discussion de couloir.", [75, 35, 85, 85]],
  ["kanban", "Kanban", "methodes", "rare", "🗂️", "La visualisation du flux de travail et la limitation du travail en cours pour réduire les délais.", "Arrêtez de commencer, commencez à finir.", [75, 30, 85, 90]],
  ["dor-dod", "Definition of Ready & Done", "methodes", "epique", "🎯", "Des critères partagés pour démarrer une story (Ready) et la déclarer terminée (Done).", "La qualité se décide avant le sprint, pas après.", [80, 40, 75, 85]],
  ["devops-culture", "Culture DevOps", "methodes", "legendaire", "🤝", "Le rapprochement du développement et de l'exploitation : responsabilité partagée, automatisation, amélioration continue.", "Vous le construisez, vous le faites tourner.", [95, 70, 80, 80]],

  ["llm", "Grand modèle de langage", "ia", "rare", "🧠", "Un modèle entraîné sur de vastes corpus de texte pour prédire et générer du langage.", "Il prédit du texte plausible, pas nécessairement vrai : vérifiez.", [95, 90, 85, 40]],
  ["prompt", "Ingénierie de prompt", "ia", "commune", "💬", "L'art de formuler les instructions et le contexte pour obtenir une réponse utile d'un modèle.", "Rôle, contexte, format attendu, exemples : la recette de base.", [75, 35, 80, 45]],
  ["rag", "RAG", "ia", "epique", "📚", "Retrieval-Augmented Generation : le modèle s'appuie sur des documents récupérés pour répondre.", "La qualité des réponses dépend d'abord de la qualité de la recherche.", [90, 75, 70, 50]],
  ["hallucination", "Hallucination", "ia", "commune", "🌀", "Une réponse fausse produite avec aplomb par un modèle génératif.", "Exigez des sources et validez les faits critiques.", [70, 40, 90, 50]],
  ["guardrails", "Garde-fous IA", "ia", "rare", "🚧", "Les contrôles qui encadrent un système d'IA : filtrage des entrées, validation des sorties, budgets.", "Ne faites jamais confiance à une sortie de modèle sans la valider.", [85, 60, 60, 60]],
  ["embedding", "Embedding", "ia", "legendaire", "🧭", "Une représentation vectorielle d'un texte où la proximité géométrique reflète la proximité de sens.", "Base de la recherche sémantique et du RAG.", [85, 85, 65, 60]],

  // Développement — extensions
  ["immutabilite", "Immutabilité", "code", "commune", "🧊", "Le principe selon lequel une donnée n'est jamais modifiée après sa création : on produit une nouvelle valeur à la place.", "Moins d'états partagés, moins de bugs de concurrence.", [70, 40, 70, 90]],
  ["regex", "Expression régulière", "code", "rare", "🔣", "Un motif textuel compact qui décrit un ensemble de chaînes, utilisé pour rechercher, valider ou extraire du texte.", "Testez-la sur des cas limites et commentez-la : relue six mois plus tard, elle devient illisible.", [60, 70, 90, 95]],
  ["cache", "Cache", "archi", "commune", "⚡", "Une copie temporaire de données coûteuses à obtenir, conservée au plus près de ceux qui les lisent.", "Toute la difficulté est l'invalidation : définissez une durée de vie.", [85, 50, 95, 90]],
  ["cqrs", "CQRS", "archi", "epique", "🔀", "Command Query Responsibility Segregation : séparer le modèle qui modifie les données de celui qui les lit.", "Réservez-le aux domaines où lectures et écritures ont des besoins vraiment différents.", [80, 85, 40, 70]],
  ["oauth2", "OAuth 2.0", "securite", "rare", "🎫", "Un protocole de délégation d'autorisation : une application obtient un jeton d'accès limité sans connaître le mot de passe de l'utilisateur.", "Utilisez le flux Authorization Code avec PKCE pour les applications web et mobiles.", [90, 75, 90, 80]],
  ["owasp-top10", "OWASP Top 10", "securite", "commune", "🔟", "La liste de référence des dix catégories de risques de sécurité les plus critiques pour les applications web.", "Un point de départ pour les revues de code, pas une liste exhaustive.", [85, 40, 85, 75]],
  ["migration-schema", "Migration de schéma", "data", "rare", "🧱", "Un script versionné qui fait évoluer la structure d'une base de données de façon reproductible.", "Une migration déjà appliquée ne se modifie plus : on en écrit une nouvelle.", [75, 55, 85, 85]],
  ["streaming", "Streaming de données", "data", "epique", "🌊", "Le traitement continu d'événements au fil de leur arrivée, plutôt que par lots périodiques.", "Pensez idempotence : un même événement peut être livré deux fois.", [85, 80, 60, 70]],
  ["feature-flag", "Feature flag", "ops", "commune", "🚩", "Un interrupteur de configuration qui active ou désactive une fonctionnalité sans redéployer le code.", "Supprimez les flags devenus inutiles : ils deviennent vite de la dette.", [80, 30, 85, 70]],
  ["blue-green", "Déploiement blue/green", "ops", "rare", "🔵", "Deux environnements de production identiques : on bascule le trafic de l'ancien vers le nouveau d'un seul coup.", "Le retour arrière se résume à rebasculer le trafic.", [80, 60, 60, 80]],
  ["test-integration", "Test d'intégration", "qualite", "commune", "🔗", "Un test qui vérifie que plusieurs composants fonctionnent correctement ensemble (code, base, API…).", "Moins nombreux que les tests unitaires, mais indispensables aux frontières.", [80, 45, 85, 90]],
  ["dette-technique", "Dette technique", "qualite", "rare", "💸", "Le coût futur accumulé par des raccourcis de conception ou de code pris pour aller plus vite.", "Rendez-la visible et remboursez-la un peu à chaque itération.", [85, 50, 95, 99]],
  ["mvp", "MVP", "methodes", "commune", "🧪", "Minimum Viable Product : la plus petite version d'un produit permettant d'apprendre au contact de vrais utilisateurs.", "Minimum ne veut pas dire bâclé : il doit être utilisable.", [85, 30, 90, 85]],
  ["pi-planning", "PI Planning", "methodes", "epique", "🗓️", "L'événement SAFe où toutes les équipes d'un train planifient ensemble les objectifs de l'incrément suivant.", "Les dépendances entre équipes doivent ressortir pendant l'événement, pas après.", [80, 60, 55, 65]],
  ["agent-ia", "Agent IA", "ia", "epique", "🦾", "Un système où un modèle de langage planifie et enchaîne des actions en appelant des outils pour atteindre un objectif.", "Limitez ses permissions et journalisez chaque action.", [95, 90, 55, 50]],
  ["fine-tuning", "Fine-tuning", "ia", "rare", "🎛️", "Le réentraînement d'un modèle pré-entraîné sur un jeu de données spécifique pour adapter son comportement.", "Essayez d'abord le prompt et le RAG : c'est plus simple et moins coûteux.", [75, 85, 45, 55]],

  // Assurance — Épargne & retraite
  ["assurance-vie", "Assurance vie", "epargne", "commune", "🌳", "Un contrat d'épargne qui permet de faire fructifier un capital et de le transmettre à des bénéficiaires désignés.", "Elle n'est pas bloquée : des rachats partiels restent possibles à tout moment.", [90, 40, 95, 99]],
  ["fonds-euros", "Fonds en euros", "epargne", "commune", "🛟", "Un support d'assurance vie dont le capital est garanti par l'assureur et dont les intérêts sont acquis chaque année (effet cliquet).", "Sécurité contre rendement : il rapporte en général moins que les unités de compte.", [80, 30, 95, 90]],
  ["unites-de-compte", "Unités de compte", "epargne", "rare", "📉", "Des supports d'investissement (actions, obligations, immobilier…) dont la valeur fluctue : le capital n'est pas garanti.", "Le risque de perte en capital est supporté par l'épargnant, pas par l'assureur.", [80, 55, 80, 85]],
  ["per", "PER", "epargne", "rare", "🏖️", "Le Plan d'Épargne Retraite créé par la loi PACTE en 2019 : on épargne pour sa retraite avec des versements potentiellement déductibles.", "L'épargne est bloquée jusqu'à la retraite, sauf cas prévus comme l'achat de la résidence principale.", [85, 55, 75, 90]],
  ["clause-beneficiaire", "Clause bénéficiaire", "epargne", "epique", "✍️", "La mention du contrat d'assurance vie qui désigne qui recevra le capital au décès de l'assuré.", "Rédigez-la clairement et mettez-la à jour à chaque événement de vie.", [90, 50, 90, 99]],
  ["participation-benefices", "Participation aux bénéfices", "epargne", "legendaire", "🎁", "L'obligation pour l'assureur de redistribuer aux assurés une large part des bénéfices financiers et techniques réalisés sur les contrats.", "Elle peut être mise en réserve (provision pour participation aux bénéfices) puis redistribuée dans un délai de 8 ans.", [90, 80, 70, 95]],

  // Assurance — IARD & dommages
  ["franchise", "Franchise", "iard", "commune", "✂️", "La part d'un dommage qui reste à la charge de l'assuré après un sinistre.", "Une franchise plus élevée fait généralement baisser la cotisation.", [70, 25, 99, 95]],
  ["sinistre", "Sinistre", "iard", "commune", "💥", "La réalisation de l'événement couvert par le contrat, qui déclenche la garantie de l'assureur.", "Déclarez-le vite : en général 5 jours ouvrés, 2 jours en cas de vol.", [80, 30, 99, 99]],
  ["bonus-malus", "Bonus-malus", "iard", "rare", "🚗", "Le coefficient de réduction-majoration qui fait évoluer la prime auto selon les sinistres responsables.", "Chaque année sans sinistre responsable réduit le coefficient de 5 % ; un sinistre responsable l'augmente de 25 %.", [75, 45, 90, 90]],
  ["responsabilite-civile", "Responsabilité civile", "iard", "rare", "🤝", "La garantie qui couvre les dommages causés à autrui (tiers) par l'assuré.", "En auto, c'est la seule garantie obligatoire.", [90, 40, 99, 99]],
  ["catnat", "Catastrophe naturelle", "iard", "epique", "🌪️", "Le régime d'indemnisation des dommages causés par des événements naturels d'intensité anormale, reconnus par arrêté interministériel.", "Pas d'indemnisation au titre de ce régime sans publication de l'arrêté au Journal officiel.", [90, 65, 70, 95]],
  ["subrogation", "Subrogation", "iard", "legendaire", "🔄", "Le mécanisme par lequel l'assureur, après avoir indemnisé son assuré, se retourne contre le responsable pour récupérer les sommes versées.", "Les conventions entre assureurs (comme IRSA en auto) accélèrent ces recours.", [80, 80, 75, 95]],

  // Assurance — Prévoyance & santé
  ["prevoyance-contrat", "Prévoyance", "prevoyance", "commune", "☂️", "L'ensemble des garanties qui protègent contre les risques liés à la personne : décès, incapacité, invalidité, dépendance.", "Elle complète la Sécurité sociale, souvent insuffisante en cas d'arrêt long.", [90, 40, 85, 99]],
  ["tiers-payant", "Tiers payant", "prevoyance", "commune", "🧾", "Le dispositif qui dispense l'assuré d'avancer les frais de santé : le professionnel est payé directement par les organismes.", "Présentez votre carte de complémentaire santé à jour.", [75, 25, 95, 90]],
  ["contrat-responsable", "Contrat responsable", "prevoyance", "rare", "✅", "Un contrat de complémentaire santé qui respecte des planchers et plafonds de remboursement fixés par la réglementation, en échange d'avantages fiscaux et sociaux.", "La quasi-totalité des contrats santé du marché sont responsables.", [75, 55, 90, 85]],
  ["delai-carence", "Délai de carence", "prevoyance", "rare", "⏳", "La période après la souscription pendant laquelle une garantie n'est pas encore active.", "Ne pas confondre avec la franchise : ici c'est une durée, pas un montant.", [65, 35, 80, 90]],
  ["loi-lemoine", "Loi Lemoine", "prevoyance", "epique", "📜", "La loi de 2022 qui permet de résilier l'assurance emprunteur à tout moment et supprime le questionnaire de santé sous conditions.", "Pas de questionnaire santé si la part assurée est inférieure à 200 000 € par personne et le prêt remboursé avant 60 ans.", [90, 50, 85, 85]],
  ["convention-aeras", "Convention AERAS", "prevoyance", "legendaire", "🕊️", "La convention qui facilite l'accès à l'assurance et au crédit des personnes présentant un risque aggravé de santé.", "Elle instaure un droit à l'oubli : 5 ans après la fin du protocole thérapeutique pour un cancer ou une hépatite C.", [95, 70, 70, 95]],

  // Assurance — Technique & réglementation
  ["prime", "Prime", "actuariat", "commune", "💶", "La somme versée par l'assuré en échange de la garantie : la prime pure (coût du risque) plus des chargements (frais, marge).", "La prime pure se calcule à partir de la fréquence et du coût moyen des sinistres.", [85, 45, 99, 99]],
  ["mutualisation", "Mutualisation", "actuariat", "commune", "👥", "Le principe fondateur de l'assurance : les cotisations de tous paient les sinistres de quelques-uns.", "Elle repose sur la loi des grands nombres : plus le portefeuille est grand, plus la sinistralité est prévisible.", [95, 40, 99, 99]],
  ["provisions-techniques", "Provisions techniques", "actuariat", "rare", "🏦", "Les montants que l'assureur met de côté pour faire face à ses engagements futurs envers les assurés.", "Elles figurent au passif du bilan : c'est l'argent des assurés.", [85, 75, 80, 95]],
  ["reassurance", "Réassurance", "actuariat", "rare", "🔁", "L'assurance des assureurs : un réassureur prend en charge une partie des risques en échange d'une part de la prime.", "Quote-part : partage proportionnel ; excédent de sinistre : prise en charge au-delà d'un seuil.", [85, 75, 80, 95]],
  ["dda", "DDA", "actuariat", "epique", "🧑‍⚖️", "La Directive sur la Distribution d'Assurances : elle encadre la vente avec un devoir de conseil et l'obligation d'agir au mieux des intérêts du client.", "Les distributeurs doivent suivre au moins 15 heures de formation par an.", [85, 55, 85, 80]],
  ["solvabilite-2", "Solvabilité II", "actuariat", "legendaire", "🏛️", "Le cadre prudentiel européen des assureurs, organisé en trois piliers : exigences quantitatives, gouvernance et transparence.", "Le capital de solvabilité requis (SCR) doit couvrir une perte à 1 an avec 99,5 % de confiance ; l'ORSA en est l'auto-évaluation.", [95, 95, 80, 90]],

  // Banque — Crédit
  ["taeg", "TAEG", "credit", "commune", "🧮", "Le Taux Annuel Effectif Global : le coût total d'un crédit (intérêts, frais, assurance obligatoire…) exprimé en taux annuel.", "Comparez les offres de crédit sur le TAEG, pas sur le taux nominal.", [85, 45, 99, 95]],
  ["amortissement", "Tableau d'amortissement", "credit", "commune", "📋", "L'échéancier d'un prêt qui détaille pour chaque mensualité la part d'intérêts et la part de capital remboursé.", "Au début d'un prêt, les mensualités remboursent surtout des intérêts.", [70, 40, 95, 95]],
  ["taux-usure", "Taux d'usure", "credit", "rare", "🚫", "Le taux maximal légal qu'un TAEG ne peut pas dépasser, fixé par la Banque de France par catégorie de prêt.", "Un crédit dont le TAEG dépasse ce seuil ne peut pas être accordé.", [75, 45, 90, 90]],
  ["taux-endettement", "Taux d'endettement", "credit", "rare", "⚖️", "La part des revenus consacrée au remboursement des crédits.", "Pour l'immobilier, le HCSF recommande de ne pas dépasser 35 %, assurance comprise, sur 25 ans maximum.", [80, 40, 95, 85]],
  ["suretes", "Sûretés", "credit", "epique", "🔐", "Les garanties qui protègent le prêteur en cas de défaut : personnelles (caution) ou réelles (hypothèque, nantissement).", "La caution engage une personne ; l'hypothèque engage un bien.", [85, 65, 85, 99]],
  ["assurance-emprunteur", "Assurance emprunteur", "credit", "legendaire", "🛡️", "L'assurance qui prend en charge le remboursement du prêt en cas de décès, d'invalidité ou d'incapacité de l'emprunteur.", "Elle peut être changée à tout moment, à condition d'une équivalence de garanties.", [95, 60, 95, 95]],

  // Banque — Moyens de paiement
  ["virement-sepa", "Virement SEPA", "paiements", "commune", "💸", "Un virement en euros standardisé entre comptes de l'espace unique de paiement en euros.", "Il s'exécute en un jour ouvré maximum.", [80, 30, 99, 95]],
  ["iban", "IBAN", "paiements", "commune", "🔢", "L'identifiant international d'un compte bancaire, qui contient le code pays, une clé de contrôle et les coordonnées du compte.", "Sa clé de contrôle détecte la plupart des erreurs de saisie.", [70, 20, 99, 99]],
  ["virement-instantane", "Virement instantané", "paiements", "rare", "⚡", "Un virement SEPA crédité sur le compte du bénéficiaire en quelques secondes, 24 h/24 et 7 j/7.", "Depuis 2025, il ne peut pas coûter plus cher qu'un virement classique et le nom du bénéficiaire est vérifié.", [90, 55, 85, 85]],
  ["dsp2", "DSP2", "paiements", "rare", "📲", "La deuxième directive sur les services de paiement : elle ouvre l'accès aux comptes à des tiers et impose l'authentification forte.", "L'authentification forte combine au moins deux facteurs : connaissance, possession, inhérence.", [90, 70, 85, 80]],
  ["tokenisation", "Tokenisation", "paiements", "epique", "🪙", "Le remplacement d'un numéro de carte par un jeton sans valeur exploitable, utilisé lors des paiements.", "Une fuite de jetons est bien moins grave qu'une fuite de numéros de carte.", [85, 70, 75, 85]],
  ["pci-dss", "PCI DSS", "paiements", "legendaire", "💳", "Le standard de sécurité des données de cartes de paiement, obligatoire pour toute organisation qui les traite ou les stocke.", "Ne stockez jamais le cryptogramme visuel après l'autorisation.", [90, 80, 80, 90]],

  // Banque — Marchés & placements
  ["action", "Action", "marches", "commune", "📈", "Un titre de propriété représentant une part du capital d'une entreprise, qui peut donner droit à des dividendes.", "Potentiel de rendement élevé, mais risque de perte en capital.", [85, 40, 95, 99]],
  ["obligation", "Obligation", "marches", "commune", "📄", "Un titre de créance : l'investisseur prête de l'argent à un émetteur qui verse des intérêts puis rembourse à l'échéance.", "Quand les taux montent, le prix des obligations existantes baisse.", [80, 50, 90, 99]],
  ["diversification", "Diversification", "marches", "rare", "🧺", "Le fait de répartir ses placements sur plusieurs actifs, secteurs ou zones pour réduire le risque global.", "Ne mettez pas tous vos œufs dans le même panier.", [90, 35, 85, 99]],
  ["livret-a", "Livret A", "marches", "rare", "📗", "Un livret d'épargne réglementé, disponible à tout moment, dont les intérêts sont exonérés d'impôt et le taux fixé par les pouvoirs publics.", "Son plafond de versement est de 22 950 € pour un particulier.", [70, 15, 99, 99]],
  ["mif2", "MIF 2", "marches", "epique", "📏", "La directive européenne sur les marchés d'instruments financiers qui renforce la protection des investisseurs et la transparence.", "Avant de conseiller un placement, le test d'adéquation vérifie qu'il correspond au profil du client.", [85, 75, 80, 85]],
  ["interets-composes", "Intérêts composés", "marches", "legendaire", "❄️", "Le mécanisme par lequel les intérêts produits s'ajoutent au capital et génèrent à leur tour des intérêts.", "Règle de 72 : divisez 72 par le taux annuel pour estimer le nombre d'années pour doubler son capital.", [99, 40, 90, 99]],

  // Banque — Conformité & risques
  ["kyc", "KYC", "conformite", "commune", "🪪", "Know Your Customer : l'obligation d'identifier et de connaître ses clients avant et pendant la relation d'affaires.", "Les informations client doivent être mises à jour tout au long de la relation.", [85, 40, 95, 95]],
  ["secret-bancaire", "Secret bancaire", "conformite", "commune", "🤫", "L'obligation pour la banque et ses collaborateurs de ne pas divulguer les informations confidentielles de leurs clients.", "Il ne s'oppose pas à certaines autorités, comme l'administration fiscale ou la justice.", [80, 30, 90, 99]],
  ["lcb-ft", "LCB-FT", "conformite", "rare", "🕵️", "La lutte contre le blanchiment de capitaux et le financement du terrorisme : vigilance, détection et déclaration des opérations suspectes.", "Les soupçons se déclarent à Tracfin, sans jamais prévenir le client.", [95, 65, 90, 95]],
  ["rgpd", "RGPD", "conformite", "rare", "🔏", "Le règlement européen sur la protection des données personnelles : licéité, finalité, minimisation, droits des personnes.", "Ne collectez que les données strictement nécessaires à la finalité.", [90, 60, 95, 90]],
  ["dora", "DORA", "conformite", "epique", "🧯", "Le règlement européen sur la résilience opérationnelle numérique du secteur financier, applicable depuis le 17 janvier 2025.", "Les incidents TIC majeurs doivent être notifiés au superviseur dans des délais encadrés.", [90, 75, 75, 85]],
  ["bale-3", "Bâle III", "conformite", "legendaire", "🏦", "Les accords internationaux qui renforcent les exigences de fonds propres et de liquidité des banques.", "Ratio de liquidité à court terme (LCR) : tenir 30 jours de crise avec des actifs liquides de qualité.", [95, 95, 80, 95]],

  // Culture générale IT — Histoire de l'informatique
  ["machine-turing", "Machine de Turing", "histoire", "commune", "📼", "Le modèle théorique imaginé par Alan Turing en 1936 : un ruban, une tête de lecture et des règles, capable de représenter tout calcul mécanisable.", "Tout ce qu'un ordinateur moderne calcule, une machine de Turing peut le calculer, en théorie.", [90, 60, 70, 99]],
  ["loi-moore", "Loi de Moore", "histoire", "commune", "📈", "L'observation de Gordon Moore selon laquelle le nombre de transistors d'une puce double environ tous les deux ans.", "C'est une tendance industrielle, pas une loi physique : elle ralentit depuis les années 2010.", [85, 30, 90, 70]],
  ["ada-lovelace", "Ada Lovelace", "histoire", "rare", "👩‍🔬", "La mathématicienne qui publia en 1843 le premier algorithme destiné à être exécuté par une machine, la machine analytique de Babbage.", "Le langage Ada, utilisé dans l'aéronautique et la défense, porte son nom.", [85, 40, 60, 99]],
  ["arpanet", "ARPANET", "histoire", "rare", "🕸️", "Le réseau expérimental financé par l'agence américaine ARPA, mis en service en 1969, ancêtre direct d'Internet.", "Le premier message envoyé devait être « LOGIN » : le système a planté après les deux premières lettres.", [95, 55, 50, 99]],
  ["unix", "Unix", "histoire", "epique", "🐚", "Le système d'exploitation créé en 1969 aux Bell Labs par Ken Thompson et Dennis Ritchie, dont s'inspirent Linux, macOS et Android.", "Sa philosophie : des petits programmes qui font une seule chose bien et se combinent par des tubes.", [95, 65, 90, 99]],
  ["open-source", "Open source", "histoire", "legendaire", "🔓", "Un logiciel dont le code source est publié sous une licence qui autorise à l'étudier, le modifier et le redistribuer.", "Vérifiez la licence avant de réutiliser : MIT et Apache sont permissives, la GPL impose de redistribuer vos modifications sous la même licence.", [95, 40, 95, 99]],

  // Culture générale IT — Réseaux & Internet
  ["adresse-ip", "Adresse IP", "reseaux", "commune", "📍", "L'identifiant numérique d'une machine sur un réseau IP, en version 4 (32 bits) ou en version 6 (128 bits).", "Les adresses IPv4 publiques sont épuisées : IPv6 en offre environ 3,4 × 10³⁸.", [90, 30, 99, 95]],
  ["dns", "DNS", "reseaux", "commune", "📖", "Le Domain Name System : l'annuaire d'Internet qui traduit un nom de domaine en adresse IP.", "Quand « plus rien ne marche », vérifiez d'abord la résolution DNS.", [95, 45, 99, 95]],
  ["tcp-udp", "TCP et UDP", "reseaux", "rare", "📨", "Les deux grands protocoles de transport : TCP garantit l'ordre et la livraison des données, UDP privilégie la rapidité sans garantie.", "Visioconférence et jeux en ligne préfèrent UDP : mieux vaut une image perdue qu'une image en retard.", [85, 55, 95, 95]],
  ["modele-osi", "Modèle OSI", "reseaux", "rare", "🧅", "Le modèle de référence qui décrit les communications réseau en 7 couches, de la couche physique à la couche application.", "Dans l'ordre : physique, liaison, réseau, transport, session, présentation, application.", [70, 55, 80, 95]],
  ["vpn", "VPN", "reseaux", "epique", "🚇", "Un réseau privé virtuel : un tunnel chiffré qui relie un poste ou un site à un réseau distant à travers Internet.", "Un VPN protège le transport, pas le poste : l'appareil doit rester à jour.", [85, 60, 90, 85]],
  ["cdn", "CDN", "reseaux", "legendaire", "🛰️", "Un réseau de serveurs répartis dans le monde qui met en cache les contenus au plus près des utilisateurs.", "Il accélère l'affichage et absorbe les pics de trafic, y compris certaines attaques par déni de service.", [90, 60, 90, 85]],

  // Culture générale IT — Matériel & systèmes
  ["cpu", "Processeur (CPU)", "systemes", "commune", "🔲", "Le composant qui exécute les instructions des programmes, cadencé par une horloge et organisé en cœurs.", "Plus de cœurs n'accélère que les traitements capables de s'exécuter en parallèle.", [95, 50, 99, 95]],
  ["ram", "Mémoire vive (RAM)", "systemes", "commune", "🗃️", "La mémoire rapide et volatile où le processeur garde les programmes et les données en cours d'utilisation.", "Son contenu disparaît à l'extinction : ce qui doit durer va sur disque.", [85, 30, 99, 95]],
  ["systeme-exploitation", "Système d'exploitation", "systemes", "rare", "🖥️", "Le logiciel qui gère le matériel et offre aux programmes des services communs : processus, mémoire, fichiers, périphériques.", "Le noyau tourne en mode privilégié ; vos applications, non.", [95, 75, 99, 99]],
  ["virtualisation", "Virtualisation", "systemes", "rare", "🪞", "L'exécution de plusieurs machines virtuelles isolées sur un même serveur physique, grâce à un hyperviseur.", "Une machine virtuelle embarque tout un système d'exploitation ; un conteneur partage le noyau de l'hôte.", [90, 65, 90, 85]],
  ["binaire", "Système binaire", "systemes", "epique", "🔢", "La numération en base 2, avec seulement 0 et 1, utilisée par les ordinateurs pour représenter toutes les données.", "Un octet compte 8 bits et peut donc prendre 256 valeurs différentes.", [90, 35, 99, 99]],
  ["informatique-quantique", "Informatique quantique", "systemes", "legendaire", "⚛️", "Un calcul fondé sur des qubits qui exploitent superposition et intrication pour résoudre certains problèmes bien plus vite.", "Elle menace la cryptographie à clé publique actuelle : la cryptographie post-quantique s'y prépare déjà.", [95, 99, 15, 60]],

  // Culture générale IT — Web & numérique
  ["navigateur", "Navigateur web", "web", "commune", "🌐", "Le logiciel qui récupère les pages web, interprète HTML, CSS et JavaScript, puis les affiche à l'utilisateur.", "Ses outils de développement (touche F12) sont le meilleur allié du débogage front.", [90, 40, 99, 95]],
  ["cookie", "Cookie", "web", "commune", "🍪", "Un petit fichier déposé par un site dans le navigateur pour retenir une session, des préférences ou suivre la navigation.", "Les cookies non essentiels exigent le consentement préalable de l'utilisateur.", [80, 25, 99, 85]],
  ["html-css", "HTML et CSS", "web", "rare", "🎨", "Les deux langages fondateurs du web : HTML structure le contenu d'une page, CSS en définit la présentation.", "Une structure HTML sémantique améliore l'accessibilité et le référencement.", [90, 35, 99, 99]],
  ["cloud-computing", "Cloud computing", "web", "rare", "☁️", "La mise à disposition à la demande de ressources informatiques via Internet, en IaaS, PaaS ou SaaS.", "Vous payez à l'usage : éteignez ce qui ne sert pas.", [95, 55, 95, 85]],
  ["accessibilite", "Accessibilité numérique", "web", "epique", "♿", "Rendre les services numériques utilisables par tous, y compris par les personnes en situation de handicap.", "En France, le RGAA en fixe les critères : testez au clavier et avec un lecteur d'écran.", [90, 55, 60, 95]],
  ["world-wide-web", "World Wide Web", "web", "legendaire", "🌍", "Le système de documents hypertextes inventé par Tim Berners-Lee au CERN en 1989, fondé sur les URL, HTTP et HTML.", "Le web n'est pas Internet : c'est l'un des services qui fonctionnent sur Internet, comme la messagerie.", [99, 45, 99, 99]],

  // Entreprise & management — Gestion de projet
  ["raci", "Matrice RACI", "projet", "commune", "📑", "Un tableau qui précise pour chaque tâche qui la Réalise, qui l'Approuve, qui est Consulté et qui est Informé.", "Un seul approbateur par tâche : sinon, personne n'est vraiment responsable.", [75, 25, 85, 90]],
  ["jalon", "Jalon", "projet", "commune", "🏁", "Un point de passage clé d'un projet, daté, qui marque la fin d'une phase ou une décision importante.", "Un jalon a une durée nulle : c'est un événement, pas une tâche.", [70, 20, 95, 95]],
  ["gantt", "Diagramme de Gantt", "projet", "rare", "📅", "Une représentation des tâches d'un projet sur une échelle de temps, avec leurs durées et leurs dépendances.", "Le chemin critique est la suite de tâches dont tout retard décale la date de fin.", [75, 40, 90, 95]],
  ["triangle-projet", "Triangle projet", "projet", "rare", "🎚️", "L'équilibre entre périmètre, délai et coût : modifier l'un impacte forcément les autres, et la qualité au centre.", "Si le délai est fixe, négociez le périmètre plutôt que la qualité.", [80, 35, 85, 95]],
  ["okr", "OKR", "projet", "epique", "🥅", "Objectives and Key Results : des objectifs ambitieux et qualitatifs, associés à quelques résultats clés mesurables.", "Visez environ 70 % d'atteinte : un OKR atteint à 100 % manquait sans doute d'ambition.", [85, 45, 70, 75]],
  ["risques-projet", "Gestion des risques projet", "projet", "legendaire", "🎲", "Identifier, évaluer (probabilité × impact) et traiter les événements incertains qui menacent les objectifs d'un projet.", "Chaque risque a un propriétaire et une réponse : éviter, réduire, transférer ou accepter.", [95, 60, 75, 95]],

  // Entreprise & management — Management & soft skills
  ["feedback", "Feedback constructif", "management", "commune", "🗣️", "Un retour factuel et bienveillant sur un comportement observé, pour aider une personne à progresser.", "Parlez de faits observables, pas de la personnalité, et proposez une piste concrète.", [85, 30, 90, 95]],
  ["ecoute-active", "Écoute active", "management", "commune", "👂", "Une technique de communication qui consiste à écouter sans juger, reformuler et questionner pour bien comprendre l'autre.", "Reformulez avant de répondre : « Si je comprends bien, tu… »", [80, 25, 85, 99]],
  ["delegation", "Délégation", "management", "rare", "🤲", "Confier à un collaborateur la responsabilité d'une mission, avec l'autonomie et les moyens de la mener à bien.", "Déléguez le résultat attendu, pas la méthode, et restez disponible.", [85, 40, 80, 95]],
  ["intelligence-emotionnelle", "Intelligence émotionnelle", "management", "rare", "💗", "La capacité à identifier, comprendre et réguler ses propres émotions et celles des autres.", "Nommer une émotion aide déjà à la réguler.", [85, 55, 70, 95]],
  ["management-situationnel", "Management situationnel", "management", "epique", "🧑‍🏫", "Le modèle de Hersey et Blanchard : adapter son style (diriger, persuader, participer, déléguer) à l'autonomie de chaque collaborateur.", "Un même collaborateur peut être autonome sur un sujet et débutant sur un autre.", [85, 60, 65, 90]],
  ["securite-psychologique", "Sécurité psychologique", "management", "legendaire", "🫂", "Le climat d'équipe où chacun peut poser une question, signaler une erreur ou proposer une idée sans crainte d'être sanctionné.", "Le projet Aristotle de Google l'a identifiée comme le premier facteur d'efficacité des équipes.", [99, 55, 60, 95]],

  // Entreprise & management — Finance d'entreprise
  ["bilan", "Bilan comptable", "finance", "commune", "📒", "La photographie du patrimoine d'une entreprise à une date donnée : ce qu'elle possède (actif) et ce qu'elle doit (passif).", "L'actif est toujours égal au passif, capitaux propres compris.", [85, 40, 95, 99]],
  ["compte-resultat", "Compte de résultat", "finance", "commune", "🧾", "Le document qui récapitule les produits et les charges d'un exercice et en déduit le bénéfice ou la perte.", "Le bilan est une photo, le compte de résultat est le film de l'année.", [85, 40, 95, 99]],
  ["roi", "ROI", "finance", "rare", "💹", "Le retour sur investissement : le gain obtenu rapporté au montant investi, exprimé en pourcentage.", "Intégrez tous les coûts, maintenance et formation comprises, sinon le ROI sera trop flatteur.", [90, 35, 90, 95]],
  ["capex-opex", "CAPEX et OPEX", "finance", "rare", "🏭", "Les dépenses d'investissement (CAPEX), immobilisées et amorties, et les dépenses d'exploitation (OPEX), consommées dans l'année.", "Passer au cloud transforme souvent du CAPEX (serveurs) en OPEX (abonnement).", [80, 50, 85, 90]],
  ["bfr", "Besoin en fonds de roulement", "finance", "epique", "💧", "Le montant nécessaire pour financer le décalage entre les paiements aux fournisseurs et les encaissements des clients.", "Raccourcir les délais de paiement des clients réduit le BFR et soulage la trésorerie.", [85, 65, 80, 95]],
  ["ebitda", "EBITDA", "finance", "legendaire", "💎", "Le résultat d'exploitation avant intérêts, impôts, dépréciations et amortissements, proche de l'excédent brut d'exploitation.", "Il mesure la performance opérationnelle mais ignore investissements et dette : ne le lisez jamais seul.", [90, 60, 85, 90]],

  // Entreprise & management — RSE & numérique responsable
  ["rse-entreprise", "RSE", "rse", "commune", "🌎", "La Responsabilité Sociétale des Entreprises : intégrer volontairement les enjeux sociaux et environnementaux à son activité.", "La RSE se prouve par des indicateurs, pas par des slogans.", [85, 40, 85, 90]],
  ["green-it", "Green IT", "rse", "commune", "♻️", "La démarche qui vise à réduire l'empreinte environnementale du numérique, du matériel jusqu'aux usages.", "La fabrication des terminaux pèse la majorité de l'empreinte du numérique : prolongez leur durée de vie.", [85, 40, 65, 85]],
  ["ecoconception", "Écoconception numérique", "rse", "rare", "🪶", "Concevoir un service numérique en limitant dès le départ les ressources consommées : fonctionnalités utiles, pages légères, données sobres.", "La fonctionnalité la plus sobre est celle qu'on ne développe pas.", [80, 55, 55, 85]],
  ["bilan-carbone", "Bilan carbone", "rse", "rare", "👣", "La mesure des émissions de gaz à effet de serre d'une organisation, réparties en trois scopes : directes, énergie, chaîne de valeur.", "Le scope 3 (achats, usages, déplacements) représente souvent la majorité des émissions.", [85, 60, 70, 90]],
  ["csrd", "CSRD", "rse", "epique", "📘", "La directive européenne sur le reporting de durabilité, qui impose aux grandes entreprises de publier des informations ESG selon les normes ESRS.", "Elle repose sur la double matérialité : l'impact de l'entreprise sur le monde et celui du monde sur l'entreprise.", [90, 85, 70, 85]],
  ["finance-durable", "Finance durable", "rse", "legendaire", "🌻", "L'intégration de critères environnementaux, sociaux et de gouvernance (ESG) dans les décisions d'investissement et de financement.", "La taxonomie européenne définit quelles activités peuvent être qualifiées de durables sur le plan environnemental.", [90, 75, 75, 90]],
  ["sobriete-numerique", "Sobriété numérique", "rse", "commune", "🍃", "Le fait de questionner le besoin avant de consommer du numérique : moins d'équipements, moins de données, des usages choisis.", "Une visio sans caméra quand elle n'est pas utile, c'est déjà de la sobriété.", [70, 25, 55, 85]],
  ["devoir-vigilance", "Devoir de vigilance", "rse", "rare", "🔎", "L'obligation pour les grandes entreprises d'identifier et de prévenir les atteintes aux droits humains et à l'environnement dans leur chaîne de sous-traitance.", "Le plan de vigilance couvre aussi les fournisseurs, pas seulement l'entreprise elle-même.", [80, 65, 55, 85]],

  // Extensions — Développement
  ["generiques", "Types génériques", "code", "rare", "🧬", "Des types paramétrés qui permettent d'écrire un code réutilisable tout en conservant la vérification de types, comme List<T>.", "Un générique bien nommé (TItem, TKey) se lit comme de la documentation.", [70, 60, 85, 85]],
  ["load-balancer", "Répartiteur de charge", "archi", "commune", "⚖️", "Un composant qui distribue les requêtes entrantes entre plusieurs instances d'un service pour absorber la charge et tolérer les pannes.", "Sans health check, le répartiteur envoie du trafic vers des instances mortes.", [80, 40, 90, 85]],
  ["mfa", "Authentification multifacteur", "securite", "commune", "📲", "Exiger au moins deux preuves d'identité de nature différente : ce que je sais, ce que je possède, ce que je suis.", "Un mot de passe volé ne suffit plus quand un second facteur est exigé.", [90, 30, 85, 90]],
  ["data-lake", "Data lake", "data", "rare", "🏞️", "Un espace de stockage centralisé qui conserve des données brutes de toutes natures, structurées ou non, pour des analyses futures.", "Sans catalogue ni gouvernance, le data lake devient un data swamp.", [75, 55, 75, 75]],
  ["serverless", "Serverless", "ops", "rare", "⚡", "Un modèle cloud où l'on déploie des fonctions exécutées à la demande, sans gérer de serveurs, facturées à l'usage.", "Surveillez les démarrages à froid sur les parcours sensibles à la latence.", [75, 50, 70, 70]],
  ["test-e2e", "Test de bout en bout", "qualite", "rare", "🎬", "Un test qui pilote l'application comme un utilisateur réel, de l'interface jusqu'aux systèmes en aval.", "Gardez-les peu nombreux et ciblés sur les parcours critiques : ils sont lents et fragiles.", [75, 55, 75, 80]],
  ["daily-meeting", "Daily scrum", "methodes", "commune", "☕", "Un point quotidien de 15 minutes où l'équipe synchronise ses actions vers l'objectif de sprint et fait remonter les obstacles.", "Ce n'est pas un reporting au manager : l'équipe se parle à elle-même.", [60, 15, 95, 85]],
  ["ia-act", "AI Act", "ia", "epique", "🇪🇺", "Le règlement européen qui encadre l'intelligence artificielle selon une approche par niveau de risque, de minimal à inacceptable.", "Les systèmes d'IA à haut risque exigent documentation, supervision humaine et gestion des risques.", [90, 75, 65, 90]],

  // Extensions — Assurance
  ["rachat", "Rachat", "epargne", "rare", "💸", "Le retrait de tout ou partie de l'épargne d'un contrat d'assurance vie avant son terme, partiel ou total.", "Seule la part de gains comprise dans le rachat est fiscalisée, pas le capital versé.", [80, 45, 80, 90]],
  ["arbitrage", "Arbitrage", "epargne", "commune", "🔀", "Le transfert de tout ou partie de l'épargne d'un support à un autre au sein d'un même contrat d'assurance vie.", "Un arbitrage ne fait pas perdre l'antériorité fiscale du contrat.", [70, 30, 75, 85]],
  ["indemnisation", "Indemnisation", "iard", "commune", "🧾", "Le versement par l'assureur de la somme due à l'assuré ou à la victime après un sinistre couvert par le contrat.", "Une déclaration complète et rapide accélère toujours l'indemnisation.", [85, 30, 90, 90]],
  ["expertise-sinistre", "Expertise sinistre", "iard", "rare", "🔍", "L'intervention d'un expert mandaté pour évaluer les causes, les circonstances et le montant des dommages d'un sinistre.", "L'assuré peut se faire assister de son propre expert en cas de désaccord.", [75, 55, 70, 90]],
  ["garantie-incapacite", "Garantie incapacité", "prevoyance", "commune", "🛌", "La garantie qui verse des indemnités journalières lorsque l'assuré ne peut temporairement plus exercer son activité professionnelle.", "Vérifiez la franchise en jours : elle détermine quand commence l'indemnisation.", [80, 40, 80, 90]],
  ["rente-education", "Rente éducation", "prevoyance", "rare", "🎓", "Une rente versée aux enfants à charge en cas de décès ou d'invalidité du parent assuré, pour financer leurs études.", "Elle est souvent prévue jusqu'aux 25 ans de l'enfant s'il poursuit des études.", [80, 45, 60, 90]],
  ["sinistralite", "Sinistralité", "actuariat", "commune", "📉", "Le rapport entre le coût des sinistres et les primes encaissées sur un portefeuille, appelé aussi ratio S/P.", "Un S/P au-dessus de 100 % signifie que le portefeuille coûte plus qu'il ne rapporte.", [85, 50, 80, 90]],
  ["table-mortalite", "Table de mortalité", "actuariat", "rare", "📋", "Un tableau statistique qui donne, pour chaque âge, la probabilité de décès, utilisé pour tarifer les risques liés à la durée de vie.", "Les tables évoluent avec l'espérance de vie : une rente se calcule sur des tables prospectives.", [75, 70, 60, 95]],

  // Extensions — Banque
  ["remboursement-anticipe", "Remboursement anticipé", "credit", "commune", "⏩", "Le fait de rembourser tout ou partie d'un crédit avant l'échéance prévue, qui peut donner lieu à des indemnités.", "Les indemnités de remboursement anticipé sont plafonnées par la loi pour les crédits immobiliers.", [70, 35, 75, 90]],
  ["scoring-credit", "Scoring crédit", "credit", "rare", "🎯", "Une note calculée à partir des caractéristiques d'un emprunteur pour estimer sa probabilité de défaut et guider la décision d'octroi.", "Un score s'explique : le client a le droit de comprendre une décision automatisée.", [85, 70, 85, 85]],
  ["carte-bancaire", "Carte bancaire", "paiements", "commune", "💳", "Un moyen de paiement qui permet de régler des achats et de retirer des espèces, adossé à un compte bancaire.", "Le paiement sans contact reste plafonné par transaction et en cumul.", [85, 25, 99, 90]],
  ["prelevement-sepa", "Prélèvement SEPA", "paiements", "rare", "🔄", "Un paiement initié par le créancier sur le compte du débiteur, grâce à un mandat signé par ce dernier.", "Un prélèvement autorisé peut être contesté pendant 8 semaines sans justification.", [75, 40, 90, 90]],
  ["etf", "ETF", "marches", "rare", "🧺", "Un fonds indiciel coté en bourse qui réplique la performance d'un indice, avec des frais généralement réduits.", "Un ETF diversifié est souvent la porte d'entrée la plus simple vers les marchés.", [80, 40, 85, 85]],
  ["volatilite", "Volatilité", "marches", "commune", "🎢", "L'amplitude des variations du prix d'un actif sur une période, utilisée comme mesure du risque.", "Une forte volatilité n'est pas une perte : c'est une incertitude sur le chemin.", [70, 55, 80, 95]],
  ["ppe", "Personne politiquement exposée", "conformite", "rare", "🏛️", "Une personne exerçant ou ayant exercé une fonction publique importante, soumise à des mesures de vigilance renforcées.", "La vigilance s'étend aussi aux membres de la famille et aux proches associés.", [75, 55, 60, 90]],
  ["controle-interne", "Contrôle interne", "conformite", "commune", "✅", "L'ensemble des dispositifs qui garantissent la maîtrise des activités et des risques : contrôles permanents et périodiques.", "Trois lignes de défense : les opérationnels, les fonctions de contrôle, l'audit interne.", [80, 50, 85, 95]],

  // Extensions — Culture générale IT
  ["grace-hopper", "Grace Hopper", "histoire", "rare", "🐛", "Pionnière de la programmation, elle a conçu l'un des premiers compilateurs et inspiré le langage COBOL.", "On lui attribue la popularisation du mot « bug » après la découverte d'un insecte dans un relais.", [85, 50, 60, 95]],
  ["eniac", "ENIAC", "histoire", "commune", "🏭", "L'un des premiers ordinateurs électroniques généralistes, mis en service en 1945, pesant près de 30 tonnes.", "Il était programmé en recâblant des panneaux, par une équipe de six programmeuses.", [80, 40, 30, 95]],
  ["http-protocole", "Protocole HTTP", "reseaux", "commune", "📨", "Le protocole de requête-réponse du Web : un client envoie une méthode et une URL, le serveur répond avec un code de statut.", "2xx succès, 3xx redirection, 4xx erreur client, 5xx erreur serveur.", [90, 30, 99, 90]],
  ["wifi", "Wi-Fi", "reseaux", "rare", "📶", "La famille de normes de réseau local sans fil IEEE 802.11 qui relie les appareils par ondes radio.", "Sur un réseau public, un VPN protège vos échanges.", [85, 45, 99, 85]],
  ["gpu", "GPU", "systemes", "rare", "🎮", "Un processeur massivement parallèle, conçu pour le graphisme et devenu central pour le calcul scientifique et l'IA.", "Un CPU a quelques cœurs puissants, un GPU des milliers de cœurs simples.", [90, 60, 85, 85]],
  ["ssd", "SSD", "systemes", "commune", "💾", "Un support de stockage à mémoire flash, sans pièce mécanique, bien plus rapide qu'un disque dur classique.", "Le SSD a un nombre d'écritures limité : la sauvegarde reste indispensable.", [75, 30, 95, 85]],
  ["seo", "Référencement naturel", "web", "rare", "🔝", "L'ensemble des techniques qui améliorent la visibilité d'un site dans les résultats non payants des moteurs de recherche.", "Un site rapide, accessible et bien structuré est déjà mieux référencé.", [75, 50, 85, 85]],
  ["pwa", "Progressive Web App", "web", "epique", "📱", "Une application web installable, capable de fonctionner hors ligne et d'envoyer des notifications, grâce aux service workers.", "Une PWA évite le passage par un store tout en offrant une expérience proche du natif.", [75, 60, 60, 75]],

  // Extensions — Entreprise
  ["chemin-critique", "Chemin critique", "projet", "rare", "🛤️", "La suite de tâches dépendantes la plus longue d'un projet : tout retard sur l'une d'elles retarde la date de fin.", "Concentrez votre vigilance sur le chemin critique, pas sur toutes les tâches.", [80, 60, 70, 90]],
  ["kick-off", "Réunion de lancement", "projet", "commune", "🚦", "La réunion qui démarre officiellement un projet : objectifs, périmètre, rôles, planning et règles de fonctionnement.", "Un kick-off réussi se termine avec des rôles clairs pour chacun.", [70, 20, 90, 90]],
  ["one-to-one", "Entretien individuel régulier", "management", "rare", "🤝", "Un échange régulier entre un manager et un collaborateur, centré sur ses besoins, sa progression et ses blocages.", "C'est le rendez-vous du collaborateur : laissez-lui l'ordre du jour.", [80, 35, 75, 90]],
  ["gestion-conflit", "Gestion des conflits", "management", "commune", "🕊️", "L'art de traiter un désaccord en séparant les faits des émotions pour trouver une issue acceptable par chacun.", "Parlez des faits et des besoins, jamais des personnes.", [80, 50, 70, 95]],
  ["tresorerie", "Trésorerie", "finance", "commune", "🏦", "L'argent immédiatement disponible pour une entreprise : la différence entre ses encaissements et ses décaissements.", "Une entreprise rentable peut faire faillite faute de trésorerie.", [90, 40, 90, 95]],
  ["seuil-rentabilite", "Seuil de rentabilité", "finance", "rare", "📐", "Le niveau de chiffre d'affaires à partir duquel l'entreprise couvre l'ensemble de ses charges et commence à dégager un bénéfice.", "Il se calcule en divisant les charges fixes par le taux de marge sur coûts variables.", [80, 55, 75, 95]],
];

export const CARDS: ConceptCard[] = ROWS.map(([id, name, family, rarity, emoji, definition, tip, s]) => ({
  id,
  name,
  family,
  rarity,
  emoji,
  definition,
  tip,
  stats: { impact: s[0], complexite: s[1], adoption: s[2], longevite: s[3] },
}));

export const CARDS_BY_ID = new Map(CARDS.map((c) => [c.id, c]));

/** Tirage pondéré par rareté ; `minRarity` garantit une carte d'au moins ce niveau. */
export function drawCard(random: () => number = Math.random, minRarity: Rarity = "commune"): ConceptCard {
  const allowed = RARITIES.slice(RARITIES.indexOf(minRarity));
  const total = allowed.reduce((s, r) => s + RARITY_META[r].weight, 0);
  let roll = random() * total;
  let rarity: Rarity = allowed[0];
  for (const r of allowed) {
    roll -= RARITY_META[r].weight;
    if (roll <= 0) {
      rarity = r;
      break;
    }
  }
  const pool = CARDS.filter((c) => c.rarity === rarity);
  return pool[Math.floor(random() * pool.length)];
}

export function drawPack(size: number, random: () => number = Math.random, guaranteed: Rarity = "rare"): ConceptCard[] {
  const cards = Array.from({ length: size - 1 }, () => drawCard(random));
  cards.push(drawCard(random, guaranteed));
  return cards;
}
