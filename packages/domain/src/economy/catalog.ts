import { z } from "zod";
import { now as clockNow } from "../clock";
import { COMPANION_IDS, COMPANIONS } from "../companions";

export const ITEM_CATEGORIES = ["companion", "avatar", "frame", "title", "palette", "mascot", "boost", "booster"] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export interface ShopItem {
  id: string;
  category: ItemCategory;
  name: string;
  description: string;
  price: number;
  /** Aperçu : emoji, valeur CSS ou identifiant visuel selon la catégorie. */
  preview: string;
  minLevel?: number;
  /** Consommable : quantité cumulable jusqu'à maxQuantity. Sinon possession unique. */
  consumable?: boolean;
  maxQuantity?: number;
  /** Achetable uniquement pendant une saison en cours (puis conservé à vie). */
  seasonal?: boolean;
  /** Récompense exclusive (classement de saison, trônes) : jamais en vente. */
  exclusive?: string;
  /** Article d'événement : achetable uniquement pendant la fenêtre de l'événement (puis conservé à vie). */
  event?: ShopEvent;
}

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  companion: "Compagnons",
  avatar: "Avatars",
  frame: "Cadres de profil",
  title: "Titres",
  palette: "Palettes de couleurs",
  mascot: "Accessoires du compagnon",
  boost: "Bonus",
  booster: "Cartes",
};

/** Les compagnons sont gratuits : on en change librement, sans achat ni inventaire. */
const COMPANION_ITEMS: ShopItem[] = COMPANION_IDS.map((id) => ({
  id: COMPANIONS[id].itemId,
  category: "companion",
  name: COMPANIONS[id].name,
  description: `${COMPANIONS[id].species[0].toUpperCase()}${COMPANIONS[id].species.slice(1)}. ${COMPANIONS[id].tagline}`,
  price: 0,
  preview: id,
}));

export const SHOP_ITEMS: ShopItem[] = [
  ...COMPANION_ITEMS,
  { id: "avatar-unicorn", category: "avatar", name: "Licorne", description: "Rare et un brin légendaire.", price: 80, preview: "🦄" },
  { id: "avatar-dragon", category: "avatar", name: "Dragon", description: "Pour celles et ceux qui ne craignent aucun boss.", price: 120, preview: "🐲", minLevel: 3 },
  { id: "avatar-robot", category: "avatar", name: "Robot", description: "Précis, infatigable, légèrement sarcastique.", price: 80, preview: "🤖" },
  { id: "avatar-wizard", category: "avatar", name: "Mage", description: "Transforme les bugs en fonctionnalités.", price: 150, preview: "🧙", minLevel: 4 },
  { id: "avatar-lion", category: "avatar", name: "Lion", description: "Le leadership incarné.", price: 100, preview: "🦁" },
  { id: "avatar-octopus", category: "avatar", name: "Pieuvre", description: "Huit bras pour huit tickets en parallèle.", price: 90, preview: "🐙" },
  { id: "avatar-trex", category: "avatar", name: "T-Rex", description: "Pour les vétérans du legacy.", price: 110, preview: "🦖" },
  { id: "avatar-astronaut", category: "avatar", name: "Astronaute", description: "Toujours en orbite autour de la prod.", price: 140, preview: "🧑‍🚀", minLevel: 5 },
  { id: "avatar-fox", category: "avatar", name: "Renard", description: "Rusé·e comme une revue de code bien menée.", price: 70, preview: "🦊" },
  { id: "avatar-panda", category: "avatar", name: "Panda", description: "Zen, même en pleine mise en production.", price: 70, preview: "🐼" },
  { id: "avatar-owl", category: "avatar", name: "Hibou", description: "Sage gardien·ne des nuits de debug.", price: 90, preview: "🦉" },
  { id: "avatar-penguin", category: "avatar", name: "Pingouin", description: "Fan de Linux depuis toujours.", price: 90, preview: "🐧" },
  { id: "avatar-wolf", category: "avatar", name: "Loup", description: "Chasse en meute, livre en squad.", price: 110, preview: "🐺", minLevel: 2 },
  { id: "avatar-pixel", category: "avatar", name: "Pixel", description: "Rétro-gaming et nostalgie 8 bits.", price: 120, preview: "👾", minLevel: 2 },
  { id: "avatar-ninja", category: "avatar", name: "Ninja", description: "Silencieux·se, rapide, zéro régression.", price: 140, preview: "🥷", minLevel: 3 },
  { id: "avatar-alien", category: "avatar", name: "Alien", description: "Venu·e d'une galaxie sans dette technique.", price: 150, preview: "👽", minLevel: 4 },
  { id: "avatar-hero", category: "avatar", name: "Super-héros", description: "Sauve la prod un vendredi à 17 h 59.", price: 170, preview: "🦸", minLevel: 6 },
  { id: "avatar-genie", category: "avatar", name: "Génie", description: "Trois vœux : zéro bug, zéro dette, zéro réunion.", price: 180, preview: "🧞", minLevel: 7 },

  { id: "frame-silver", category: "frame", name: "Cadre argent", description: "Un liseré sobre et élégant.", price: 100, preview: "silver" },
  { id: "frame-gold", category: "frame", name: "Cadre or", description: "Un éclat doré animé.", price: 250, preview: "gold", minLevel: 3 },
  { id: "frame-neon", category: "frame", name: "Cadre néon", description: "Un halo cyan lumineux.", price: 200, preview: "neon" },
  { id: "frame-ca", category: "frame", name: "Cadre Crédit Agricole", description: "Aux couleurs vert et turquoise de la maison.", price: 150, preview: "ca" },
  { id: "frame-holo", category: "frame", name: "Cadre holographique", description: "Irisé, rare, impossible à ignorer.", price: 450, preview: "holo", minLevel: 6 },
  { id: "frame-flame", category: "frame", name: "Cadre Brasier", description: "Des flammes vivantes qui crépitent autour de vous.", price: 220, preview: "flame", minLevel: 2 },
  { id: "frame-ice", category: "frame", name: "Cadre Givre", description: "Un reflet glacé qui tourne sans fin.", price: 240, preview: "ice" },
  { id: "frame-circuit", category: "frame", name: "Cadre Circuit", description: "Des impulsions électroniques en orbite.", price: 260, preview: "circuit", minLevel: 3 },
  { id: "frame-plasma", category: "frame", name: "Cadre Plasma", description: "Pulsation magenta et cyan, énergie pure.", price: 280, preview: "plasma", minLevel: 3 },
  { id: "frame-lightning", category: "frame", name: "Cadre Foudre", description: "Des éclairs imprévisibles. Effet garanti.", price: 300, preview: "lightning", minLevel: 4 },
  { id: "frame-aurora", category: "frame", name: "Cadre Aurore", description: "Une aurore boréale en rotation lente.", price: 320, preview: "aurora", minLevel: 4 },
  { id: "frame-glitch", category: "frame", name: "Cadre Glitch", description: "Décalage RVB façon bug cosmique.", price: 350, preview: "glitch", minLevel: 5 },
  { id: "frame-galaxy", category: "frame", name: "Cadre Galaxie", description: "Une nébuleuse et ses étoiles scintillantes.", price: 500, preview: "galaxy", minLevel: 7 },
  { id: "frame-royal", category: "frame", name: "Cadre Royal", description: "Double anneau d'or et couronne flottante. Le prestige ultime.", price: 700, preview: "royal", minLevel: 9 },

  { id: "title-bug-hunter", category: "title", name: "Chasseur·se de bugs", description: "Affiché sous votre pseudo.", price: 80, preview: "🐞" },
  { id: "title-architect", category: "title", name: "Architecte en herbe", description: "Affiché sous votre pseudo.", price: 100, preview: "🏛️" },
  { id: "title-guardian", category: "title", name: "Gardien·ne de la prod", description: "Affiché sous votre pseudo.", price: 150, preview: "🛡️" },
  { id: "title-refactor", category: "title", name: "Maître du refactoring", description: "Affiché sous votre pseudo.", price: 150, preview: "🧹" },
  { id: "title-sql", category: "title", name: "Oracle du SQL", description: "Affiché sous votre pseudo.", price: 120, preview: "🔮" },
  { id: "title-git", category: "title", name: "Ninja de Git", description: "Affiché sous votre pseudo.", price: 120, preview: "🥷" },
  { id: "title-security", category: "title", name: "Sentinelle sécurité", description: "Affiché sous votre pseudo.", price: 150, preview: "🔐" },
  { id: "title-legend", category: "title", name: "Légende vivante", description: "Réservé aux plus assidu·es.", price: 600, preview: "🌟", minLevel: 8 },
  { id: "title-cloud", category: "title", name: "Gourou du cloud", description: "Affiché sous votre pseudo.", price: 130, preview: "☁️" },
  { id: "title-data", category: "title", name: "Alchimiste de la data", description: "Affiché sous votre pseudo.", price: 130, preview: "🧪" },
  { id: "title-prompt", category: "title", name: "Chuchoteur·se de prompts", description: "Affiché sous votre pseudo.", price: 140, preview: "💬" },
  { id: "title-actuary", category: "title", name: "Actuaire de l'ombre", description: "Affiché sous votre pseudo.", price: 140, preview: "📊" },
  { id: "title-banker", category: "title", name: "Banquier·ère d'élite", description: "Affiché sous votre pseudo.", price: 140, preview: "🏦" },
  { id: "title-agile", category: "title", name: "Cap'tain Agile", description: "Affiché sous votre pseudo.", price: 120, preview: "🧭" },
  { id: "title-hacker", category: "title", name: "Hacker éthique", description: "Affiché sous votre pseudo.", price: 180, preview: "🕶️", minLevel: 3 },
  { id: "title-collector", category: "title", name: "Grand·e collectionneur·se", description: "Affiché sous votre pseudo.", price: 250, preview: "🃏", minLevel: 4 },
  { id: "title-encyclopedia", category: "title", name: "Encyclopédie vivante", description: "Affiché sous votre pseudo.", price: 350, preview: "📚", minLevel: 6 },
  { id: "title-archmage", category: "title", name: "Archimage du code", description: "Le titre des maîtres absolus.", price: 900, preview: "🪄", minLevel: 10 },

  { id: "palette-ocean", category: "palette", name: "Océan", description: "Bleus profonds et turquoise.", price: 150, preview: "#0ea5e9,#14b8a6" },
  { id: "palette-forest", category: "palette", name: "Forêt", description: "Verts apaisants.", price: 150, preview: "#16a34a,#84cc16" },
  { id: "palette-sunset", category: "palette", name: "Crépuscule", description: "Orangés et roses chaleureux.", price: 150, preview: "#f97316,#e11d48" },
  { id: "palette-mono", category: "palette", name: "Monochrome", description: "Sobriété absolue.", price: 120, preview: "#a3a3a3,#525252" },
  { id: "palette-neon", category: "palette", name: "Néon", description: "Violet électrique, rose fluo et vert acide.", price: 200, preview: "#a855f7,#22d3ee", minLevel: 3 },
  { id: "palette-royal", category: "palette", name: "Royal", description: "Indigo profond rehaussé d'or.", price: 220, preview: "#4f46e5,#f59e0b", minLevel: 4 },
  { id: "palette-glacier", category: "palette", name: "Glacier", description: "Bleus polaires et reflets d'acier.", price: 180, preview: "#38bdf8,#6366f1" },
  { id: "palette-volcan", category: "palette", name: "Volcan", description: "Rouge lave et braises ardentes.", price: 180, preview: "#ef4444,#f97316" },

  { id: "mascot-cap", category: "mascot", name: "Casquette", description: "Look décontracté.", price: 80, preview: "cap" },
  { id: "mascot-glasses", category: "mascot", name: "Lunettes de soleil", description: "Pour les déploiements sous le soleil.", price: 100, preview: "glasses" },
  { id: "mascot-headset", category: "mascot", name: "Casque audio", description: "Concentration maximale.", price: 120, preview: "headset" },
  { id: "mascot-crown", category: "mascot", name: "Couronne", description: "Digne d'un·e champion·ne du Trône.", price: 300, preview: "crown", minLevel: 5 },
  { id: "mascot-bowtie", category: "mascot", name: "Nœud papillon", description: "Pour les comités de direction.", price: 90, preview: "bowtie" },
  { id: "mascot-scarf", category: "mascot", name: "Écharpe douillette", description: "Pour les sprints d'hiver.", price: 90, preview: "scarf" },
  { id: "mascot-tophat", category: "mascot", name: "Haut-de-forme", description: "Élégance de magicien·ne.", price: 160, preview: "tophat", minLevel: 2 },
  { id: "mascot-vr", category: "mascot", name: "Casque VR", description: "Votre compagnon explore le métavers.", price: 200, preview: "vr", minLevel: 3 },
  { id: "mascot-wizard", category: "mascot", name: "Chapeau de mage", description: "Étoilé, pointu, magique.", price: 260, preview: "wizard", minLevel: 4 },
  { id: "mascot-halo", category: "mascot", name: "Auréole", description: "Un halo doré qui flotte. Votre compagnon, ange de la prod.", price: 400, preview: "halo", minLevel: 6 },
  { id: "mascot-mustache", category: "mascot", name: "Moustache distinguée", description: "Pour les revues de code très sérieuses.", price: 70, preview: "mustache" },
  { id: "mascot-beret", category: "mascot", name: "Béret d'artiste", description: "Le design system, c'est un art.", price: 90, preview: "beret" },
  { id: "mascot-chef", category: "mascot", name: "Toque de chef", description: "Aux fourneaux des pipelines.", price: 120, preview: "chef" },
  { id: "mascot-monocle", category: "mascot", name: "Monocle", description: "Pour inspecter les logs avec élégance.", price: 130, preview: "monocle" },
  { id: "mascot-medal", category: "mascot", name: "Médaille d'honneur", description: "Décernée pour services rendus à la prod.", price: 180, preview: "medal", minLevel: 2 },
  { id: "mascot-cowboy", category: "mascot", name: "Chapeau de cow-boy", description: "Shérif des tickets en souffrance.", price: 170, preview: "cowboy", minLevel: 2 },
  { id: "mascot-ninja", category: "mascot", name: "Bandeau ninja", description: "Corrige les bugs sans un bruit.", price: 190, preview: "ninja", minLevel: 3 },
  { id: "mascot-pirate", category: "mascot", name: "Tricorne de pirate", description: "À l'abordage du backlog !", price: 220, preview: "pirate", minLevel: 3 },
  { id: "mascot-viking", category: "mascot", name: "Casque viking", description: "Pour conquérir de nouveaux royaumes techniques.", price: 280, preview: "viking", minLevel: 4 },

  { id: "streak-freeze", category: "boost", name: "Gel de série", description: "Protège votre série si vous manquez une journée. Utilisé automatiquement.", price: 120, preview: "🧊", consumable: true, maxQuantity: 3 },
  { id: "joker-5050", category: "boost", name: "Joker 50/50", description: "Élimine deux mauvaises réponses (quiz, Table du Savoir, Trône en différé).", price: 40, preview: "🎭", consumable: true, maxQuantity: 10 },
  { id: "free-hint", category: "boost", name: "Indice offert", description: "Un indice de revue de code sans pénalité de score.", price: 50, preview: "💡", consumable: true, maxQuantity: 10 },
  { id: "second-chance", category: "boost", name: "Seconde chance", description: "Récupérez une vie à la Table du Savoir.", price: 60, preview: "❤️‍🩹", consumable: true, maxQuantity: 5 },

  { id: "card-booster", category: "booster", name: "Booster de 5 cartes", description: "Cinq cartes concepts, dont au moins une rare.", price: 120, preview: "🃏", consumable: true },
  { id: "card-booster-prestige", category: "booster", name: "Booster Prestige", description: "Cinq cartes concepts, dont au moins une épique ou légendaire.", price: 400, preview: "💎", consumable: true, minLevel: 3 },

  { id: "avatar-season-phoenix", category: "avatar", name: "Phénix de saison", description: "Renaît à chaque saison, plus fort qu'avant.", price: 220, preview: "🐦‍🔥", seasonal: true },
  { id: "avatar-season-comet", category: "avatar", name: "Comète", description: "Passe une fois par saison. Ne la ratez pas.", price: 180, preview: "☄️", seasonal: true },
  { id: "frame-season-solstice", category: "frame", name: "Cadre Solstice", description: "Un soleil rayonnant qui tourne autour de vous.", price: 380, preview: "solstice", seasonal: true },
  { id: "frame-season-nebula", category: "frame", name: "Cadre Nébuleuse", description: "Spirale cosmique pourpre et turquoise, en édition saisonnière.", price: 420, preview: "nebula", seasonal: true, minLevel: 3 },
  { id: "title-season-pioneer", category: "title", name: "Pionnier·ère de saison", description: "La preuve que vous étiez là.", price: 200, preview: "⏳", seasonal: true },
  { id: "title-season-sprinter", category: "title", name: "Sprinteur·se de saison", description: "Toujours dans le peloton de tête.", price: 260, preview: "🏃", seasonal: true },
  { id: "palette-season-eclipse", category: "palette", name: "Éclipse", description: "Or solaire et ombre indigo, en édition saisonnière.", price: 240, preview: "#f59e0b,#312e81", seasonal: true },

  { id: "title-season-champion", category: "title", name: "Champion·ne de saison", description: "Premier·ère du classement d'une saison.", price: 0, preview: "🏆", exclusive: "1re place du classement de saison" },
  { id: "title-season-podium", category: "title", name: "Podium de saison", description: "Sur le podium d'une saison.", price: 0, preview: "🥈", exclusive: "Top 3 du classement de saison" },
  { id: "frame-season-laurel", category: "frame", name: "Cadre Lauriers", description: "Couronne de lauriers dorés et halo de victoire.", price: 0, preview: "laurel", exclusive: "Top 3 du classement de saison" },
  { id: "title-throne-season", category: "title", name: "Monarque de saison", description: "A gardé le Trône de saison jusqu'au bout.", price: 0, preview: "👑", exclusive: "Garder le Trône de saison jusqu'à la fin" },
  { id: "frame-throne", category: "frame", name: "Cadre du Trône", description: "Anneau pourpre et or, ornement royal flottant.", price: 0, preview: "throne", exclusive: "Tirage du Trône de saison" },
  { id: "title-throne-daily", category: "title", name: "Souverain·e du jour", description: "A tenu le Trône du jour jusqu'à minuit.", price: 0, preview: "☀️", exclusive: "Tirage du Trône du jour" },

  { id: "avatar-cat", category: "avatar", name: "Chat", description: "Dort sur le clavier, mais toujours au bon moment.", price: 70, preview: "🐱" },
  { id: "avatar-bee", category: "avatar", name: "Abeille", description: "Butine les tickets un par un, sans jamais s'arrêter.", price: 70, preview: "🐝" },
  { id: "avatar-dolphin", category: "avatar", name: "Dauphin", description: "Intelligent, joueur et toujours dans le flow.", price: 90, preview: "🐬" },
  { id: "avatar-butterfly", category: "avatar", name: "Papillon", description: "La preuve que tout le monde peut se transformer.", price: 90, preview: "🦋" },
  { id: "avatar-sloth", category: "avatar", name: "Paresseux", description: "Lent mais sûr : zéro régression depuis 2019.", price: 80, preview: "🦥" },
  { id: "avatar-chef", category: "avatar", name: "Chef", description: "Mijote des architectures aux petits oignons.", price: 100, preview: "🧑‍🍳" },
  { id: "avatar-scientist", category: "avatar", name: "Scientifique", description: "Teste chaque hypothèse. Deux fois.", price: 120, preview: "🧑‍🔬", minLevel: 2 },
  { id: "avatar-detective", category: "avatar", name: "Détective", description: "Retrouve la cause racine en trois indices.", price: 140, preview: "🕵️", minLevel: 3 },
  { id: "avatar-vampire", category: "avatar", name: "Vampire", description: "Ne sort qu'après le dernier déploiement.", price: 160, preview: "🧛", minLevel: 5 },
  { id: "avatar-mermaid", category: "avatar", name: "Sirène", description: "Plonge au plus profond des data lakes.", price: 160, preview: "🧜", minLevel: 5 },
  { id: "avatar-mecha", category: "avatar", name: "Mécha", description: "Augmenté·e, optimisé·e, inarrêtable.", price: 200, preview: "🦾", minLevel: 6 },
  { id: "avatar-dragon-king", category: "avatar", name: "Dragon ancestral", description: "Gardien d'un trésor de connaissances millénaire.", price: 300, preview: "🐉", minLevel: 9 },

  { id: "frame-rainbow", category: "frame", name: "Cadre Arc-en-ciel", description: "Toutes les couleurs, en rotation continue.", price: 230, preview: "rainbow", minLevel: 2 },
  { id: "frame-sakura", category: "frame", name: "Cadre Sakura", description: "Des pétales de cerisier qui tombent doucement.", price: 260, preview: "sakura", minLevel: 3 },
  { id: "frame-matrix", category: "frame", name: "Cadre Matrice", description: "Le vert phosphorescent des terminaux d'antan.", price: 210, preview: "matrix", minLevel: 2 },
  { id: "frame-emerald", category: "frame", name: "Cadre Émeraude", description: "Triple anneau de pierre précieuse, pulsation lente.", price: 400, preview: "emerald", minLevel: 5 },

  { id: "title-debugger", category: "title", name: "Débogueur·se en chef", description: "Affiché sous votre pseudo.", price: 120, preview: "🔧" },
  { id: "title-api", category: "title", name: "Maître·sse des API", description: "Affiché sous votre pseudo.", price: 130, preview: "🔌" },
  { id: "title-devops", category: "title", name: "Pilote DevOps", description: "Affiché sous votre pseudo.", price: 140, preview: "🚀" },
  { id: "title-insurance", category: "title", name: "As de l'assurance", description: "Affiché sous votre pseudo.", price: 140, preview: "☂️" },
  { id: "title-compliance", category: "title", name: "Gardien·ne de la conformité", description: "Affiché sous votre pseudo.", price: 140, preview: "⚖️" },
  { id: "title-night-owl", category: "title", name: "Oiseau de nuit", description: "Affiché sous votre pseudo.", price: 100, preview: "🌙" },
  { id: "title-speedrun", category: "title", name: "Speedrunner du savoir", description: "Affiché sous votre pseudo.", price: 180, preview: "⚡", minLevel: 2 },
  { id: "title-mentor", category: "title", name: "Mentor bienveillant·e", description: "Affiché sous votre pseudo.", price: 220, preview: "🤝", minLevel: 3 },
  { id: "title-perfectionist", category: "title", name: "Perfectionniste", description: "Affiché sous votre pseudo.", price: 300, preview: "💯", minLevel: 4 },
  { id: "title-mythic", category: "title", name: "Mythe vivant", description: "On raconte encore vos exploits à la machine à café.", price: 1200, preview: "🐉", minLevel: 12 },

  { id: "palette-candy", category: "palette", name: "Bonbon", description: "Rose tendre et lavande sucrée.", price: 160, preview: "#f472b6,#a78bfa" },
  { id: "palette-lagoon", category: "palette", name: "Lagon", description: "Turquoise lumineux et bleu profond.", price: 160, preview: "#2dd4bf,#0284c7" },
  { id: "palette-matrix", category: "palette", name: "Matrice", description: "Vert terminal sur fond de forêt.", price: 180, preview: "#22c55e,#14532d", minLevel: 2 },
  { id: "palette-gold", category: "palette", name: "Or massif", description: "Pour celles et ceux qui brillent.", price: 320, preview: "#facc15,#b45309", minLevel: 5 },

  { id: "mascot-party", category: "mascot", name: "Chapeau de fête", description: "Chaque niveau gagné mérite une fête.", price: 110, preview: "party" },
  { id: "mascot-flowers", category: "mascot", name: "Couronne de fleurs", description: "Printanière en toute saison.", price: 150, preview: "flowers", minLevel: 2 },

  { id: "avatar-xmas-santa", category: "avatar", name: "Père Noël", description: "Livre des features à toute la planète en une nuit.", price: 150, preview: "🎅", event: "christmas" },
  { id: "avatar-xmas-snowman", category: "avatar", name: "Bonhomme de neige", description: "Cool en toutes circonstances.", price: 110, preview: "⛄", event: "christmas" },
  { id: "avatar-xmas-reindeer", category: "avatar", name: "Renne", description: "Tire le traîneau de l'équipe jusqu'à la release.", price: 120, preview: "🦌", event: "christmas" },
  { id: "avatar-xmas-elf", category: "avatar", name: "Lutin", description: "Fabrique des tests unitaires à la chaîne.", price: 130, preview: "🧝", event: "christmas" },
  { id: "frame-xmas-candy", category: "frame", name: "Cadre Sucre d'orge", description: "Rayures rouges et blanches qui tournent.", price: 260, preview: "candy", event: "christmas" },
  { id: "frame-xmas-garland", category: "frame", name: "Cadre Guirlande", description: "Des ampoules colorées qui clignotent.", price: 300, preview: "garland", event: "christmas" },
  { id: "frame-xmas-snow", category: "frame", name: "Cadre Flocons", description: "Une neige douce qui tombe sans fin.", price: 340, preview: "snow", event: "christmas", minLevel: 2 },
  { id: "title-xmas-spirit", category: "title", name: "Esprit de Noël", description: "Affiché sous votre pseudo.", price: 150, preview: "🎄", event: "christmas" },
  { id: "title-xmas-elf", category: "title", name: "Lutin·e du code", description: "Affiché sous votre pseudo.", price: 180, preview: "🧝", event: "christmas" },
  { id: "palette-xmas", category: "palette", name: "Sapin et houx", description: "Vert sapin et rouge houx.", price: 200, preview: "#16a34a,#dc2626", event: "christmas" },
  { id: "mascot-santa", category: "mascot", name: "Bonnet de Père Noël", description: "Avec son pompon qui rebondit.", price: 160, preview: "santa", event: "christmas" },
  { id: "mascot-antlers", category: "mascot", name: "Bois de renne", description: "Et le nez rouge qui clignote, bien sûr.", price: 180, preview: "antlers", event: "christmas" },
  { id: "card-booster-festive", category: "booster", name: "Booster de Noël", description: "Cinq cartes concepts, dont au moins une épique, à prix festif.", price: 260, preview: "🎁", consumable: true, event: "christmas" },

  { id: "frame-advent-star", category: "frame", name: "Cadre Étoile du Berger", description: "L'étoile qui couronne le sapin, pour les plus fidèles.", price: 0, preview: "star", exclusive: "Calendrier de l'Avent : 25 décembre" },
  { id: "avatar-advent-gingerbread", category: "avatar", name: "Pain d'épices", description: "Croustillant, épicé, introuvable en boutique.", price: 0, preview: "🍪", exclusive: "Calendrier de l'Avent" },
  { id: "title-advent", category: "title", name: "Maître·sse de l'Avent", description: "A ouvert les cases du calendrier de l'Avent.", price: 0, preview: "🗓️", exclusive: "Calendrier de l'Avent" },
];

/** Événements saisonniers de la boutique, aux dates fixes de chaque année (heure de Paris). */
export const SHOP_EVENTS = {
  christmas: { name: "Noël", emoji: "🎄", month: 12, fromDay: 1, toDay: 25, label: "Du 1er au 25 décembre" },
} as const;
export type ShopEvent = keyof typeof SHOP_EVENTS;

/** Date civile à Paris (année, mois 1-12, jour) : les événements suivent le calendrier français. */
export function parisDate(now: Date = clockNow()): { year: number; month: number; day: number; iso: string } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const year = get("year");
  const month = get("month");
  const day = get("day");
  return { year, month, day, iso: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` };
}

export function isEventOpen(event: ShopEvent, now: Date = clockNow()): boolean {
  const e = SHOP_EVENTS[event];
  const d = parisDate(now);
  return d.month === e.month && d.day >= e.fromDay && d.day <= e.toDay;
}

export const ITEMS_BY_ID = new Map(SHOP_ITEMS.map((i) => [i.id, i]));

export const PurchaseRequestSchema = z.object({ itemId: z.string().max(60), quantity: z.number().int().min(1).max(10).catch(1) });
export const EquipRequestSchema = z.object({ slot: z.enum(["avatar", "frame", "title", "palette", "mascot", "companion"]), itemId: z.string().max(60).nullable() });

/** Gemmes gagnées pour une quantité d'XP. */
export const coinsForXp = (xp: number) => Math.max(0, Math.round(xp / 2));

/** Bonus de connexion quotidienne, croissant avec la série. */
export const dailyBonus = (streak: number) => Math.min(30, 5 + streak * 2);
