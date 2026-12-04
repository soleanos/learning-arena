import { z } from "zod";
import { CATEGORY_META, QUESTION_CATEGORIES, type QuestionCategory } from "./meta";

export { CATEGORY_META, QUESTION_CATEGORIES, type QuestionCategory };
export const QuestionCategorySchema = z.enum(QUESTION_CATEGORIES);

export const ArenaQuestionBaseSchema = z.object({
  id: z.string().trim().min(1).max(60),
  category: QuestionCategorySchema,
  difficulty: z.number().int().min(1).max(3).catch(2),
  question: z.string().trim().min(8).max(400),
  options: z.array(z.string().trim().min(1).max(200)).length(4),
  answer: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(10).max(600),
});

export const ArenaQuestionSchema = ArenaQuestionBaseSchema.refine((q) => new Set(q.options.map((o) => o.toLowerCase())).size === 4, { message: "Options en double" });
export type ArenaQuestion = z.infer<typeof ArenaQuestionBaseSchema>;

/** Question sans la réponse, telle qu'envoyée au client avant validation. */
export type PublicQuestion = Omit<ArenaQuestion, "answer" | "explanation">;

type Raw = [question: string, correct: string, wrong: [string, string, string], explanation: string, difficulty: 1 | 2 | 3];

const RAW: Record<QuestionCategory, Raw[]> = {
  code: [
    ["Que renvoie `typeof null` en JavaScript ?", '"object"', ['"null"', '"undefined"', '"number"'], "C'est un héritage historique du langage : `typeof null` vaut \"object\". Pour tester null, on écrit `value === null`.", 2],
    ["En Java, quelle méthode faut-il redéfinir en même temps que `equals` pour qu'une `HashMap` fonctionne correctement ?", "hashCode()", ["toString()", "compareTo()", "clone()"], "Deux objets égaux au sens d'`equals` doivent avoir le même `hashCode`, sinon la HashMap ne les retrouve pas.", 2],
    ["En Python, que vaut `0.1 + 0.2 == 0.3` ?", "False", ["True", "Une erreur de syntaxe", "None"], "Les flottants binaires ne représentent pas exactement 0,1 et 0,2 : la somme vaut 0.30000000000000004. Pour l'argent, on utilise Decimal.", 1],
    ["Quelle est la complexité moyenne d'une recherche dans une table de hachage ?", "O(1)", ["O(log n)", "O(n)", "O(n log n)"], "En moyenne, le hachage donne un accès en temps constant ; le pire cas (collisions massives) peut dégrader en O(n).", 2],
    ["Que recommande le principe DRY ?", "Ne pas dupliquer une même connaissance dans le code", ["Documenter chaque fonction", "Écrire les tests avant le code", "Préférer les boucles à la récursion"], "« Don't Repeat Yourself » : chaque connaissance doit avoir une représentation unique, sinon les évolutions divergent.", 1],
    ["En JavaScript, quelle est la différence entre `==` et `===` ?", "`===` compare sans conversion implicite de type", ["`==` est plus rapide", "`===` ne compare que des objets", "Il n'y a aucune différence"], "`==` convertit les types avant de comparer (`'1' == 1` est vrai) ; `===` exige le même type et la même valeur.", 1],
    ["Qu'est-ce qu'une fonction pure ?", "Une fonction sans effet de bord dont le résultat ne dépend que de ses arguments", ["Une fonction sans paramètre", "Une fonction définie dans un seul fichier", "Une fonction qui ne lève jamais d'exception"], "Une fonction pure est prévisible et facile à tester : mêmes entrées, même sortie, aucun effet extérieur.", 1],
    ["En Java, que compare `==` entre deux objets `String` ?", "Leurs références, pas leur contenu", ["Leur contenu caractère par caractère", "Leur longueur", "Rien : c'est une erreur de compilation"], "Pour comparer le contenu, on utilise `equals` (ou `Objects.equals`).", 1],
    ["Quelle structure de données suit le principe LIFO (dernier entré, premier sorti) ?", "La pile", ["La file", "Le tas binaire", "La table de hachage"], "La pile (stack) empile et dépile par le sommet ; la file (queue) est FIFO.", 1],
    ["En TypeScript, quel est l'intérêt du type `unknown` par rapport à `any` ?", "Il oblige à vérifier le type avant toute utilisation", ["Il désactive le typage", "Il représente uniquement null", "Il est réservé aux promesses"], "`unknown` est l'équivalent sûr de `any` : le compilateur impose un rétrécissement de type avant usage.", 2],
    ["Que renvoie `[1, 2, 3].map((x) => x * 2)` en JavaScript ?", "[2, 4, 6]", ["[1, 2, 3, 1, 2, 3]", "12", "[1, 4, 9]"], "`map` applique la fonction à chaque élément et renvoie un nouveau tableau de même taille.", 1],
    ["Qu'est-ce qu'une condition de course (race condition) ?", "Un résultat qui dépend de l'ordre non maîtrisé d'exécution de traitements concurrents", ["Une boucle infinie", "Un dépassement de pile", "Une fuite mémoire"], "Sans synchronisation, deux threads qui lisent puis écrivent la même donnée peuvent perdre des mises à jour.", 2],
  ],
  archi: [
    ["Que garantit une opération d'API idempotente ?", "La rejouer plusieurs fois produit le même effet qu'une seule exécution", ["Elle répond en moins de 100 ms", "Elle ne modifie jamais de données", "Elle est accessible sans authentification"], "L'idempotence rend les relances sûres (réseau instable, timeouts). On la garantit souvent avec une clé d'idempotence.", 2],
    ["Selon le théorème CAP, en cas de partition réseau, un système distribué doit arbitrer entre…", "Cohérence et disponibilité", ["Performance et sécurité", "Latence et débit", "Scalabilité et coût"], "Pendant une partition, on ne peut garantir à la fois la cohérence forte et la disponibilité de tous les nœuds.", 2],
    ["Quel est l'intérêt principal du pattern Outbox transactionnel ?", "Publier un événement de façon fiable dans la même transaction que la mise à jour métier", ["Accélérer les requêtes SQL", "Chiffrer les messages", "Se passer d'un broker de messages"], "L'événement est écrit dans une table de la même transaction, puis relayé : ni perte, ni événement fantôme.", 3],
    ["Quel code HTTP renvoyer lorsqu'une ressource a été créée ?", "201 Created", ["200 OK", "204 No Content", "302 Found"], "201 indique une création, idéalement avec l'en-tête Location pointant vers la nouvelle ressource.", 1],
    ["Que signifie le « S » de SOLID ?", "Principe de responsabilité unique", ["Principe de sécurité", "Principe de simplicité", "Principe de substitution"], "Single Responsibility : une classe ne doit avoir qu'une seule raison de changer. La substitution est le « L » (Liskov).", 1],
    ["Qu'est-ce qu'un circuit breaker dans une architecture de services ?", "Un mécanisme qui coupe temporairement les appels vers un service défaillant", ["Un pare-feu applicatif", "Un équilibreur de charge", "Un outil de migration de base"], "Il évite l'effet domino : après trop d'échecs, les appels échouent vite pendant un délai, le temps que le service récupère.", 2],
    ["Dans une architecture hexagonale, que sont les « ports » ?", "Les interfaces par lesquelles le domaine communique avec l'extérieur", ["Les ports réseau exposés par le conteneur", "Les classes utilitaires partagées", "Les tables de la base de données"], "Le domaine définit des ports (interfaces) ; les adaptateurs (REST, base, messagerie) les implémentent.", 2],
    ["Quel est l'avantage principal d'une architecture orientée événements ?", "Découpler les producteurs des consommateurs", ["Garantir des réponses synchrones", "Supprimer toute latence", "Éviter toute duplication de données"], "Le producteur publie sans connaître les consommateurs, qui peuvent évoluer ou s'ajouter indépendamment.", 2],
    ["Qu'est-ce qu'un ADR (Architecture Decision Record) ?", "Un document court qui trace une décision d'architecture, son contexte et ses conséquences", ["Un diagramme de déploiement", "Un outil d'analyse statique", "Un rapport d'audit de sécurité"], "Les ADR gardent la mémoire du « pourquoi » des choix, précieuse pour les nouveaux arrivants.", 1],
    ["Pourquoi éviter un « God object » ?", "Il concentre trop de responsabilités et devient difficile à faire évoluer", ["Il consomme trop de mémoire", "Il est interdit par les compilateurs", "Il ralentit le réseau"], "Un objet qui sait et fait tout crée un couplage fort et des modifications risquées.", 1],
    ["Quel pattern reconstruit l'état d'une entité à partir de l'historique de ses changements ?", "L'event sourcing", ["Le singleton", "L'adaptateur", "La méthode patron (template method)"], "On stocke les événements plutôt que l'état courant ; l'état est recalculé par rejeu.", 3],
    ["En REST, quelle méthode HTTP est à la fois sûre et idempotente ?", "GET", ["POST", "PATCH", "CONNECT"], "GET ne doit pas modifier l'état du serveur (sûre) et peut être rejouée sans effet supplémentaire (idempotente).", 2],
  ],
  data: [
    ["Quelle clause SQL filtre les groupes produits par un GROUP BY ?", "HAVING", ["WHERE", "ORDER BY", "LIMIT"], "WHERE filtre les lignes avant le regroupement, HAVING filtre les groupes après agrégation.", 1],
    ["Que garantit le « I » d'ACID ?", "L'isolation : les transactions concurrentes ne se perturbent pas", ["L'intégrité référentielle", "L'indexation automatique", "L'idempotence"], "ACID = Atomicité, Cohérence, Isolation, Durabilité.", 2],
    ["Quelle jointure renvoie toutes les lignes de la table de gauche, même sans correspondance ?", "LEFT JOIN", ["INNER JOIN", "CROSS JOIN", "NATURAL JOIN"], "Les colonnes de droite valent NULL quand il n'y a pas de correspondance.", 1],
    ["Pourquoi utiliser des requêtes paramétrées ?", "Pour se protéger des injections SQL", ["Pour accélérer les sauvegardes", "Pour éviter de créer des index", "Pour chiffrer les données"], "Les paramètres sont transmis séparément du texte SQL : une entrée ne peut pas modifier la structure de la requête.", 1],
    ["Quel est l'effet d'un index sur une colonne très souvent mise à jour ?", "Il accélère les lectures mais ralentit les écritures", ["Il accélère tout sans contrepartie", "Il bloque les mises à jour", "Il supprime les doublons"], "Chaque écriture doit aussi mettre à jour l'index : c'est un compromis à mesurer.", 2],
    ["Que vaut `NULL = NULL` en SQL ?", "NULL (inconnu)", ["TRUE", "FALSE", "Une erreur"], "Toute comparaison avec NULL est inconnue ; on teste avec IS NULL ou IS NOT DISTINCT FROM.", 2],
    ["Quel type privilégier pour stocker des montants monétaires ?", "Un décimal à précision fixe (NUMERIC/DECIMAL)", ["FLOAT", "DOUBLE PRECISION", "VARCHAR"], "Les types flottants introduisent des erreurs d'arrondi, inacceptables pour la comptabilité.", 1],
    ["Qu'est-ce que le problème N+1 ?", "Exécuter une requête par élément d'une liste au lieu d'une requête groupée", ["Une table sans clé primaire", "Une jointure sur N+1 tables", "Un index en double"], "Typique des ORM : 1 requête pour la liste + N pour les détails. On le corrige par jointure ou chargement groupé.", 2],
    ["Que garantit, en résumé, la troisième forme normale (3NF) ?", "Aucun attribut non clé ne dépend d'un autre attribut non clé", ["Toutes les colonnes sont indexées", "La table a exactement trois colonnes", "Les données sont stockées en trois exemplaires"], "La 3NF supprime les dépendances transitives, sources d'incohérences lors des mises à jour.", 3],
    ["Quel principe du RGPD impose de ne collecter que les données nécessaires ?", "La minimisation des données", ["La portabilité", "Le droit à l'effacement", "La pseudonymisation"], "Moins de données collectées, c'est moins de risques et de contraintes de conservation.", 2],
    ["Quelle commande annule une transaction en cours ?", "ROLLBACK", ["REVERT", "UNDO", "CANCEL"], "ROLLBACK annule toutes les modifications depuis le BEGIN ; COMMIT les valide.", 1],
    ["Selon la norme SQL, quel niveau d'isolation empêche les lectures fantômes ?", "SERIALIZABLE", ["READ COMMITTED", "READ UNCOMMITTED", "REPEATABLE READ"], "La norme n'exclut les fantômes qu'en SERIALIZABLE (certains moteurs, comme PostgreSQL, les évitent dès REPEATABLE READ).", 3],
  ],
  security: [
    ["Comment stocker des mots de passe ?", "Avec une fonction de hachage lente et salée (bcrypt, Argon2)", ["Chiffrés en AES avec une clé dans le code", "Hachés en MD5", "En clair dans une table protégée"], "Un hachage lent et salé rend les attaques par dictionnaire très coûteuses, même en cas de fuite de la base.", 1],
    ["Que désigne une faille XSS ?", "L'injection de scripts exécutés dans le navigateur d'autres utilisateurs", ["Une surcharge du serveur par requêtes massives", "Le vol de session par écoute réseau", "Une injection dans une requête SQL"], "On s'en protège en échappant les sorties et avec une Content-Security-Policy.", 1],
    ["À quoi sert un jeton anti-CSRF ?", "À vérifier qu'une requête sensible provient bien de l'application légitime", ["À chiffrer les cookies", "À limiter le nombre de requêtes", "À authentifier les échanges entre serveurs"], "Sans jeton (ou cookies SameSite), un site tiers peut déclencher des actions au nom de l'utilisateur connecté.", 2],
    ["Que signifie le principe du moindre privilège ?", "N'accorder que les droits strictement nécessaires", ["Donner les droits administrateur aux développeurs", "Supprimer les comptes inactifs chaque nuit", "Refuser toute connexion externe"], "En cas de compromission, l'attaquant n'obtient que des droits limités.", 1],
    ["Où ne faut-il jamais stocker un secret (clé d'API, mot de passe) ?", "Dans le code source versionné", ["Dans un coffre-fort de secrets", "Dans une variable d'environnement injectée au déploiement", "Dans le gestionnaire de secrets du cloud"], "L'historique Git conserve le secret pour toujours, même après suppression.", 1],
    ["Qu'est-ce qu'une attaque SSRF ?", "Amener le serveur à appeler des ressources internes choisies par l'attaquant", ["Forcer un utilisateur à cliquer sur un lien piégé", "Saturer la bande passante", "Deviner un mot de passe par force brute"], "On s'en protège en validant et en restreignant les URL appelées côté serveur (liste blanche, blocage des IP privées).", 3],
    ["Pourquoi signer un jeton JWT ?", "Pour détecter toute modification de son contenu", ["Pour cacher son contenu", "Pour le raccourcir", "Pour qu'il n'expire jamais"], "La signature garantit l'intégrité, pas la confidentialité : le contenu d'un JWT signé reste lisible.", 2],
    ["Quel en-tête HTTP restreint les sources de scripts autorisées dans une page ?", "Content-Security-Policy", ["Access-Control-Allow-Origin", "X-Powered-By", "Cache-Control"], "La CSP réduit fortement l'impact des failles XSS.", 2],
    ["Qu'est-ce que l'authentification multifacteur (MFA) ?", "Combiner au moins deux facteurs de nature différente (savoir, posséder, être)", ["Utiliser deux mots de passe", "Se connecter depuis deux appareils", "Changer de mot de passe chaque mois"], "Un mot de passe volé ne suffit plus si un second facteur (application, clé physique) est exigé.", 1],
    ["Que faire d'une dépendance présentant une CVE critique ?", "Analyser l'exposition puis la mettre à jour ou la corriger au plus vite", ["L'ignorer si l'application fonctionne", "Désactiver les analyses de sécurité", "Attendre la prochaine refonte"], "Les vulnérabilités connues sont activement exploitées : la réactivité est essentielle.", 1],
    ["Quel est le rôle de HTTPS (TLS) ?", "Chiffrer et authentifier les échanges entre client et serveur", ["Accélérer le chargement des pages", "Compresser les images", "Empêcher les injections SQL"], "TLS protège la confidentialité et l'intégrité en transit, et authentifie le serveur.", 1],
    ["Qu'est-ce que l'OWASP Top 10 ?", "Un classement de référence des risques de sécurité applicative les plus critiques", ["Une norme ISO obligatoire", "Un antivirus open source", "Un protocole de chiffrement"], "Publié par l'OWASP, il sert de base aux revues et formations sécurité.", 1],
  ],
  devops: [
    ["Que fait `git rebase main` depuis une branche de fonctionnalité ?", "Il rejoue les commits de la branche par-dessus main", ["Il fusionne main en créant un commit de merge", "Il supprime la branche", "Il pousse la branche sur le serveur"], "L'historique devient linéaire ; à éviter sur des commits déjà partagés.", 2],
    ["Qu'est-ce que l'intégration continue (CI) ?", "Intégrer et vérifier automatiquement chaque changement (build, tests) fréquemment", ["Déployer en production chaque nuit", "Écrire la documentation en continu", "Faire relire chaque ligne par deux personnes"], "Des intégrations fréquentes et vérifiées détectent les régressions au plus tôt.", 1],
    ["Quelle est la différence entre une image et un conteneur Docker ?", "L'image est un modèle immuable, le conteneur une instance en cours d'exécution", ["Ce sont des synonymes", "Le conteneur est une sauvegarde de l'image", "L'image s'exécute, le conteneur est stocké"], "On peut lancer plusieurs conteneurs à partir d'une même image.", 1],
    ["Dans Kubernetes, quel objet maintient un nombre donné de pods identiques ?", "Le Deployment (via un ReplicaSet)", ["Le Service", "La ConfigMap", "L'Ingress"], "Le Deployment gère aussi les mises à jour progressives (rolling update).", 2],
    ["Qu'est-ce qu'un déploiement canary ?", "Exposer une nouvelle version à une petite partie du trafic avant de généraliser", ["Déployer uniquement la nuit", "Déployer sur un serveur de secours", "Revenir chaque jour à la version précédente"], "On compare les indicateurs de la version canary avant d'élargir : le risque est limité.", 2],
    ["Que sont les « twelve-factor apps » ?", "Des principes pour construire des applications portables et déployables dans le cloud", ["Douze tests obligatoires avant production", "Une norme de sécurité réseau", "Les douze étapes d'un sprint"], "Configuration par l'environnement, processus sans état, logs en flux… des bases du cloud natif.", 2],
    ["Pourquoi externaliser la configuration dans l'environnement ?", "Pour déployer le même artefact dans plusieurs environnements", ["Pour accélérer la compilation", "Pour masquer le code source", "Pour éviter d'écrire des tests"], "Un même build testé est promu de la recette à la production : seule la configuration change.", 1],
    ["Que mesure le MTTR ?", "Le temps moyen de rétablissement après un incident", ["Le temps moyen entre deux déploiements", "Le taux de tests réussis", "La durée moyenne d'un sprint"], "C'est l'un des quatre indicateurs DORA de performance des équipes.", 2],
    ["Qu'est-ce que l'Infrastructure as Code ?", "Décrire et versionner l'infrastructure dans des fichiers déclaratifs ou des scripts", ["Coder directement sur les serveurs de production", "Héberger le code dans le cloud", "Générer du code avec l'IA"], "L'infrastructure devient reproductible, relue et versionnée comme le code applicatif.", 1],
    ["Quel est l'intérêt d'une sonde de readiness dans Kubernetes ?", "N'envoyer du trafic au pod que lorsqu'il est prêt à le traiter", ["Redémarrer le pod chaque heure", "Mesurer la consommation CPU", "Sauvegarder les volumes"], "La liveness redémarre un pod bloqué ; la readiness le retire du trafic tant qu'il n'est pas prêt.", 2],
    ["Que pose comme problème le tag `latest` en production ?", "La version déployée n'est ni explicite ni reproductible", ["Rien, c'est la version la plus stable", "L'image n'est pas signée", "L'image est plus lourde"], "On déploie une version précise (tag immuable ou digest) pour pouvoir tracer et revenir en arrière.", 2],
    ["Que fait `git revert <commit>` ?", "Il crée un nouveau commit qui annule les effets du commit ciblé", ["Il supprime le commit de l'historique", "Il revient à ce commit en effaçant les suivants", "Il renomme le commit"], "Contrairement à `reset`, `revert` préserve l'historique partagé : c'est l'option sûre sur une branche publique.", 2],
  ],
  agile: [
    ["Qui priorise le backlog produit en Scrum ?", "Le Product Owner", ["Le Scrum Master", "Les développeurs", "Le sponsor"], "Le Product Owner est responsable de maximiser la valeur du produit, donc de l'ordre du backlog.", 1],
    ["Que signifie l'acronyme INVEST appliqué aux user stories ?", "Indépendante, Négociable, Valorisable, Estimable, Petite, Testable", ["Intégrée, Notée, Validée, Écrite, Signée, Tracée", "Innovante, Nécessaire, Vendable, Exacte, Simple, Technique", "Informatique, Normée, Versionnée, Exécutable, Sécurisée, Tolérante"], "INVEST est une grille simple pour juger si une story est prête à être réalisée.", 2],
    ["Quel est l'objectif d'une rétrospective ?", "Améliorer la façon de travailler de l'équipe", ["Présenter le produit au client", "Estimer le backlog", "Évaluer individuellement les membres"], "Elle débouche sur des actions d'amélioration concrètes, dans un climat sans recherche de coupable.", 1],
    ["Que représente la « Definition of Done » ?", "Les critères partagés qu'un incrément doit remplir pour être terminé", ["La date de fin du projet", "La liste des bugs connus", "Le contrat signé avec le client"], "Elle garantit une qualité homogène : tests, revue, documentation, déploiement…", 1],
    ["En Gherkin, quel mot-clé décrit l'action déclenchante ?", "Quand (When)", ["Étant donné (Given)", "Alors (Then)", "Fonctionnalité (Feature)"], "Étant donné = contexte, Quand = action, Alors = résultat attendu.", 2],
    ["Qu'est-ce qu'un MVP ?", "La plus petite version du produit permettant d'apprendre auprès des utilisateurs", ["La version finale du produit", "Le meilleur développeur du projet", "Un prototype jamais montré aux utilisateurs"], "Le MVP sert à valider des hypothèses au moindre coût.", 1],
    ["Quelle est la durée maximale d'un sprint selon le guide Scrum ?", "Un mois", ["Deux semaines", "Une semaine", "Trois mois"], "Le guide Scrum fixe une durée d'un mois au plus ; beaucoup d'équipes choisissent deux semaines.", 2],
    ["À quoi sert le planning poker ?", "À estimer collectivement l'effort relatif des éléments du backlog", ["À répartir les tâches entre développeurs", "À fixer des dates de livraison au jour près", "À prioriser les bugs critiques"], "Les estimations simultanées évitent l'effet d'ancrage et font émerger les incompréhensions.", 1],
    ["Qu'est-ce que la vélocité d'une équipe ?", "La quantité de travail réalisée par sprint, utile pour prévoir", ["Le nombre de lignes de code écrites par jour", "Le temps de réponse de l'application", "Le nombre de réunions par sprint"], "C'est un outil de prévision pour l'équipe, pas un indicateur de performance à comparer entre équipes.", 1],
    ["Quel principe Kanban aide à réduire le temps de cycle ?", "Limiter le travail en cours (WIP)", ["Multiplier les tâches en parallèle", "Supprimer les colonnes du tableau", "Planifier six mois à l'avance"], "Moins de travail en parallèle, c'est moins de changements de contexte et un flux plus rapide.", 2],
    ["Que décrit la formulation « En tant que… je veux… afin de… » ?", "Une user story centrée sur l'utilisateur et la valeur", ["Un cas de test technique", "Une règle de base de données", "Un ticket d'incident"], "Elle rappelle pour qui on travaille et pourquoi, avant de parler solution.", 1],
    ["Qu'est-ce que la dette technique ?", "Le coût futur induit par des raccourcis ou des choix techniques sous-optimaux", ["Le budget restant du projet", "Le nombre de bugs en production", "Des licences logicielles impayées"], "Comme une dette financière, elle génère des « intérêts » : chaque évolution coûte plus cher tant qu'elle n'est pas remboursée.", 1],
  ],
};

export const QUESTION_BANK: ArenaQuestion[] = QUESTION_CATEGORIES.flatMap((category) =>
  RAW[category].map(([question, correct, wrong, explanation, difficulty], i) => ({
    id: `bank-${category}-${i + 1}`,
    category,
    difficulty,
    question,
    options: [correct, ...wrong],
    answer: 0,
    explanation,
  })),
);

/** Générateur pseudo-aléatoire déterministe (mulberry32) : le défi du jour est identique pour tous. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Mélange les options en conservant la bonne réponse. */
export function shuffleOptions(q: ArenaQuestion, random: () => number): ArenaQuestion {
  const order = shuffleWith([0, 1, 2, 3], random);
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}

export function pickQuestions(
  pool: ArenaQuestion[],
  opts: { category: QuestionCategory | "mix"; count: number; random?: () => number; exclude?: Set<string> },
): ArenaQuestion[] {
  const random = opts.random ?? Math.random;
  const candidates = pool.filter((q) => (opts.category === "mix" || q.category === opts.category) && !opts.exclude?.has(q.id));
  const chosen = shuffleWith(candidates, random).slice(0, opts.count);
  // Difficulté croissante pour une montée en tension.
  return chosen.sort((a, b) => a.difficulty - b.difficulty).map((q) => shuffleOptions(q, random));
}

export function toPublic(q: ArenaQuestion): PublicQuestion {
  return { id: q.id, category: q.category, difficulty: q.difficulty, question: q.question, options: q.options };
}
