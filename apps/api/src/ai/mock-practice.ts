import {
  ReviewExerciseSchema,
  ScenarioSetupSchema,
  type ReviewComment,
  type ReviewExercise,
  type ReviewGrading,
  type ScenarioDebrief,
  type ScenarioDocument,
  type ScenarioRole,
  type ScenarioSetup,
  type ScenarioState,
  type ScenarioTurn,
  type TurnOutcome,
} from "@arena/domain/practice-schemas";

type L = { t: "ctx" | "add" | "del"; c: string; issues?: string[] };
const ctx = (c: string): L => ({ t: "ctx", c });
const add = (c: string, ...issues: string[]): L => ({ t: "add", c, issues });
const del = (c: string): L => ({ t: "del", c });

/* ------------------------------------------------------------------ */
/* Merge requests piégées                                              */
/* ------------------------------------------------------------------ */

const JS_REVIEW = {
  title: "feat(orders): consultation des commandes et remboursement",
  description:
    "## Pourquoi\nLe service client doit pouvoir consulter les commandes d'un client et déclencher un remboursement partiel (90 %) depuis le back-office.\n\n## Quoi\n- `GET /orders` filtré par client et statut, avec les lignes de commande\n- `POST /orders/:id/refund`\n\n## Tests\nTesté à la main sur mon poste, tout fonctionne 👍",
  context:
    "API Express d'un site e-commerce. Les commandes sont en PostgreSQL (`orders`, `order_items`). Un client peut avoir plusieurs centaines de commandes. Le remboursement ne doit concerner que les commandes au statut `PAID`. Le numéro de carte est une donnée PCI DSS.",
  author: { name: "Lucas M.", role: "Développeur backend", avatar: "🧑‍💻" },
  sourceBranch: "feature/orders-refund",
  targetBranch: "main",
  language: "javascript",
  files: [
    {
      path: "src/routes/orders.js",
      language: "javascript",
      startLine: 1,
      lines: [
        ctx('const express = require("express");'),
        ctx('const db = require("../db");'),
        add('const logger = require("../logger");'),
        add('const paymentGateway = require("../payment-gateway");'),
        ctx(""),
        ctx("const router = express.Router();"),
        ctx(""),
        add('router.get("/orders", async (req, res) => {'),
        add("  const { customerId, status } = req.query;"),
        add("  const sql = `SELECT * FROM orders WHERE customer_id = '${customerId}' AND status = '${status}'`;", "i1"),
        add("  const { rows } = await db.query(sql);"),
        add("  for (const order of rows) {"),
        add('    const items = await db.query("SELECT * FROM order_items WHERE order_id = $1", [order.id]);', "i2"),
        add("    order.items = items.rows;"),
        add("  }"),
        add("  res.json(rows);"),
        add("});"),
        add(""),
        add('router.post("/orders/:id/refund", async (req, res) => {'),
        add("  const order = await db.findOrder(req.params.id);"),
        add('  logger.info("Refund requested", { order, card: req.body.cardNumber });', "i3"),
        add("  const amount = Math.round(order.total * 0.9 * 100) / 100;"),
        add('  if (order.status = "PAID") {', "i4"),
        add("    paymentGateway.refund(order.id, amount);", "i5"),
        add("    return res.status(200).json({ refunded: amount });"),
        add("  }"),
        add('  res.status(409).json({ error: "Commande non remboursable" });'),
        add("});"),
        ctx(""),
        ctx("module.exports = router;"),
      ],
    },
  ],
  issues: [
    {
      id: "i1",
      title: "Injection SQL par concaténation des paramètres",
      category: "security",
      severity: "blocker",
      explanation: "`customerId` et `status` viennent de la query string et sont injectés tels quels dans la requête. Un attaquant peut envoyer `' OR '1'='1` et lire toutes les commandes de tous les clients, voire modifier la base.",
      fix: "Utiliser une requête paramétrée :\n```js\nconst { rows } = await db.query(\n  \"SELECT * FROM orders WHERE customer_id = $1 AND status = $2\",\n  [customerId, status]\n);\n```",
      lesson: "Ne jamais construire de SQL par concaténation ou template string : toujours des requêtes paramétrées.",
      hint: "Regardez comment les données de la requête HTTP arrivent jusqu'à la base.",
    },
    {
      id: "i2",
      title: "Requêtes N+1 sur les lignes de commande",
      category: "performance",
      severity: "major",
      explanation: "Une requête SQL est exécutée pour chaque commande. Pour un client de 300 commandes, cela fait 301 allers-retours vers la base : latence élevée et pool de connexions saturé en charge.",
      fix: "Charger toutes les lignes en une requête :\n```js\nconst ids = rows.map((o) => o.id);\nconst { rows: items } = await db.query(\n  \"SELECT * FROM order_items WHERE order_id = ANY($1)\",\n  [ids]\n);\n```\npuis regrouper en mémoire par `order_id`. Ajouter aussi une pagination.",
      lesson: "Une requête dans une boucle est un signal d'alerte : regrouper (IN/ANY, jointure) et paginer.",
      hint: "Comptez le nombre de requêtes exécutées pour un client qui a beaucoup de commandes.",
    },
    {
      id: "i3",
      title: "Numéro de carte et commande complète écrits dans les logs",
      category: "security",
      severity: "blocker",
      explanation: "Le numéro de carte (donnée PCI DSS) et l'objet commande (données personnelles) sont journalisés. Les logs sont copiés, indexés et conservés longtemps : c'est une fuite de données et une non-conformité PCI DSS / RGPD.",
      fix: "Ne journaliser que des identifiants techniques :\n```js\nlogger.info(\"Refund requested\", { orderId: order.id });\n```\nLe numéro de carte n'a d'ailleurs rien à faire dans cette route.",
      lesson: "Avant chaque log, se demander : contient-il une donnée personnelle, un secret ou une donnée de paiement ?",
      hint: "Une ligne écrit dans les journaux des informations qui ne devraient jamais y figurer.",
    },
    {
      id: "i4",
      title: "Affectation au lieu d'une comparaison",
      category: "bug",
      severity: "blocker",
      explanation: "`order.status = \"PAID\"` affecte la valeur au lieu de la comparer : la condition est toujours vraie. N'importe quelle commande (annulée, déjà remboursée…) peut être remboursée.",
      fix: "```js\nif (order.status === \"PAID\") {\n```",
      lesson: "Dans une condition, vérifier `===` ; un linter (`no-cond-assign`) détecte ce piège automatiquement.",
      hint: "Relisez attentivement l'opérateur utilisé dans la condition du remboursement.",
    },
    {
      id: "i5",
      title: "Appel de remboursement non attendu (await manquant)",
      category: "error-handling",
      severity: "major",
      explanation: "La promesse de `paymentGateway.refund` n'est pas attendue : la réponse 200 part avant le remboursement, et un échec de la passerelle devient une rejection non gérée. Le client croit être remboursé alors que ce n'est peut-être pas le cas.",
      fix: "```js\nawait paymentGateway.refund(order.id, amount);\n```\navec gestion d'erreur (try/catch → 502) et idéalement une clé d'idempotence.",
      lesson: "Toute promesse doit être attendue ou explicitement gérée ; activer `@typescript-eslint/no-floating-promises`.",
      hint: "Que se passe-t-il si la passerelle de paiement répond en erreur ?",
    },
  ],
  expectedVerdict: "request_changes" as const,
};

const PY_REVIEW = {
  title: "feat(billing): calcul des factures et relances",
  description:
    "## Pourquoi\nAutomatiser le calcul des montants TTC et l'envoi des factures.\n\n## Quoi\n- Ajout de lignes, calcul du total TTC\n- Recherche des factures d'un client\n- Envoi par e-mail et détection des retards\n\n## Tests\nUn test unitaire ajouté sur le calcul du total.",
  context: "Service de facturation d'un éditeur SaaS B2B. Les montants sont exprimés en euros avec 2 décimales et doivent être exacts au centime. Les dates d'échéance sont stockées en UTC (timezone-aware).",
  author: { name: "Inès B.", role: "Développeuse Python", avatar: "👩‍💻" },
  sourceBranch: "feature/billing-totals",
  targetBranch: "main",
  language: "python",
  files: [
    {
      path: "app/services/invoice_service.py",
      language: "python",
      startLine: 1,
      lines: [
        ctx("import logging"),
        add("from datetime import datetime"),
        ctx(""),
        ctx("logger = logging.getLogger(__name__)"),
        ctx(""),
        add(""),
        add("def add_line(invoice_id, label, amount, lines=[]):", "p1"),
        add('    lines.append({"invoice_id": invoice_id, "label": label, "amount": amount})'),
        add("    return lines"),
        add(""),
        add(""),
        add("def compute_total(lines, vat_rate=0.2):"),
        add("    total = 0.0"),
        add("    for line in lines:"),
        add('        total += float(line["amount"])', "p2"),
        add("    return round(total * (1 + vat_rate), 2)"),
        add(""),
        add(""),
        add("def find_customer_invoices(cursor, customer_name):"),
        add("    cursor.execute(f\"SELECT * FROM invoices WHERE customer = '{customer_name}'\")", "p3"),
        add("    return cursor.fetchall()"),
        add(""),
        add(""),
        add("def send_invoice(invoice, mailer):"),
        add("    try:"),
        add("        mailer.send(invoice.customer_email, invoice.pdf())"),
        add("    except:", "p4"),
        add("        pass", "p4"),
        add(""),
        add(""),
        add("def is_overdue(invoice):"),
        add("    return invoice.due_date < datetime.now()", "p5"),
      ],
    },
    {
      path: "tests/test_invoice_service.py",
      language: "python",
      startLine: 1,
      lines: [
        add("from app.services.invoice_service import compute_total"),
        add(""),
        add(""),
        add("def test_compute_total():"),
        add('    lines = [{"amount": "10.10"}, {"amount": "20.20"}]'),
        add("    assert compute_total(lines) == compute_total(lines)", "p6"),
      ],
    },
  ],
  issues: [
    {
      id: "p1",
      title: "Argument par défaut mutable",
      category: "bug",
      severity: "major",
      explanation: "La liste par défaut `lines=[]` est créée une seule fois à la définition de la fonction : elle est partagée entre tous les appels. Les lignes d'une facture se retrouvent dans la suivante.",
      fix: "```python\ndef add_line(invoice_id, label, amount, lines=None):\n    lines = [] if lines is None else lines\n```",
      lesson: "Jamais d'objet mutable (liste, dict, set) comme valeur par défaut d'un argument en Python.",
      hint: "Appelez mentalement `add_line` deux fois de suite sans passer `lines`.",
    },
    {
      id: "p2",
      title: "Montants monétaires calculés en flottants",
      category: "data",
      severity: "major",
      explanation: "Les flottants binaires ne représentent pas exactement 0,10 ou 0,20 : les sommes accumulent des erreurs d'arrondi (10,10 + 20,20 = 30,299999…). Sur des milliers de factures, les écarts au centime posent des problèmes comptables.",
      fix: "Utiliser `Decimal` de bout en bout :\n```python\nfrom decimal import Decimal, ROUND_HALF_UP\ntotal = sum(Decimal(line[\"amount\"]) for line in lines)\nreturn (total * (1 + Decimal(\"0.2\"))).quantize(Decimal(\"0.01\"), ROUND_HALF_UP)\n```",
      lesson: "Argent = Decimal (ou entiers en centimes), jamais float.",
      hint: "Le contexte précise que les montants doivent être exacts au centime.",
    },
    {
      id: "p3",
      title: "Injection SQL via f-string",
      category: "security",
      severity: "blocker",
      explanation: "Le nom du client est interpolé dans la requête : une valeur comme `x' OR '1'='1` expose toutes les factures, et d'autres charges permettent de modifier la base.",
      fix: "```python\ncursor.execute(\"SELECT * FROM invoices WHERE customer = %s\", (customer_name,))\n```",
      lesson: "Les paramètres SQL passent toujours par les placeholders du driver, jamais par une f-string.",
      hint: "Observez comment la requête de recherche est construite.",
    },
    {
      id: "p4",
      title: "Exception avalée silencieusement (except nu)",
      category: "error-handling",
      severity: "major",
      explanation: "`except: pass` capture tout, y compris `KeyboardInterrupt`, et masque l'échec d'envoi : la facture n'est pas envoyée, personne n'est prévenu, aucune relance possible.",
      fix: "```python\nexcept MailerError:\n    logger.exception(\"Échec d'envoi de la facture %s\", invoice.id)\n    raise\n```",
      lesson: "Ne jamais avaler une exception : capturer précisément, journaliser, propager ou compenser.",
      hint: "Que se passe-t-il si le serveur de messagerie est indisponible ?",
    },
    {
      id: "p5",
      title: "Comparaison d'une date UTC avec une date naïve",
      category: "data",
      severity: "major",
      explanation: "`datetime.now()` est naïf (sans fuseau) alors que `due_date` est timezone-aware : Python lève `TypeError` à la comparaison, et même corrigé naïvement, l'heure locale du serveur fausserait le calcul.",
      fix: "```python\nfrom datetime import datetime, timezone\nreturn invoice.due_date < datetime.now(timezone.utc)\n```",
      lesson: "Manipuler des dates timezone-aware en UTC partout ; `datetime.now()` sans fuseau est un signal d'alerte.",
      hint: "Relisez la phrase du contexte sur le stockage des dates.",
    },
    {
      id: "p6",
      title: "Test tautologique qui ne vérifie rien",
      category: "tests",
      severity: "minor",
      explanation: "Le test compare le résultat à lui-même : il passera toujours, même si le calcul est faux. Il donne une fausse impression de couverture.",
      fix: "```python\nassert compute_total(lines) == Decimal(\"36.36\")\n```\net ajouter des cas limites (liste vide, taux à 0).",
      lesson: "Un test doit comparer à une valeur attendue calculée indépendamment, et pouvoir échouer.",
      hint: "Ce test pourrait-il échouer un jour ?",
    },
  ],
  expectedVerdict: "request_changes" as const,
};

const JAVA_REVIEW = {
  title: "feat(accounts): virement entre comptes",
  description:
    "## Pourquoi\nPermettre les virements internes entre comptes d'un même client.\n\n## Quoi\n- `TransferService.transfer`\n- Comptage des virements quotidiens pour le plafond anti-fraude\n- Journalisation d'audit\n\n## Tests\nÀ venir dans une prochaine MR.",
  context: "Application Spring Boot d'une banque de détail. Les services sont des singletons appelés en parallèle par plusieurs threads. Un virement doit être atomique : débit et crédit réussissent ensemble ou pas du tout. Les devises sont des codes ISO (String).",
  author: { name: "Antoine D.", role: "Développeur Java", avatar: "👨‍💻" },
  sourceBranch: "feature/internal-transfer",
  targetBranch: "develop",
  language: "java",
  files: [
    {
      path: "src/main/java/com/acme/account/TransferService.java",
      language: "java",
      startLine: 1,
      lines: [
        ctx("package com.acme.account;"),
        ctx(""),
        ctx("import org.springframework.stereotype.Service;"),
        add("import java.util.HashMap;"),
        add("import java.util.Map;"),
        ctx(""),
        ctx("@Service"),
        ctx("public class TransferService {"),
        ctx(""),
        ctx("    private final AccountRepository accounts;"),
        add("    private final AuditClient auditClient;"),
        add("    private final Map<String, Integer> dailyCount = new HashMap<>();", "j1"),
        ctx(""),
        del("    public TransferService(AccountRepository accounts) {"),
        add("    public TransferService(AccountRepository accounts, AuditClient auditClient) {"),
        ctx("        this.accounts = accounts;"),
        add("        this.auditClient = auditClient;"),
        ctx("    }"),
        ctx(""),
        add("    public void transfer(String fromIban, String toIban, double amount) {", "j2", "j4"),
        add("        Account from = accounts.findByIban(fromIban);"),
        add("        Account to = accounts.findByIban(toIban);"),
        add("        if (from.getCurrency() == to.getCurrency()) {", "j3"),
        add("            from.debit(amount);"),
        add("            accounts.save(from);"),
        add("            to.credit(amount);"),
        add("            accounts.save(to);"),
        add("        }"),
        add("        dailyCount.merge(fromIban, 1, Integer::sum);"),
        add("        try {"),
        add("            auditClient.log(fromIban, toIban, amount);"),
        add("        } catch (Exception e) {", "j5"),
        add("        }", "j5"),
        add("    }"),
        ctx("}"),
      ],
    },
  ],
  issues: [
    {
      id: "j1",
      title: "HashMap partagée dans un bean singleton",
      category: "concurrency",
      severity: "major",
      explanation: "Le service est un singleton appelé par plusieurs threads : une `HashMap` modifiée en concurrence peut perdre des mises à jour ou se corrompre. Le plafond anti-fraude devient contournable. L'état est aussi perdu au redémarrage et non partagé entre instances.",
      fix: "Au minimum `ConcurrentHashMap` ; idéalement un compteur persistant (base ou cache distribué) avec expiration quotidienne.",
      lesson: "Pas d'état mutable non thread-safe dans un bean singleton ; se demander si l'état doit survivre au redémarrage et au scaling.",
      hint: "Combien de threads peuvent exécuter cette méthode en même temps ?",
    },
    {
      id: "j2",
      title: "Montant monétaire en double",
      category: "data",
      severity: "major",
      explanation: "Le type `double` ne représente pas exactement les décimales : des écarts de centimes apparaissent dans les soldes, inacceptables en contexte bancaire.",
      fix: "Utiliser `BigDecimal` (ou un type `Money`) avec une échelle et un mode d'arrondi explicites.",
      lesson: "Argent = BigDecimal ou montant entier en centimes, jamais float/double.",
      hint: "Regardez le type des paramètres de la méthode publique.",
    },
    {
      id: "j3",
      title: "Comparaison de chaînes avec ==",
      category: "bug",
      severity: "major",
      explanation: "`==` compare les références, pas le contenu : deux codes devise identiques chargés séparément sont considérés comme différents et le virement est ignoré silencieusement.",
      fix: "```java\nif (from.getCurrency().equals(to.getCurrency())) {\n```\n(ou `Objects.equals`), et lever une exception explicite si les devises diffèrent.",
      lesson: "En Java, comparer des objets avec `equals`, jamais `==`.",
      hint: "Comment Java compare-t-il deux objets String ?",
    },
    {
      id: "j4",
      title: "Virement non transactionnel",
      category: "design",
      severity: "blocker",
      explanation: "Débit et crédit sont deux sauvegardes indépendantes : si la seconde échoue (panne, contrainte), le compte source est débité sans que le compte cible soit crédité. De l'argent disparaît.",
      fix: "Annoter la méthode `@Transactional` et verrouiller les comptes (`SELECT … FOR UPDATE` ou verrou optimiste) pour éviter aussi les doubles débits concurrents.",
      lesson: "Toute opération qui modifie plusieurs enregistrements liés doit être atomique (transaction).",
      hint: "Que se passe-t-il si une panne survient entre les deux sauvegardes ?",
    },
    {
      id: "j5",
      title: "Exception d'audit avalée",
      category: "error-handling",
      severity: "major",
      explanation: "Le bloc catch vide masque l'échec de l'audit : en banque, un virement sans trace d'audit est une non-conformité réglementaire et rend toute investigation impossible.",
      fix: "Journaliser l'erreur et décider explicitement : soit faire échouer la transaction, soit publier l'événement d'audit via un mécanisme fiable (outbox).",
      lesson: "Un catch vide est presque toujours un bug : journaliser, propager ou compenser.",
      hint: "Que devient une erreur levée par le client d'audit ?",
    },
  ],
  expectedVerdict: "request_changes" as const,
};

const MOCK_REVIEWS: Record<string, unknown> = { javascript: JS_REVIEW, typescript: JS_REVIEW, python: PY_REVIEW, java: JAVA_REVIEW, kotlin: JAVA_REVIEW };

export function mockReview(language: string): ReviewExercise {
  return ReviewExerciseSchema.parse(MOCK_REVIEWS[language] ?? JS_REVIEW);
}

export function mockGradeReview(input: { exercise: ReviewExercise; comments: ReviewComment[]; preliminary: (string | null)[] }): ReviewGrading {
  const matched: ReviewGrading["matched"] = [];
  const unmatched: ReviewGrading["unmatched"] = [];
  input.comments.forEach((c, i) => {
    const issueId = input.preliminary[i];
    if (issueId) {
      const quality = c.text.length >= 60 ? 2 : c.text.length >= 20 ? 1 : 0;
      matched.push({
        commentIndex: i,
        issueId,
        quality,
        feedback: quality === 2 ? "Constat précis, impact et piste de correction clairs." : quality === 1 ? "Bon repérage ; précisez l'impact concret et une correction." : "Le problème est repéré, mais l'explication est trop succincte pour être actionnable.",
      });
    } else {
      unmatched.push({ commentIndex: i, verdict: "discutable", issueId: null, feedback: "Remarque qui ne correspond pas à un problème majeur identifié : étayez-la par un risque concret." });
    }
  });
  const found = new Set(matched.map((m) => m.issueId)).size;
  return {
    matched,
    unmatched,
    overall:
      found === input.exercise.issues.length
        ? "Revue complète : tous les pièges ont été repérés. Continuez à expliciter l'impact de chaque remarque, c'est ce qui convainc l'auteur·rice."
        : `Vous avez repéré ${found} problème(s) sur ${input.exercise.issues.length}. Parcourez la correction pour identifier vos angles morts, puis appliquez la checklist sur la prochaine MR.`,
    strengths: found > 0 ? ["Lecture attentive du diff", "Commentaires ancrés sur les bonnes lignes"] : ["Démarche engagée"],
    improvements: ["Vérifier systématiquement sécurité, gestion d'erreurs et données", "Proposer une correction concrète dans chaque commentaire"],
  };
}

/* ------------------------------------------------------------------ */
/* Mises en situation                                                  */
/* ------------------------------------------------------------------ */

type Quality = "excellent" | "bon" | "moyen" | "risque";
interface MockChoice {
  id: string;
  label: string;
  detail: string;
  quality: Quality;
  feedback: string;
  consequence: string;
  deltas: Record<string, number>;
}
interface MockTurn {
  narrative: string;
  messages: { characterId: string; text: string }[];
  documents: ScenarioDocument[];
  question: string;
  coachTip: string;
  expertNotes: string;
  choices: MockChoice[];
}
interface MockScenario {
  setup: Omit<ScenarioSetup, "firstTurn" | "totalTurns">;
  turns: MockTurn[];
  debrief: Omit<ScenarioDebrief, "outcome" | "headline">;
  replies: Record<string, string>;
}

const DEV_SCENARIO: MockScenario = {
  setup: {
    title: "Le paiement qui échoue un vendredi soir",
    pitch: "La version 3.8 est en production depuis une heure et les paiements par carte commencent à échouer.",
    emoji: "🚨",
    context:
      "Vous êtes développeur·se dans l'équipe **Paiements** d'une banque en ligne. Vendredi, 17 h 40 : la version 3.8 a été déployée à 16 h 30. Le support signale une hausse des échecs de paiement par carte. L'équipe d'exploitation est mobilisée, le Product Owner est sous pression.",
    objective: "Rétablir le service rapidement et proprement, limiter l'impact clients et éviter que l'incident se reproduise.",
    characters: [
      { id: "karim", name: "Karim Benali", role: "Product Owner Paiements", avatar: "👨‍💼" },
      { id: "lea", name: "Léa Dubois", role: "Ingénieure d'exploitation", avatar: "👩‍🔧" },
      { id: "thomas", name: "Thomas Roy", role: "Développeur senior", avatar: "🧑‍💻" },
    ],
    gauges: [
      { id: "clients", label: "Satisfaction clients", emoji: "🙂", value: 45 },
      { id: "stabilite", label: "Stabilité", emoji: "🛡️", value: 40 },
      { id: "confiance", label: "Confiance de l'équipe", emoji: "🤝", value: 60 },
    ],
    competencies: [
      { id: "diagnostic", label: "Diagnostic" },
      { id: "communication", label: "Communication" },
      { id: "qualite", label: "Qualité & rigueur" },
      { id: "risque", label: "Gestion du risque" },
    ],
    documents: [
      {
        kind: "log",
        title: "payment-api — erreurs depuis 17 h 12",
        content:
          "17:12:04 ERROR PaymentController - Payment failed\njava.lang.NullPointerException: Cannot invoke \"String.trim()\" because \"holderName\" is null\n    at CardTokenizer.tokenize(CardTokenizer.java:87)\n17:12:09 WARN  ThreeDSClient - timeout after 3000ms\n17:13:41 ERROR PaymentController - Payment failed\njava.lang.NullPointerException … (x 412)",
      },
      { kind: "metric", title: "Taux d'échec des paiements carte", content: "| Heure | Taux d'échec |\n|---|---|\n| 16:00 | 2,1 % |\n| 16:45 | 9,8 % |\n| 17:15 | 18,4 % |\n| 17:40 | 23,0 % |" },
    ],
  },
  turns: [
    {
      narrative: "Le canal #incident-paiements s'emballe. Les appels au support se multiplient et le taux d'échec continue de grimper.",
      messages: [
        { characterId: "lea", text: "Le taux d'échec est passé de 2 % à 23 % depuis le déploiement. Je peux faire un rollback vers la 3.7 en dix minutes si on me le demande." },
        { characterId: "karim", text: "Les clients ne peuvent plus payer ! Tu ne peux pas corriger directement en production ? Ça irait plus vite." },
      ],
      documents: [],
      question: "Quelle est votre première action ?",
      coachTip: "En incident, la priorité est de restaurer le service. Si une action réversible et maîtrisée existe, le diagnostic fin peut attendre.",
      expertNotes: "Rollback immédiat (réversible, préparé, rapide), communication claire, conservation des logs pour l'analyse.",
      choices: [
        { id: "a", label: "Demander le rollback immédiat vers la 3.7, puis analyser à froid", detail: "Léa l'exécute, vous conservez les logs.", quality: "excellent", feedback: "Excellent réflexe : le rollback est l'action la plus rapide et la plus sûre pour restaurer le service. Vous gardez les logs pour comprendre ensuite. Pensez à annoncer clairement la décision et l'heure de retour à la normale.", consequence: "À 17 h 55, la 3.7 est restaurée : le taux d'échec redescend à 2 %. Karim souffle, mais s'inquiète pour la fonctionnalité promise lundi.", deltas: { clients: 20, stabilite: 25, confiance: 10 } },
        { id: "b", label: "Corriger le bug directement sur le serveur de production", detail: "Patch à chaud, sans pipeline.", quality: "risque", feedback: "Risqué : une modification manuelle en production contourne les tests et la traçabilité, et peut aggraver l'incident. Le correctif n'existe dans aucune branche, il sera écrasé au prochain déploiement.", consequence: "Le patch corrige l'erreur, mais introduit un écart entre la production et le code source. Léa s'inquiète de la traçabilité.", deltas: { clients: 10, stabilite: -10, confiance: -15 } },
        { id: "c", label: "Reproduire le bug en local pendant 30 minutes avant d'agir", detail: "Comprendre avant de toucher à quoi que ce soit.", quality: "moyen", feedback: "La rigueur est louable, mais pendant ce temps les clients ne peuvent pas payer. Quand une action réversible existe, on restaure d'abord, on analyse ensuite.", consequence: "Trente minutes plus tard, vous tenez une piste, mais le taux d'échec a atteint 31 % et la direction est alertée.", deltas: { clients: -15, stabilite: -5, confiance: -5 } },
        { id: "d", label: "Désactiver le paiement par carte via le feature flag", detail: "Les autres moyens de paiement restent disponibles.", quality: "bon", feedback: "Bonne idée de limiter l'impact via un feature flag, mais vous coupez tous les paiements carte, y compris ceux qui fonctionnaient. Le rollback aurait restauré le service complet.", consequence: "Plus d'erreurs, mais les clients ne peuvent plus payer par carte. Les ventes chutent jusqu'à la correction.", deltas: { clients: -5, stabilite: 15, confiance: 5 } },
      ],
    },
    {
      narrative: "18 h 05. Le service est stabilisé. Les logs montrent une `NullPointerException` dans `CardTokenizer` quand le nom du porteur est absent, ce qui arrive avec les paiements Apple Pay.",
      messages: [
        { characterId: "karim", text: "La 3.8 contient la nouvelle offre promise au marketing pour lundi 9 h. Il faut la redéployer ce soir." },
        { characterId: "thomas", text: "Le correctif fait une ligne, mais ce module n'a quasiment pas de tests sur les wallets." },
      ],
      documents: [{ kind: "code", title: "CardTokenizer.java (ligne 87)", content: "```java\nString normalized = card.getHolderName().trim().toUpperCase();\n```" }],
      question: "Comment organisez-vous la correction et le redéploiement ?",
      coachTip: "Un correctif d'une ligne reste un changement en production : test qui reproduit le cas, revue, et redéploiement surveillé.",
      expertNotes: "Test de non-régression reproduisant le cas (holderName null), correctif, revue par un pair, redéploiement à un moment où la surveillance est possible.",
      choices: [
        { id: "a", label: "Écrire un test reproduisant le cas, corriger, faire relire et redéployer lundi 8 h sous surveillance", detail: "", quality: "excellent", feedback: "Démarche exemplaire : le test prouve la correction et protège contre la régression, la revue limite le risque, et le créneau de lundi 8 h permet une surveillance active avant 9 h.", consequence: "Lundi 8 h 20, la 3.8.1 est en production, surveillée par Léa. L'offre est disponible à 9 h. Le marketing est satisfait.", deltas: { clients: 10, stabilite: 15, confiance: 15 } },
        { id: "b", label: "Ajouter un try/catch global qui ignore l'erreur et redéployer ce soir", detail: "", quality: "risque", feedback: "Masquer l'exception ne corrige rien : les paiements concernés échoueront silencieusement ou avec des données incorrectes. C'est la pire combinaison : moins de visibilité, autant de risque.", consequence: "Le samedi, des paiements Apple Pay sont acceptés avec un token invalide et rejetés plus tard par la banque. Le problème est découvert lundi.", deltas: { clients: -20, stabilite: -20, confiance: -10 } },
        { id: "c", label: "Corriger et redéployer ce soir sans revue, c'est une ligne", detail: "", quality: "moyen", feedback: "Le correctif est probablement juste, mais sans test ni revue rien ne le garantit, et un déploiement un vendredi soir sans surveillance expose à un nouvel incident.", consequence: "Le déploiement passe, mais personne ne surveille le week-end. Par chance, tout fonctionne… cette fois.", deltas: { clients: 5, stabilite: -5, confiance: -5 } },
        { id: "d", label: "Corriger avec test et revue, puis redéployer ce soir si Léa peut surveiller", detail: "", quality: "bon", feedback: "Bonne rigueur technique. Le redéploiement le soir même reste plus risqué qu'un créneau en heures ouvrées, mais la surveillance de Léa le rend acceptable.", consequence: "À 20 h 30, la 3.8.1 est déployée. Léa surveille une heure, tout est stable.", deltas: { clients: 10, stabilite: 10, confiance: 5 } },
      ],
    },
    {
      narrative: "Lundi, la direction demande un retour sur l'incident et des garanties pour la suite.",
      messages: [{ characterId: "karim", text: "La direction veut savoir ce qui s'est passé et ce qu'on change. Tu peux préparer quelque chose ?" }],
      documents: [],
      question: "Que proposez-vous pour éviter que cela se reproduise ?",
      coachTip: "Un bon post-mortem cherche des causes systémiques, pas des coupables, et débouche sur des actions mesurables.",
      expertNotes: "Post-mortem sans blâme : chronologie, cause racine, actions (tests wallets, alerte sur taux d'échec, déploiement progressif), responsables et échéances.",
      choices: [
        { id: "a", label: "Animer un post-mortem sans recherche de coupable, avec des actions concrètes et suivies", detail: "Tests wallets, alerte sur le taux d'échec, déploiement progressif (canary).", quality: "excellent", feedback: "Parfait : vous traitez les causes systémiques (couverture de tests, détection, mode de déploiement) et instaurez un climat où l'on peut parler des erreurs.", consequence: "Les actions sont planifiées et suivies. Trois mois plus tard, une alerte détecte une anomalie en cinq minutes, avant tout impact client.", deltas: { clients: 10, stabilite: 20, confiance: 20 } },
        { id: "b", label: "Interdire les déploiements le vendredi", detail: "", quality: "moyen", feedback: "Mesure de bon sens à court terme, mais elle ne traite pas la cause : le bug serait passé un mardi tout autant.", consequence: "La règle est adoptée, mais les incidents se déplacent simplement en début de semaine.", deltas: { clients: 0, stabilite: 5, confiance: 0 } },
        { id: "c", label: "Identifier l'auteur du code fautif pour qu'il fasse plus attention", detail: "", quality: "risque", feedback: "La recherche de coupable détruit la confiance et pousse à cacher les erreurs. Le problème est le processus qui a laissé passer le bug.", consequence: "L'ambiance se dégrade, les développeurs deviennent réticents à déployer. La cause racine reste en place.", deltas: { clients: 0, stabilite: -5, confiance: -25 } },
        { id: "d", label: "Ajouter le test manquant et clore le sujet", detail: "", quality: "bon", feedback: "Le test est nécessaire, mais insuffisant : la détection (alerting) et la limitation d'impact (déploiement progressif) n'ont pas été traitées.", consequence: "Ce cas précis ne reviendra pas, mais le prochain incident sera détecté aussi tard.", deltas: { clients: 5, stabilite: 10, confiance: 5 } },
      ],
    },
  ],
  debrief: {
    summary: "Ce scénario évaluait votre capacité à gérer un incident de production : restaurer, corriger proprement, puis apprendre de l'incident.",
    bestApproach: "1. **Restaurer** : rollback immédiat, action réversible et préparée.\n2. **Communiquer** : point de situation clair aux parties prenantes.\n3. **Corriger** : test qui reproduit le cas, correctif, revue, redéploiement surveillé en heures ouvrées.\n4. **Apprendre** : post-mortem sans blâme et actions systémiques (tests, alerting, canary).",
    strengths: [],
    improvements: [],
    keyLessons: ["Restaurer d'abord, diagnostiquer ensuite", "Pas de modification manuelle en production", "Tout correctif commence par un test qui reproduit le problème", "Post-mortem sans blâme, actions mesurables"],
  },
  replies: {
    karim: "Ce que je veux, c'est que les clients puissent payer. Pour la 3.8, le marketing a communiqué sur lundi 9 h, c'est ma contrainte principale.",
    lea: "Le rollback est prêt : la 3.7 est encore dans le registre et la base n'a pas changé de schéma. Dix minutes, sans risque.",
    thomas: "J'ai écrit `CardTokenizer` il y a deux ans. Les wallets ne fournissent pas toujours le nom du porteur, c'est un cas qu'on n'a jamais testé.",
  },
};

const LEAD_SCENARIO: MockScenario = {
  setup: {
    title: "Le sprint qui déraille",
    pitch: "À trois jours de la démo au sponsor, la user story clé n'avance plus et l'équipe se tend.",
    emoji: "🧭",
    context:
      "Vous êtes **lead développeur·se** d'une équipe de six personnes sur l'application de souscription d'assurance habitation. Mi-sprint, la user story « calcul du tarif » est indispensable à la démo de vendredi devant le sponsor. Le module de tarification est connu pour sa dette technique.",
    objective: "Tenir un engagement réaliste pour la démo sans sacrifier la qualité ni l'équipe.",
    characters: [
      { id: "nadia", name: "Nadia Leroy", role: "Product Owner", avatar: "👩‍💼" },
      { id: "hugo", name: "Hugo Petit", role: "Développeur junior", avatar: "🧑‍💻" },
      { id: "marc", name: "Marc Lefèvre", role: "Architecte", avatar: "🧔" },
    ],
    gauges: [
      { id: "delai", label: "Délai", emoji: "📅", value: 45 },
      { id: "qualite", label: "Qualité", emoji: "🧪", value: 55 },
      { id: "equipe", label: "Climat d'équipe", emoji: "🌤️", value: 50 },
    ],
    competencies: [
      { id: "leadership", label: "Leadership" },
      { id: "arbitrage", label: "Arbitrage" },
      { id: "technique", label: "Expertise technique" },
      { id: "communication", label: "Communication" },
    ],
    documents: [
      { kind: "chat", title: "Daily d'avant-hier", content: "**Hugo** : Calcul du tarif, ça avance, presque fini 👍\n**Nadia** : Super, on pourra le montrer vendredi alors !" },
      { kind: "metric", title: "Burndown du sprint", content: "| Jour | Points restants | Idéal |\n|---|---|---|\n| J1 | 34 | 34 |\n| J3 | 30 | 24 |\n| J5 | 29 | 17 |" },
    ],
  },
  turns: [
    {
      narrative: "Daily de 9 h 30. Hugo annonce pour la troisième fois que la story est « presque finie », mais sa merge request est toujours vide.",
      messages: [{ characterId: "hugo", text: "Ça avance, il me reste quelques détails sur les cas particuliers." }, { characterId: "nadia", text: "Parfait, on compte sur toi pour vendredi !" }],
      documents: [],
      question: "Que faites-vous ?",
      coachTip: "Un blocage non exprimé est souvent un problème de sécurité psychologique, pas de compétence.",
      expertNotes: "Échange privé et bienveillant, proposition d'aide concrète (pair programming), sans exposer Hugo devant l'équipe.",
      choices: [
        { id: "a", label: "Proposer à Hugo une session de pair programming juste après le daily", detail: "Sans le mettre en difficulté devant l'équipe.", quality: "excellent", feedback: "Très bon réflexe : vous transformez un signal faible en aide concrète, sans exposer Hugo. Le pair programming permet aussi de mesurer le reste à faire réel.", consequence: "En binôme, Hugo avoue être bloqué depuis deux jours sur un couplage caché du module tarif. Vous comprenez l'ampleur du problème.", deltas: { delai: 10, qualite: 5, equipe: 15 } },
        { id: "b", label: "Lui demander devant l'équipe pourquoi rien n'avance", detail: "", quality: "risque", feedback: "Mettre quelqu'un en difficulté en public dégrade la confiance et incite à cacher encore davantage les problèmes.", consequence: "Hugo se ferme. L'équipe est mal à l'aise et vous n'avez toujours pas d'information fiable sur l'avancement.", deltas: { delai: 0, qualite: 0, equipe: -25 } },
        { id: "c", label: "Reprendre vous-même la story ce soir", detail: "", quality: "moyen", feedback: "Vous sécurisez peut-être la démo, mais vous court-circuitez Hugo, vous vous épuisez et l'équipe n'apprend rien.", consequence: "Vous travaillez tard et découvrez seul·e l'ampleur de la dette. Hugo se sent dépossédé.", deltas: { delai: 5, qualite: 0, equipe: -10 } },
        { id: "d", label: "Demander à Hugo en privé où il en est et s'il a besoin d'aide", detail: "", quality: "bon", feedback: "Bonne démarche, discrète et respectueuse. Proposer d'emblée une aide concrète aurait accéléré la levée du blocage.", consequence: "Hugo admet des difficultés sans entrer dans le détail. Vous convenez de faire un point technique dans l'après-midi.", deltas: { delai: 5, qualite: 0, equipe: 10 } },
      ],
    },
    {
      narrative: "Le module de tarification n'a aucun test et un couplage caché avec la gestion des remises. Finir proprement prend trois jours ; un contournement rapide, un jour.",
      messages: [{ characterId: "nadia", text: "La démo doit absolument montrer le calcul du tarif, le sponsor l'attend depuis deux sprints." }, { characterId: "hugo", text: "Je peux faire un if spécial pour la démo, mais ce sera fragile." }],
      documents: [],
      question: "Comment arbitrez-vous ?",
      coachTip: "Votre rôle n'est pas de décider seul·e mais d'éclairer la décision avec des options chiffrées.",
      expertNotes: "Présenter au PO des options chiffrées (contournement + dette tracée, réduction de périmètre, report) avec risques ; décider ensemble ; tracer la dette.",
      choices: [
        { id: "a", label: "Présenter à Nadia les options chiffrées et décider avec elle", detail: "Contournement + dette tracée, périmètre réduit, report.", quality: "excellent", feedback: "Exactement le rôle d'un·e lead : rendre visibles les compromis et permettre au PO de décider en connaissance de cause.", consequence: "Nadia choisit un périmètre réduit propre (un seul produit d'assurance) et prévient le sponsor. La démo est réaliste.", deltas: { delai: 15, qualite: 15, equipe: 10 } },
        { id: "b", label: "Faire le contournement sans en parler", detail: "", quality: "risque", feedback: "La démo passera peut-être, mais vous créez une dette invisible et une fausse impression d'avancement chez le sponsor.", consequence: "La démo impressionne… puis le sponsor demande la mise en production le mois suivant. La dette explose.", deltas: { delai: 10, qualite: -25, equipe: -5 } },
        { id: "c", label: "Refuser la démo tant que le module n'est pas refactoré", detail: "", quality: "moyen", feedback: "La qualité compte, mais un refus sans alternative ferme le dialogue et ignore l'enjeu métier.", consequence: "Nadia escalade auprès de votre manager. La relation se tend.", deltas: { delai: -15, qualite: 10, equipe: -5 } },
        { id: "d", label: "Livrer un périmètre réduit mais propre, en prévenant Nadia", detail: "", quality: "bon", feedback: "Bon compromis technique, communiqué de façon transparente. Associer Nadia à la décision plutôt que l'informer aurait renforcé la relation.", consequence: "La démo montre un produit sur trois, de bonne qualité. Nadia aurait aimé être consultée plus tôt.", deltas: { delai: 10, qualite: 10, equipe: 5 } },
      ],
    },
    {
      narrative: "La démo s'est bien passée. Marc, l'architecte, veut imposer une réécriture complète du module tarif au prochain sprint. L'équipe est partagée.",
      messages: [{ characterId: "marc", text: "Ce module est irrécupérable. On le réécrit entièrement, c'est la seule option sérieuse." }],
      documents: [],
      question: "Quelle stratégie proposez-vous pour le module de tarification ?",
      coachTip: "Les réécritures complètes sont risquées et longues ; cherchez une stratégie incrémentale vérifiable.",
      expertNotes: "Refactoring incrémental guidé par des tests de caractérisation (golden master), décision formalisée dans un ADR, implication de l'équipe.",
      choices: [
        { id: "a", label: "Refactoring incrémental guidé par des tests de caractérisation, décision tracée dans un ADR", detail: "", quality: "excellent", feedback: "Approche mature : les tests de caractérisation sécurisent le comportement existant, l'incrémental limite le risque et l'ADR rend la décision explicite et partagée.", consequence: "En deux sprints, le module est couvert à 80 % et le couplage avec les remises est supprimé, sans interruption des livraisons.", deltas: { delai: 10, qualite: 25, equipe: 15 } },
        { id: "b", label: "Accepter la réécriture complète", detail: "", quality: "moyen", feedback: "La réécriture complète gèle les évolutions et risque de perdre des règles métier implicites. Elle n'est pas exclue, mais elle mérite d'être comparée à d'autres options.", consequence: "Trois sprints plus tard, la réécriture n'est pas terminée et des règles de remise ont été oubliées.", deltas: { delai: -20, qualite: 5, equipe: -5 } },
        { id: "c", label: "Laisser le sujet de côté, la démo est passée", detail: "", quality: "risque", feedback: "La dette ne disparaît pas parce que l'urgence est passée : elle ralentira chaque évolution.", consequence: "Chaque nouvelle story sur le tarif prend deux fois plus de temps. L'équipe se démotive.", deltas: { delai: -10, qualite: -20, equipe: -10 } },
        { id: "d", label: "Organiser un atelier technique pour comparer les options avec l'équipe", detail: "", quality: "bon", feedback: "Excellente démarche collective. Il reste à orienter l'atelier vers une décision tracée et une stratégie incrémentale.", consequence: "L'atelier fait émerger l'idée d'un refactoring progressif, adoptée par la majorité.", deltas: { delai: 5, qualite: 15, equipe: 15 } },
      ],
    },
  ],
  debrief: {
    summary: "Ce scénario évaluait votre posture de lead : détecter les signaux faibles, éclairer les arbitrages et traiter la dette technique sans tout arrêter.",
    bestApproach: "1. **Détecter** le blocage et aider sans exposer (pair programming).\n2. **Éclairer** le PO avec des options chiffrées et décider ensemble.\n3. **Tracer** la dette et la traiter de façon incrémentale, sécurisée par des tests de caractérisation, décision documentée dans un ADR.",
    strengths: [],
    improvements: [],
    keyLessons: ["Un blocage caché est un signal de sécurité psychologique", "Le lead éclaire la décision, le PO arbitre", "Refactoring incrémental plutôt que réécriture complète", "Toute dette assumée doit être tracée"],
  },
  replies: {
    nadia: "Le sponsor a validé le budget de la phase 2 sous réserve de voir le tarif vendredi. Un seul produit me suffirait si c'est fiable.",
    hugo: "Honnêtement, je ne comprends pas pourquoi le calcul change quand on applique une remise. Je n'osais pas le dire.",
    marc: "Ce module date de 2015, sans tests. Une réécriture prendrait au moins trois sprints, mais au moins on repartirait sur des bases saines.",
  },
};

const BA_SCENARIO: MockScenario = {
  setup: {
    title: "« Je veux un export Excel de tout »",
    pitch: "La directrice des opérations réclame un export complet des dossiers sinistres pour vendredi.",
    emoji: "📊",
    context:
      "Vous êtes **Business Analyst** sur le portail de gestion des sinistres d'un assureur. La directrice des opérations demande « un export Excel de tous les dossiers, avec toutes les colonnes, pour vendredi ». La base compte deux millions de dossiers, dont des données de santé.",
    objective: "Comprendre le vrai besoin, proposer une solution utile et conforme, et la formaliser pour l'équipe.",
    characters: [
      { id: "claire", name: "Claire Morel", role: "Directrice des opérations", avatar: "👩‍💼" },
      { id: "julien", name: "Julien Faure", role: "Product Owner", avatar: "🧑‍💼" },
      { id: "samir", name: "Samir Haddad", role: "Délégué à la protection des données", avatar: "🛡️" },
    ],
    gauges: [
      { id: "metier", label: "Satisfaction métier", emoji: "🤝", value: 50 },
      { id: "conformite", label: "Conformité", emoji: "⚖️", value: 60 },
      { id: "faisabilite", label: "Faisabilité", emoji: "🛠️", value: 55 },
    ],
    competencies: [
      { id: "ecoute", label: "Écoute & questionnement" },
      { id: "analyse", label: "Analyse du besoin" },
      { id: "conformite", label: "Conformité & risques" },
      { id: "redaction", label: "Formalisation" },
    ],
    documents: [
      { kind: "email", title: "Demande urgente — export sinistres", content: "**De :** Claire Morel\n**À :** Équipe portail sinistres\n**Objet :** Export\n\nBonjour,\nJ'ai besoin d'un export Excel de tous les dossiers sinistres, avec toutes les colonnes, pour vendredi.\nMerci !" },
      { kind: "spec", title: "Fiche données — dossiers sinistres", content: "- 2,1 millions de dossiers\n- 64 colonnes dont : nom, téléphone, IBAN, **certificats médicaux** (données de santé)\n- Tableau de bord existant : nombre de dossiers ouverts par agence" },
    ],
  },
  turns: [
    {
      narrative: "Vous obtenez trente minutes avec Claire entre deux réunions.",
      messages: [{ characterId: "claire", text: "C'est simple : je veux tout dans Excel, je me débrouillerai. Vendredi, c'est possible ?" }],
      documents: [],
      question: "Comment démarrez-vous l'entretien ?",
      coachTip: "Une solution exprimée par le métier cache presque toujours un besoin. Cherchez la décision qu'il veut prendre.",
      expertNotes: "Questionner l'usage : quelle décision, quelle fréquence, quelles données minimales ; reformuler ; ne pas s'engager sur la solution.",
      choices: [
        { id: "a", label: "Interroger Claire sur l'usage : quelle décision veut-elle prendre, à quelle fréquence, avec quelles données ?", detail: "", quality: "excellent", feedback: "Très bonne posture : vous remontez de la solution exprimée au besoin réel, ce qui ouvre des options plus simples et plus sûres.", consequence: "Claire explique qu'elle veut suivre chaque semaine les délais de traitement par agence pour ajuster les effectifs.", deltas: { metier: 15, conformite: 5, faisabilite: 15 } },
        { id: "b", label: "Rédiger la user story « export Excel de tous les dossiers » pour tenir vendredi", detail: "", quality: "risque", feedback: "Vous transformez une demande en spécification sans l'analyser : risque RGPD majeur (données de santé), volumétrie ingérable dans Excel, et un besoin probablement mal servi.", consequence: "L'équipe découvre qu'Excel ne gère pas deux millions de lignes ; Samir bloque la demande pour non-conformité.", deltas: { metier: 5, conformite: -25, faisabilite: -20 } },
        { id: "c", label: "Répondre que c'est impossible à cause du RGPD", detail: "", quality: "moyen", feedback: "La contrainte est réelle, mais un refus sec ferme le dialogue. Votre rôle est de trouver une solution conforme au besoin.", consequence: "Claire est agacée et menace de passer par une autre équipe.", deltas: { metier: -20, conformite: 10, faisabilite: 0 } },
        { id: "d", label: "Lui présenter les 64 colonnes et lui demander lesquelles garder", detail: "", quality: "bon", feedback: "Réduire le périmètre est utile, mais vous restez dans la logique de l'export. Comprendre l'usage d'abord aurait été plus efficace.", consequence: "Claire coche 20 colonnes, dont des données personnelles « au cas où ». Le besoin réel reste flou.", deltas: { metier: 5, conformite: -5, faisabilite: 5 } },
      ],
    },
    {
      narrative: "Le vrai besoin émerge : suivre chaque lundi le délai moyen de traitement par agence et par type de sinistre. Julien rappelle qu'un tableau de bord existe déjà.",
      messages: [{ characterId: "julien", text: "Le tableau de bord affiche déjà le nombre de dossiers par agence. Ajouter des délais, c'est faisable en un sprint." }, { characterId: "samir", text: "Je rappelle que les données de santé ne doivent pas sortir du système sans nécessité démontrée." }],
      documents: [],
      question: "Quelle solution proposez-vous ?",
      coachTip: "Privilégiez la solution la plus simple qui sert la décision, avec le minimum de données personnelles.",
      expertNotes: "Indicateur agrégé hebdomadaire par agence et type, sans données personnelles, dans le tableau de bord existant, validé par un prototype avec Claire ; minimisation des données (RGPD).",
      choices: [
        { id: "a", label: "Un indicateur agrégé hebdomadaire par agence, sans données personnelles, dans le tableau de bord existant, validé par un prototype", detail: "", quality: "excellent", feedback: "Solution exemplaire : elle sert directement la décision, respecte la minimisation des données et s'appuie sur l'existant. Le prototype sécurise l'adhésion de Claire.", consequence: "Claire valide la maquette en dix minutes : « C'est exactement ce dont j'ai besoin. » Samir donne son accord.", deltas: { metier: 20, conformite: 20, faisabilite: 15 } },
        { id: "b", label: "Garder l'export complet, protégé par un mot de passe", detail: "", quality: "risque", feedback: "Un mot de passe sur un fichier ne règle ni la minimisation des données ni la volumétrie : les données de santé circulent toujours.", consequence: "Samir s'oppose formellement. Le projet est bloqué et escaladé.", deltas: { metier: 0, conformite: -25, faisabilite: -10 } },
        { id: "c", label: "Un export filtré des dossiers en retard, avec nom et téléphone des assurés", detail: "", quality: "moyen", feedback: "Plus ciblé, mais les données personnelles ne sont pas nécessaires pour piloter les effectifs.", consequence: "Samir demande une analyse d'impact ; le délai s'allonge de trois semaines.", deltas: { metier: 5, conformite: -10, faisabilite: 5 } },
        { id: "d", label: "Ajouter des filtres au tableau de bord sans valider avec Claire", detail: "", quality: "bon", feedback: "Bonne direction technique, mais sans validation par l'utilisatrice, vous risquez de livrer à côté.", consequence: "Le livrable est conforme, mais Claire ne retrouve pas la vue par type de sinistre dont elle avait besoin.", deltas: { metier: 5, conformite: 10, faisabilite: 10 } },
      ],
    },
    {
      narrative: "Il faut maintenant formaliser le besoin pour l'équipe de développement.",
      messages: [{ characterId: "julien", text: "Tu peux rédiger la story pour l'affinage de demain ?" }],
      documents: [],
      question: "Quelle formulation retenez-vous ?",
      coachTip: "Une bonne user story est centrée utilisateur, porte la valeur, et ses critères d'acceptation sont testables.",
      expertNotes: "Story avec persona, besoin, valeur ; règles de calcul explicites (délai = date de clôture - date de déclaration, jours ouvrés ?) ; critères Gherkin, cas limites.",
      choices: [
        { id: "a", label: "« En tant que directrice des opérations, je veux consulter chaque lundi le délai moyen de traitement par agence et par type de sinistre, afin d'ajuster les effectifs » + règles de calcul et critères Gherkin", detail: "", quality: "excellent", feedback: "Story complète et testable : persona, besoin, valeur, règles de calcul explicites et critères d'acceptation. L'équipe peut estimer et tester sans ambiguïté.", consequence: "L'affinage dure quinze minutes ; la story est estimée et planifiée au prochain sprint.", deltas: { metier: 15, conformite: 5, faisabilite: 20 } },
        { id: "b", label: "« Créer un tableau de bord des sinistres »", detail: "", quality: "risque", feedback: "Trop vague : ni utilisateur, ni valeur, ni critère d'acceptation. L'équipe devra tout redécouvrir.", consequence: "L'affinage tourne en rond pendant une heure ; la story est renvoyée en analyse.", deltas: { metier: -10, conformite: 0, faisabilite: -15 } },
        { id: "c", label: "« En tant qu'utilisateur, je veux un export afin d'avoir les données »", detail: "", quality: "moyen", feedback: "Le format est respecté, mais le contenu revient à la demande initiale et n'exprime ni le vrai besoin ni la valeur.", consequence: "L'équipe s'interroge sur la cohérence avec l'analyse faite. Il faut réécrire.", deltas: { metier: -5, conformite: -5, faisabilite: -5 } },
        { id: "d", label: "Une story correcte, avec les critères d'acceptation à préciser pendant le sprint", detail: "", quality: "bon", feedback: "Bonne base, mais des critères d'acceptation absents laissent la place aux interprétations, notamment sur la règle de calcul du délai.", consequence: "Pendant le sprint, un débat surgit sur les jours ouvrés ; la livraison prend deux jours de retard.", deltas: { metier: 5, conformite: 0, faisabilite: 5 } },
      ],
    },
  ],
  debrief: {
    summary: "Ce scénario évaluait votre capacité à transformer une demande de solution en besoin réel, puis en spécification conforme et testable.",
    bestApproach: "1. **Questionner l'usage** : quelle décision, quelle fréquence, quelles données.\n2. **Proposer** la solution la plus simple qui sert cette décision, en appliquant la minimisation des données.\n3. **Valider** par un prototype avec l'utilisatrice.\n4. **Formaliser** une user story avec valeur, règles de calcul et critères d'acceptation testables.",
    strengths: [],
    improvements: [],
    keyLessons: ["Derrière une solution exprimée, chercher la décision à éclairer", "Minimiser les données personnelles dès la conception", "Valider par un prototype avant de spécifier", "Des critères d'acceptation testables évitent les débats en sprint"],
  },
  replies: {
    claire: "Chaque lundi, je dois répartir mes gestionnaires entre les agences. Aujourd'hui je le fais au feeling, et les délais explosent dans certaines régions.",
    julien: "Le tableau de bord tourne sur l'entrepôt de données, rafraîchi chaque nuit. Ajouter un indicateur agrégé, c'est simple.",
    samir: "Un indicateur agrégé ne pose aucun problème. Un fichier avec des certificats médicaux qui circule par mail, c'est non.",
  },
};

const MOCK_SCENARIOS: Record<ScenarioRole, MockScenario> = { dev: DEV_SCENARIO, "lead-dev": LEAD_SCENARIO, ba: BA_SCENARIO };

function toTurn(t: MockTurn): ScenarioTurn {
  return {
    narrative: t.narrative,
    messages: t.messages,
    documents: t.documents,
    question: t.question,
    coachTip: t.coachTip,
    expertNotes: t.expertNotes,
    choices: t.choices.map(({ id, label, detail, quality }) => ({ id, label, detail, quality })),
  };
}

export function mockScenario(role: ScenarioRole): ScenarioSetup {
  const s = MOCK_SCENARIOS[role];
  return ScenarioSetupSchema.parse({ ...s.setup, totalTurns: s.turns.length, firstTurn: toTurn(s.turns[0]) });
}

const POINTS: Record<Quality, number> = { excellent: 10, bon: 7, moyen: 4, risque: 1 };

function findMock(state: ScenarioState): MockScenario | null {
  return Object.values(MOCK_SCENARIOS).find((s) => s.setup.title === state.setup.title) ?? null;
}

export function mockPlayTurn(state: ScenarioState, isLast: boolean): TurnOutcome {
  const mock = findMock(state);
  const index = state.turns.length - 1;
  const current = state.turns[index];
  const mockTurn = mock?.turns[index];
  const choice = current.answer?.choiceId ? mockTurn?.choices.find((c) => c.id === current.answer?.choiceId) : undefined;
  const freeText = current.answer?.text ?? "";
  const quality: Quality = choice?.quality ?? (freeText.length > 120 ? "bon" : "moyen");
  const points = POINTS[quality] + (choice && freeText.length > 40 ? 0.5 : 0);
  const evaluation = {
    quality,
    points: Math.min(10, points),
    feedback:
      choice?.feedback ??
      `Votre réponse libre montre une réflexion personnelle. Pour l'enrichir, comparez-la à l'approche d'un·e expert·e : ${current.turn.expertNotes}`,
    consequence: choice?.consequence ?? "La situation évolue au fil de votre décision ; vos interlocuteurs attendent la suite.",
    gaugeDeltas: state.setup.gauges.map((g) => ({ id: g.id, delta: choice?.deltas[g.id] ?? (quality === "bon" ? 5 : 0) })),
    competencyScores: state.setup.competencies.map((c, i) => ({ id: c.id, score: Math.max(0, Math.min(10, POINTS[quality] - (i % 2))) })),
  };
  if (!isLast) {
    const next = mock?.turns[index + 1];
    return { evaluation, nextTurn: next ? toTurn(next) : toTurn(mockTurn ?? DEV_SCENARIO.turns[0]), debrief: null };
  }
  const all = [...state.turns.slice(0, -1).map((t) => t.evaluation?.points ?? 0), evaluation.points];
  const avg = all.reduce((a, b) => a + b, 0) / all.length;
  const outcome = avg >= 7.5 ? "success" : avg >= 5 ? "partial" : "failure";
  const base = mock?.debrief ?? DEV_SCENARIO.debrief;
  return {
    evaluation,
    nextTurn: null,
    debrief: {
      outcome,
      headline: outcome === "success" ? "Situation maîtrisée avec brio" : outcome === "partial" ? "Objectif atteint, avec des marges de progrès" : "Une situation qui vous a échappé… pour cette fois",
      summary: base.summary,
      bestApproach: base.bestApproach,
      strengths: outcome === "failure" ? ["Engagement dans la résolution"] : ["Décisions argumentées", "Prise en compte des parties prenantes"],
      improvements: outcome === "success" ? ["Anticiper encore davantage la communication"] : ["Identifier l'action réversible la plus sûre", "Rendre les compromis visibles avant de décider"],
      keyLessons: base.keyLessons,
    },
  };
}

export function mockAsk(state: ScenarioState, characterId: string): string {
  const mock = findMock(state);
  return mock?.replies[characterId] ?? "Bonne question. Je n'ai pas tous les éléments, mais je peux vous dire que le temps presse et que nous comptons sur vous.";
}
