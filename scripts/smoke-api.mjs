// Test de fumée de bout en bout de l'API (mode démo conseillé : LLM_MODE=mock).
// Usage : node scripts/smoke-api.mjs [baseUrl] — nécessite ADMIN_API_KEY dans l'environnement.
// Avec AUTH_MODE=sso et AUTH_TRUSTED_HEADER=x-user côté serveur, SMOKE_TRUSTED_HEADER=x-user simule des identités SSO
// (vérifie notamment le bannissement, qui exige des identités durables).
const BASE = process.argv[2] ?? process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const ADMIN_KEY = process.env.ADMIN_API_KEY ?? "";
const TRUSTED_HEADER = process.env.SMOKE_TRUSTED_HEADER?.trim().toLowerCase() || null;
const PROXY_SIGNATURE = process.env.SMOKE_PROXY_SIGNATURE || "";
const RUN_ID = crypto.randomUUID().slice(0, 8);
let failures = 0;
let passes = 0;

function session(name) {
  const cookies = new Map();
  const identity = TRUSTED_HEADER ? {
    [TRUSTED_HEADER]: `smoke-${name.toLowerCase()}-${RUN_ID}@example.test`,
    ...(PROXY_SIGNATURE ? { "X-Auth-Proxy-Signature": PROXY_SIGNATURE } : {}),
  } : {};
  async function call(method, path, body, headers = {}) {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { ...identity, ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookies.size ? { Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join("; ") } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) {
      const pair = c.split(";")[0];
      const separator = pair.indexOf("=");
      if (separator > 0) cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, data };
  }
  return { name, call };
}

function check(label, condition, detail = "") {
  if (condition) {
    passes++;
    console.log(`  ✓ ${label}`);
  } else {
    failures++;
    console.log(`  ✗ ${label} ${detail}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const admin = (path, body, extra = {}) =>
  fetch(`${BASE}/api/v1${path}`, { method: body === undefined ? "GET" : "POST", headers: { Authorization: `Bearer ${ADMIN_KEY}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...extra }, body: body !== undefined ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));

async function main() {
  console.log(`Base : ${BASE}`);
  const a = session("A");
  const b = session("B");

  console.log("\n▶ Profil et économie");
  const meA = await a.call("GET", "/api/v1/me");
  check("GET /me (A)", meA.status === 200 && meA.data.user?.id, JSON.stringify(meA.data));
  const meB = await b.call("GET", "/api/v1/me");
  check("GET /me (B)", meB.status === 200 && meB.data.user?.id !== meA.data.user?.id);
  const uidA = meA.data.user.id;
  const uidB = meB.data.user.id;

  const unauth = await fetch(`${BASE}/api/v1/admin/overview`, { headers: { Authorization: "Bearer wrong-key-wrong-key-wrong-key" } });
  check("Admin refusé avec une mauvaise clé (401)", unauth.status === 401);
  const credit = await admin("/admin/rewards", { userId: uidA, coins: 3000, reason: "Test de fumée" }, { "Idempotency-Key": `smoke-${uidA}` });
  check("Crédit admin 3000 gemmes", credit.status === 201, JSON.stringify(credit.data));
  const replay = await admin("/admin/rewards", { userId: uidA, coins: 3000, reason: "Test de fumée" }, { "Idempotency-Key": `smoke-${uidA}` });
  check("Crédit rejoué sans double crédit", replay.status === 201 && replay.data.wallet.balance === credit.data.wallet.balance);
  await admin("/admin/rewards", { userId: uidB, coins: 500, reason: "Test de fumée" }, { "Idempotency-Key": `smoke-${uidB}` });

  const shop = await a.call("GET", "/api/v1/shop");
  check("GET /shop", shop.status === 200 && shop.data.items.length > 30 && shop.data.balance >= 3000);
  const key = `buy-${Date.now()}`;
  const buy1 = await a.call("POST", "/api/v1/shop/purchases", { itemId: "joker-5050", quantity: 1 }, { "Idempotency-Key": key });
  const buy2 = await a.call("POST", "/api/v1/shop/purchases", { itemId: "joker-5050", quantity: 1 }, { "Idempotency-Key": key });
  check("Achat idempotent (même clé = même résultat)", buy1.status === 201 && buy2.data.wallet.balance === buy1.data.wallet.balance, `${buy1.data?.wallet?.balance} / ${buy2.data?.wallet?.balance}`);
  for (const item of ["card-booster", "card-booster", "second-chance", "free-hint", "frame-silver", "mascot-glasses", "palette-ocean"]) {
    const r = await a.call("POST", "/api/v1/shop/purchases", { itemId: item, quantity: 1 }, { "Idempotency-Key": `${item}-${Math.random().toString(36).slice(2)}` });
    check(`Achat ${item}`, r.status === 201, JSON.stringify(r.data));
  }
  const locked = await a.call("POST", "/api/v1/shop/purchases", { itemId: "frame-holo", quantity: 1 });
  check("Article verrouillé par le niveau (403)", locked.status === 403);
  const dup = await a.call("POST", "/api/v1/shop/purchases", { itemId: "frame-silver", quantity: 1 });
  check("Article déjà possédé (409)", dup.status === 409);
  const eq = await a.call("POST", "/api/v1/me/equip", { slot: "frame", itemId: "frame-silver" });
  check("Équiper un cadre", eq.status === 200 && eq.data.profile.frame === "frame-silver");
  const eqBad = await a.call("POST", "/api/v1/me/equip", { slot: "frame", itemId: "frame-gold" });
  check("Équiper un article non possédé (403)", eqBad.status === 403);
  const prof = await a.call("PATCH", "/api/v1/me/profile", { team: "Squad Paiement", shareAchievements: true });
  check("Profil : équipe et partage", prof.status === 200 && prof.data.profile.team === "Squad Paiement");
  await b.call("PATCH", "/api/v1/me/profile", { team: "Squad Data" });
  const wallet = await a.call("GET", "/api/v1/me/wallet");
  check("Historique du portefeuille", wallet.status === 200 && wallet.data.ledger.length >= 5);

  console.log("\n▶ Cartes");
  const dailyA = await a.call("POST", "/api/v1/cards/daily");
  check("Booster quotidien (A)", dailyA.status === 200 && dailyA.data.cards.length === 3);
  const dailyAgain = await a.call("POST", "/api/v1/cards/daily");
  check("Booster quotidien une seule fois (409)", dailyAgain.status === 409);
  const open1 = await a.call("POST", "/api/v1/cards/boosters/open");
  const open2 = await a.call("POST", "/api/v1/cards/boosters/open");
  check("Ouverture de 2 boosters achetés", open1.status === 200 && open1.data.cards.length === 5 && open2.status === 200);
  check("Booster : au moins une rare", open1.data.cards.some((c) => c.rarity !== "commune"));
  const open3 = await a.call("POST", "/api/v1/cards/boosters/open");
  check("Plus de booster en stock (402)", open3.status === 402);
  await b.call("POST", "/api/v1/cards/daily");
  const colA = await a.call("GET", "/api/v1/cards/collection");
  const colB = await b.call("GET", "/api/v1/cards/collection");
  check("Collection (A)", colA.status === 200 && colA.data.owned >= 5, JSON.stringify(colA.data));
  const dupCard = Object.entries(colA.data.cards).find(([, n]) => n > 1);
  if (dupCard) {
    const rec = await a.call("POST", "/api/v1/cards/recycle", { cardId: dupCard[0], quantity: 1 });
    check("Recyclage d'un doublon", rec.status === 200 && rec.data.coins > 0, JSON.stringify(rec.data));
  }
  const offerCard = Object.keys(colA.data.cards).find((id) => colA.data.cards[id] > 0 && !colB.data.cards[id]);
  const requestCard = Object.keys(colB.data.cards).find((id) => colB.data.cards[id] > 0 && !colA.data.cards[id]);
  if (offerCard && requestCard) {
    const trade = await a.call("POST", "/api/v1/cards/trades", { offerCardId: offerCard, requestCardId: requestCard, toUserName: null });
    check("Proposition d'échange publique", trade.status === 201, JSON.stringify(trade.data));
    const market = await b.call("GET", "/api/v1/cards/trades");
    check("Visible sur le marché (B)", market.data.market.some((t) => t.id === trade.data.id));
    const accept = await b.call("POST", `/api/v1/cards/trades/${trade.data.id}/accept`);
    check("Échange accepté (B)", accept.status === 200 && accept.data.status === "accepted", JSON.stringify(accept.data));
    const colB2 = await b.call("GET", "/api/v1/cards/collection");
    check("Carte reçue par B", (colB2.data.cards[offerCard] ?? 0) >= 1);
    const again = await b.call("POST", `/api/v1/cards/trades/${trade.data.id}/accept`);
    check("Échange non rejouable (409)", again.status === 409);
  } else {
    console.log("  (échange ignoré : pas de cartes disjointes)");
  }
  const notYet = await a.call("POST", "/api/v1/cards/battles", {});
  check("Duel refusé sans 5 cartes maîtrisées (409)", notYet.status === 409, JSON.stringify(notYet.data));

  const catalog = await a.call("GET", "/api/v1/cards/catalog");
  check("Catalogue : 5 domaines et plus de 150 cartes", catalog.status === 200 && Object.keys(catalog.data.domains).length === 5 && catalog.data.cards.length > 150, `${Object.keys(catalog.data?.domains ?? {}).length} / ${catalog.data?.cards?.length}`);
  const byId = new Map(catalog.data.cards.map((c) => [c.id, c]));
  const expected = (card, q) => (q.kind === "definition" ? card.definition : q.kind === "concept" ? card.name : card.tip);
  const colQuiz = await a.call("GET", "/api/v1/cards/collection");
  const ownedIds = Object.keys(colQuiz.data.cards).filter((id) => colQuiz.data.cards[id] > 0);
  check("Cartes obtenues à maîtriser", colQuiz.data.masteredCount === 0 && colQuiz.data.toMaster === ownedIds.length, JSON.stringify(colQuiz.data));
  const missing = catalog.data.cards.find((c) => !colQuiz.data.cards[c.id]);
  if (missing) check("Quiz refusé pour une carte non possédée (409)", (await a.call("POST", `/api/v1/cards/${missing.id}/quiz`)).status === 409);
  let toMaster = ownedIds;
  if (ownedIds.length > 5) {
    const failId = ownedIds[ownedIds.length - 1];
    const fq = await a.call("POST", `/api/v1/cards/${failId}/quiz`);
    check("Quiz lancé sans fuite des réponses", fq.status === 201 && fq.data.questions.length === 3 && fq.data.questions.every((q) => q.answer === undefined && q.options.length === 4), JSON.stringify(fq.data));
    const wrong = fq.data.questions[0].options.findIndex((o) => o !== expected(byId.get(failId), fq.data.questions[0]));
    const fa = await a.call("POST", `/api/v1/cards/quizzes/${fq.data.id}/answer`, { index: 0, choice: wrong });
    check("Mauvaise réponse : quiz échoué", fa.status === 200 && fa.data.done && !fa.data.passed && fa.data.retryInSeconds > 0, JSON.stringify(fa.data));
    check("Nouvelle tentative bloquée quelques secondes (429)", (await a.call("POST", `/api/v1/cards/${failId}/quiz`)).status === 429);
    toMaster = ownedIds.slice(0, -1);
  }
  let mastered = 0;
  let rewarded = 0;
  for (const id of toMaster.slice(0, 5)) {
    const q = await a.call("POST", `/api/v1/cards/${id}/quiz`);
    let last = null;
    for (let i = 0; i < q.data.questions.length; i++) {
      const question = q.data.questions[i];
      const r = await a.call("POST", `/api/v1/cards/quizzes/${q.data.id}/answer`, { index: i, choice: question.options.indexOf(expected(byId.get(id), question)) });
      last = r.data;
    }
    if (last?.passed && last.mastered) mastered++;
    if (last?.reward?.xpGained > 0) rewarded++;
  }
  check("5 cartes maîtrisées par quiz (3/3)", mastered === 5 && rewarded === 5, `${mastered} maîtrisées, ${rewarded} récompensées`);
  check("Carte déjà maîtrisée : pas de second quiz (409)", (await a.call("POST", `/api/v1/cards/${toMaster[0]}/quiz`)).status === 409);
  const colMastered = await a.call("GET", "/api/v1/cards/collection");
  check("Collection : maîtrise comptabilisée", colMastered.data.masteredCount === 5 && !!colMastered.data.mastered[toMaster[0]], JSON.stringify(colMastered.data));

  const battle = await a.call("POST", "/api/v1/cards/battles", {});
  check("Duel lancé", battle.status === 201 && battle.data.currentCard, JSON.stringify(battle.data));
  let bv = battle.data;
  for (let i = 0; i < 5 && bv && !bv.finished; i++) {
    const r = await a.call("POST", `/api/v1/cards/battles/${bv.id}/play`, { stat: bv.playerTurn ? "impact" : null });
    bv = r.data;
  }
  check("Duel terminé en 5 manches", bv?.finished && bv.rounds.length === 5 && !!bv.outcome, JSON.stringify(bv));
  check("Récompense du duel", !!bv?.reward);
  const bget = await a.call("GET", `/api/v1/cards/battles/${battle.data.id}`);
  check("Lecture d'un duel", bget.status === 200 && bget.data.finished);

  console.log("\n▶ Arène");
  const hub = await a.call("GET", "/api/v1/arena");
  check("Hub de l'arène", hub.status === 200 && hub.data.thrones.length === 7 && hub.data.daily.id, JSON.stringify(hub.data).slice(0, 300));
  const dailyId = hub.data.daily.id;
  let score = 0;
  let last = null;
  for (let i = 0; i < 10; i++) {
    const q = await a.call("POST", `/api/v1/challenges/${dailyId}/next`);
    if (q.status !== 200) {
      check(`Question ${i + 1} du défi du jour`, false, JSON.stringify(q.data));
      break;
    }
    if (i === 0) {
      const j = await a.call("POST", `/api/v1/challenges/${dailyId}/joker`);
      check("Joker 50/50 sur le défi", j.status === 200 && j.data.removed.length === 2, JSON.stringify(j.data));
      const reload = await a.call("POST", `/api/v1/challenges/${dailyId}/next`);
      check("Reprise : même question et même échéance", reload.data.index === q.data.index && reload.data.deadline === q.data.deadline);
    }
    last = await a.call("POST", `/api/v1/challenges/${dailyId}/answers`, { index: q.data.index, choice: i % 4 });
    if (last.status !== 200) {
      check(`Réponse ${i + 1}`, false, JSON.stringify(last.data));
      break;
    }
    score = last.data.score;
  }
  check("Défi du jour terminé avec récompense", last?.data?.finished && !!last.data.reward, JSON.stringify(last?.data));
  const replayDaily = await a.call("POST", `/api/v1/challenges/${dailyId}/next`);
  check("Une seule tentative (409)", replayDaily.status === 409);
  const dl = await a.call("GET", "/api/v1/leaderboards/daily");
  check("Classement du défi du jour", dl.status === 200 && dl.data.rows.some((r) => r.isMe && r.score === score));

  const throne = hub.data.thrones.find((t) => t.category === "security");
  for (let i = 0; i < 10; i++) {
    const q = await a.call("POST", `/api/v1/challenges/${throne.challengeId}/next`);
    if (q.status !== 200) break;
    last = await a.call("POST", `/api/v1/challenges/${throne.challengeId}/answers`, { index: q.data.index, choice: 0 });
  }
  check("Trône vacant conquis", last?.data?.finished && last.data.throneTaken === true, JSON.stringify(last?.data));
  const thrones = await b.call("GET", "/api/v1/thrones");
  const sec = thrones.data.thrones.find((t) => t.category === "security");
  check("Trône : nouveau champion et nouveau défi", sec.holder && sec.challengeId !== throne.challengeId);

  const custom = await a.call("POST", "/api/v1/challenges", { category: "data", level: "intermediaire", title: "Défi de l'équipe" });
  check("Défi entre collègues créé", custom.status === 201 && /^[A-Z0-9]{6}$/.test(custom.data.code), JSON.stringify(custom.data));
  const byCode = await b.call("GET", `/api/v1/challenges/by-code/${custom.data.code}`);
  check("Retrouvé par son code (B)", byCode.status === 200 && byCode.data.id === custom.data.id);

  const room = await a.call("POST", "/api/v1/rooms", { category: "mix", level: "intermediaire", questionCount: 5 });
  check("Salle créée", room.status === 201 && room.data.code, JSON.stringify(room.data));
  const code = room.data.code;
  const joinB = await b.call("POST", `/api/v1/rooms/${code}/join`);
  check("B rejoint la salle", joinB.status === 200 && joinB.data.players.length === 2);
  const startB = await b.call("POST", `/api/v1/rooms/${code}/start`);
  check("Seul l'hôte peut lancer (403)", startB.status === 403);
  const start = await a.call("POST", `/api/v1/rooms/${code}/start`);
  check("Lancement par l'hôte : compte à rebours", start.status === 200 && start.data.phase === "countdown");
  await sleep(4500);
  const q1 = await a.call("GET", `/api/v1/rooms/${code}`);
  check("Phase question", q1.data.phase === "question" && q1.data.question && !("answer" in q1.data.question), JSON.stringify(q1.data).slice(0, 200));
  const ansA = await a.call("POST", `/api/v1/rooms/${code}/answers`, { index: q1.data.index, choice: 0 });
  const ansB = await b.call("POST", `/api/v1/rooms/${code}/answers`, { index: q1.data.index, choice: 1 });
  check("Réponses enregistrées", ansA.status === 200 && ansB.status === 200 && ansA.data.me.answered);
  const twice = await a.call("POST", `/api/v1/rooms/${code}/answers`, { index: q1.data.index, choice: 2 });
  check("Pas de double réponse (409)", twice.status === 409);

  console.log("\n▶ Table du Savoir");
  const table = await a.call("POST", "/api/v1/table");
  check("Partie créée", table.status === 201 && table.data.lives === 3, JSON.stringify(table.data));
  let tv = table.data;
  for (let turn = 0; turn < 40 && !tv.finished; turn++) {
    if (tv.lives <= 0 && tv.canSecondChance) {
      const sc = await a.call("POST", `/api/v1/table/${tv.id}/second-chance`, { accept: turn < 30 });
      tv = sc.data;
      continue;
    }
    let s = await a.call("POST", `/api/v1/table/${tv.id}/spin`);
    if (s.status !== 200) {
      check("Lancer de roue", false, JSON.stringify(s.data));
      break;
    }
    tv = s.data;
    if (tv.current.sector === "joker" && !tv.current.question) {
      const open = Object.entries(tv.wedges).find(([, n]) => n < tv.target)[0];
      s = await a.call("POST", `/api/v1/table/${tv.id}/choose`, { category: open });
      tv = s.data;
    }
    const r = await a.call("POST", `/api/v1/table/${tv.id}/answers`, { choice: turn % 4 });
    tv = r.data;
  }
  check("Partie terminée", tv.finished, JSON.stringify(tv).slice(0, 300));
  check("Score et récompense", typeof tv.score === "number" && !!tv.reward);
  const tlb = await a.call("GET", "/api/v1/leaderboards/table");
  check("Classement de la Table", tlb.status === 200 && tlb.data.rows.some((r) => r.isMe));

  console.log("\n▶ Revue de code et mises en situation");
  const review = await a.call("POST", "/api/reviews", { level: "intermediaire", language: "javascript" });
  check("Revue créée", review.status === 201, JSON.stringify(review.data));
  const rv = await a.call("GET", `/api/reviews/${review.data.id}`);
  check("Revue : problèmes masqués avant soumission", rv.data.review.exercise.issueCount === 0 && !JSON.stringify(rv.data).includes('"issues"'));
  const hint = await a.call("POST", `/api/reviews/${review.data.id}/hint`, { comments: [] });
  check("Indice offert consommé sans pénalité", hint.status === 200 && hint.data.charged === false, JSON.stringify(hint.data));
  const file = rv.data.review.exercise.files[0];
  const sub = await a.call("POST", `/api/reviews/${review.data.id}/submit`, {
    verdict: "request_changes",
    summary: "Plusieurs problèmes bloquants.",
    elapsedSeconds: 300,
    comments: file.lines.slice(0, 3).map((_, i) => ({ path: file.path, lineIndex: i, category: "security", severity: "blocker", text: "Injection possible : utiliser une requête paramétrée." })),
  });
  check("Revue soumise et notée", sub.status === 200 && typeof sub.data.review.result.score === "number" && !!sub.data.reward, JSON.stringify(sub.data).slice(0, 300));

  const sc = await a.call("POST", "/api/scenarios", { role: "lead-dev", level: "intermediaire" });
  check("Mise en situation créée", sc.status === 201, JSON.stringify(sc.data));
  let sv = (await a.call("GET", `/api/scenarios/${sc.data.id}`)).data.scenario;
  const ask = await a.call("POST", `/api/scenarios/${sc.data.id}/ask`, { characterId: sv.characters[0].id, question: "Quel est l'impact pour les utilisateurs ?" });
  check("Question à un personnage", ask.status === 200 && ask.data.scenario.turns[0].questions.length === 1);
  const tip = await a.call("POST", `/api/scenarios/${sc.data.id}/tip`);
  check("Conseil du coach", tip.status === 200 && !!tip.data.scenario.turns[0].coachTip);
  let res = null;
  for (let i = 0; i < 8 && sv.status === "active"; i++) {
    const turn = sv.turns[sv.turns.length - 1];
    res = await a.call("POST", `/api/scenarios/${sc.data.id}/answer`, { choiceId: turn.choices[0].id });
    if (res.status !== 200) {
      check(`Tour ${i + 1}`, false, JSON.stringify(res.data));
      break;
    }
    sv = res.data.scenario;
  }
  check("Mise en situation terminée avec bilan", sv.status === "completed" && !!sv.debrief && typeof sv.score === "number");

  console.log("\n▶ Classements, administration, documentation");
  for (const board of ["xp", "teams", "cards", "thrones"]) {
    const r = await a.call("GET", `/api/v1/leaderboards/${board}?period=week`);
    check(`Classement ${board}`, r.status === 200 && Array.isArray(r.data.rows));
  }
  const teams = await a.call("GET", "/api/v1/leaderboards/teams?period=week");
  check("Classement des équipes alimenté", teams.data.rows.some((t) => t.team === "Squad Paiement"));
  const ov = await admin("/admin/overview");
  check("Vue d'ensemble admin", ov.status === 200 && ov.data.llm && ov.data.eventTypes.length > 5);
  const badHook = await admin("/admin/webhooks", { name: "Interne", url: "https://127.0.0.1/hook", kind: "generic", events: ["*"], enabled: true });
  check("Webhook vers une IP privée refusé (SSRF)", badHook.status === 400, JSON.stringify(badHook.data));
  const badTeams = await admin("/admin/webhooks", { name: "Faux Teams", url: "https://example.com/hook", kind: "teams", events: ["*"], enabled: true });
  check("Webhook Teams hors domaine Microsoft refusé", badTeams.status === 400, JSON.stringify(badTeams.data));
  const digest = await admin("/admin/digest", {});
  check("Récapitulatif hebdomadaire publié", digest.status === 200 && digest.data.published);
  const spec = await fetch(`${BASE}/api/openapi.json`).then((r) => r.json());
  check("OpenAPI 3.1 généré", spec.openapi === "3.1.0" && Object.keys(spec.paths).length > 30, `${spec.openapi} / ${Object.keys(spec.paths ?? {}).length}`);
  const notFound = await a.call("GET", "/api/v1/nope");
  check("Erreur RFC 9457", notFound.status === 404 && notFound.data.title && notFound.data.status === 404);
  const badBody = await a.call("POST", "/api/v1/shop/purchases", { itemId: 42 });
  check("Validation des entrées (400)", badBody.status === 400);

  console.log("\n▶ Saisons et trônes éphémères");
  const adminPatch = (path, body) => fetch(`${BASE}/api/v1${path}`, { method: "PATCH", headers: { Authorization: `Bearer ${ADMIN_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));
  const H = 3_600_000;
  const seasonRes = await admin("/admin/seasons", { name: "Saison de fumée", emoji: "🧪", description: "Test", startsAt: new Date(Date.now() - H).toISOString(), endsAt: new Date(Date.now() + 7 * 24 * H).toISOString() });
  check("Admin crée une saison active", seasonRes.status === 201 || (seasonRes.status === 200 && seasonRes.data?.status === "active"), JSON.stringify(seasonRes.data));
  const seasonId = seasonRes.data?.id;
  const overlap = await admin("/admin/seasons", { name: "Chevauchement", startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 2 * H).toISOString() });
  check("Saison qui chevauche refusée (409)", overlap.status === 409);
  const newEnd = new Date(Date.now() + 10 * 24 * H).toISOString();
  const patched = await adminPatch(`/admin/seasons/${seasonId}`, { endsAt: newEnd });
  check("Date de fin modifiable", patched.status === 200 && patched.data.endsAt === newEnd, JSON.stringify(patched.data));
  const seasonBoard = await a.call("GET", "/api/v1/leaderboards/season");
  check("Classement de saison en direct", seasonBoard.status === 200 && seasonBoard.data.current?.id === seasonId && Array.isArray(seasonBoard.data.standings?.rows));
  const shopSeason = await a.call("GET", "/api/v1/shop");
  check("Boutique : saison active exposée", shopSeason.data.season?.id === seasonId && shopSeason.data.items.some((i) => i.seasonal));
  const seasonalBuy = await a.call("POST", "/api/v1/shop/purchases", { itemId: "title-season-pioneer", quantity: 1 }, { "Idempotency-Key": crypto.randomUUID() });
  check("Objet de saison achetable pendant la saison", seasonalBuy.status !== 403, `${seasonalBuy.status}`);
  const exclusiveBuy = await a.call("POST", "/api/v1/shop/purchases", { itemId: "title-season-champion", quantity: 1 }, { "Idempotency-Key": crypto.randomUUID() });
  check("Récompense exclusive non vendue (403)", exclusiveBuy.status === 403);
  const arenaSpecial = await a.call("GET", "/api/v1/arena");
  check("Trône du jour et Trône de saison ouverts", arenaSpecial.data.special?.daily?.kind === "daily" && arenaSpecial.data.special?.season?.kind === "season" && arenaSpecial.data.special.daily.endsAt);
  const adminDelete = (path) => fetch(`${BASE}/api/v1${path}`, { method: "DELETE", headers: { Authorization: `Bearer ${ADMIN_KEY}` } }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));

  const posted = await a.call("POST", "/api/v1/seasons/current/chat", { text: "Bonne saison à tous !" });
  check("Chat de saison : message publié (201)", posted.status === 201, `${posted.status} ${JSON.stringify(posted.data)}`);
  const chatB = await b.call("GET", "/api/v1/seasons/current/chat");
  const seen = chatB.data?.messages?.find((m) => m.text === "Bonne saison à tous !");
  check("Chat de saison visible des autres joueurs (nom, cadre)", chatB.status === 200 && chatB.data.open && seen && !seen.isMe && seen.frame === "silver", JSON.stringify(seen));
  const emptyChat = await a.call("POST", "/api/v1/seasons/current/chat", { text: "   " });
  check("Chat : message vide refusé (400)", emptyChat.status === 400, `${emptyChat.status}`);
  const delMsg = seen ? await adminDelete(`/admin/seasons/${seasonId}/chat/${seen.id}`) : { status: 0 };
  const chatAfterDel = await b.call("GET", "/api/v1/seasons/current/chat");
  check("Admin supprime un message du chat", delMsg.status < 300 && !chatAfterDel.data.messages.some((m) => m.id === seen?.id), `${delMsg.status}`);

  console.log("\n▶ Administration des joueurs");
  const found = await admin(`/admin/users?q=${encodeURIComponent(meB.data.user.displayName.slice(0, 4))}`);
  check("Recherche de joueurs par nom", found.status === 200 && found.data.users.some((u) => u.id === uidB), JSON.stringify(found.data).slice(0, 200));
  const sheet = await admin(`/admin/users/${uidB}`);
  check("Fiche joueur (gemmes, niveau, saison)", sheet.status === 200 && typeof sheet.data.gems === "number" && sheet.data.season?.seasonId === seasonId);
  const gemsBefore = sheet.data.gems;
  const debitKey = crypto.randomUUID();
  const debit = await admin(`/admin/users/${uidB}/gems`, { amount: -100, reason: "Test de débit" }, { "Idempotency-Key": debitKey });
  const debitReplay = await admin(`/admin/users/${uidB}/gems`, { amount: -100, reason: "Test de débit" }, { "Idempotency-Key": debitKey });
  check("Débit admin idempotent", debit.status === 200 && debit.data.gems === gemsBefore - 100 && debitReplay.data?.gems === gemsBefore - 100, `${debit.status} ${JSON.stringify(debit.data?.gems)}`);
  const overdraft = await admin(`/admin/users/${uidB}/gems`, { amount: -99_999, reason: "Trop" }, { "Idempotency-Key": crypto.randomUUID() });
  check("Débit au-delà du solde refusé (409)", overdraft.status === 409, `${overdraft.status}`);
  const lvl = await admin(`/admin/users/${uidB}/level`, { level: 5 });
  check("Niveau fixé à 5", lvl.status === 200 && lvl.data.level === 5, JSON.stringify(lvl.data?.level));
  const seasonBonus = await admin(`/admin/users/${uidB}/season`, { xpDelta: 5_000 });
  check("Bonus de saison appliqué", seasonBonus.status === 200 && seasonBonus.data.season?.xp >= 5_000 && seasonBonus.data.season.rank === 1, JSON.stringify(seasonBonus.data?.season));
  if (sheet.data.banMode) {
    const ban = await admin(`/admin/users/${uidB}/ban`, { reason: "Test de bannissement" });
    check("Bannissement", ban.status === 200 && ban.data.ban?.reason === "Test de bannissement");
    const bannedMe = await b.call("GET", "/api/v1/me");
    check("Joueur banni : accès refusé (403)", bannedMe.status === 403, `${bannedMe.status}`);
    const boardBan = await a.call("GET", "/api/v1/leaderboards/season");
    check("Joueur banni retiré du classement de saison", !boardBan.data.standings.rows.some((r) => r.xp >= 5_000 && r.name === meB.data.user.displayName));
    const unban = await adminDelete(`/admin/users/${uidB}/ban`);
    const backMe = await b.call("GET", "/api/v1/me");
    check("Débannissement : accès rétabli", unban.status === 200 && unban.data.ban === null && backMe.status === 200, `${unban.status} ${backMe.status}`);
  } else {
    const ban = await admin(`/admin/users/${uidB}/ban`, { reason: "Test de bannissement" });
    const stillMe = await b.call("GET", "/api/v1/me");
    check("Identités anonymes : bannissement refusé (409, AUTH_MODE=sso requis)", ban.status === 409 && /AUTH_MODE=sso/.test(ban.data?.detail ?? ban.data?.error ?? "") && stillMe.status === 200, `${ban.status} ${JSON.stringify(ban.data)}`);
  }

  const stopped = await admin(`/admin/seasons/${seasonId}/stop`, {});
  check("Arrêt de saison", stopped.status === 200, JSON.stringify(stopped.data));
  const seasonsAfter = await a.call("GET", "/api/v1/seasons");
  check("Saison clôturée et palmarès figé", seasonsAfter.data.current === null && seasonsAfter.data.past.some((s) => s.id === seasonId && s.finalized));
  const offSeasonBuy = await a.call("POST", "/api/v1/shop/purchases", { itemId: "title-season-sprinter", quantity: 1 }, { "Idempotency-Key": crypto.randomUUID() });
  check("Objet de saison verrouillé hors saison (403)", offSeasonBuy.status === 403);
  const arenaAfter = await a.call("GET", "/api/v1/arena");
  check("Trône de saison fermé après la saison", arenaAfter.data.special?.season === null);
  const chatClosed = await a.call("POST", "/api/v1/seasons/current/chat", { text: "Encore là ?" });
  check("Chat fermé hors saison (409)", chatClosed.status === 409, `${chatClosed.status}`);

  console.log("\n▶ Parcours partagés et événements");
  const created = await a.call("POST", "/api/courses", { brief: { topic: "Kubernetes fumée", level: "debutant", goal: "Déployer", timePerDay: "15 min", isTechnical: true, language: "français" } });
  const courseId = created.data?.id ?? created.data?.course?.id;
  check("Parcours généré (mock)", created.status === 201 && courseId, JSON.stringify(created.data)?.slice(0, 200));
  const proposed = await a.call("POST", `/api/v1/courses/${courseId}/publication`, { message: "Utile à l'équipe" });
  check("Publication proposée par l'apprenant", proposed.status === 200 && proposed.data.status === "pending", JSON.stringify(proposed.data));
  const queue = await admin("/admin/courses");
  check("Demande visible par les admins", queue.status === 200 && queue.data.pending >= 1 && queue.data.courses.some((c) => c.id === courseId));
  const forbiddenReview = await b.call("POST", `/api/v1/admin/courses/${courseId}/review`, { decision: "approve" });
  check("Revue refusée à un non-admin", forbiddenReview.status === 401 || forbiddenReview.status === 403, `${forbiddenReview.status}`);
  const approved = await admin(`/admin/courses/${courseId}/review`, { decision: "approve", note: "Parfait" });
  check("Parcours approuvé par un admin", approved.status === 200, JSON.stringify(approved.data));
  const similar = await b.call("POST", "/api/v1/courses/similar", { topic: "Kubernetes fumée" });
  const match = similar.data?.matches?.[0];
  check("Parcours existant proposé avant génération", similar.status === 200 && match, JSON.stringify(similar.data));
  const otherTopic = await b.call("POST", "/api/v1/courses/similar", { topic: "Comptabilité analytique" });
  check("Aucune suggestion pour un autre sujet", otherTopic.status === 200 && otherTopic.data.matches.length === 0);
  const publicCatalog = await b.call("GET", "/api/v1/catalog/courses");
  const pub = publicCatalog.data?.courses?.find((c) => c.topic === "Kubernetes fumée");
  check("Catalogue public visible par les collègues", publicCatalog.status === 200 && pub, JSON.stringify(publicCatalog.data)?.slice(0, 200));
  const adopted = await b.call("POST", `/api/v1/catalog/courses/${pub?.id}/adopt`);
  const adoptedAgain = await b.call("POST", `/api/v1/catalog/courses/${pub?.id}/adopt`);
  check("Adoption idempotente d'un parcours public", (adopted.status === 201 || adopted.status === 200) && adopted.data.id && adoptedAgain.data.id === adopted.data.id && adoptedAgain.data.existing, JSON.stringify(adoptedAgain.data));

  const events = await a.call("GET", "/api/v1/events");
  check("Calendrier de l'Avent : 25 cases", events.status === 200 && events.data.advent?.days?.length === 25, JSON.stringify(events.data)?.slice(0, 200));
  const xmasOpen = shop.data.events?.christmas?.open;
  check("Boutique : fenêtre Noël exposée", typeof xmasOpen === "boolean" && shop.data.items.some((i) => i.event === "christmas"));
  const xmasBuy = await a.call("POST", "/api/v1/shop/purchases", { itemId: "title-xmas-elf", quantity: 1 }, { "Idempotency-Key": crypto.randomUUID() });
  check(xmasOpen ? "Article Noël achetable en décembre" : "Article Noël verrouillé hors période (403)", xmasOpen ? xmasBuy.status === 200 : xmasBuy.status === 403, `${xmasBuy.status}`);
  const claim = await a.call("POST", "/api/v1/events/advent/claim");
  if (events.data.advent?.open) {
    const again = await a.call("POST", "/api/v1/events/advent/claim");
    check("Case du jour ouverte une seule fois", claim.status === 200 && again.status === 409, `${claim.status}/${again.status}`);
  } else {
    check("Calendrier fermé hors décembre (403)", claim.status === 403, `${claim.status}`);
  }

  console.log("\n▶ Date simulée et administrateur de démo");
  const clockForbidden = await b.call("POST", "/api/v1/admin/clock", { at: "2025-12-10T09:00:00Z" });
  check("Date simulée refusée à un non-admin", clockForbidden.status === 401 || clockForbidden.status === 403, `${clockForbidden.status}`);
  const clockSet = await admin("/admin/clock", { at: "2025-12-10T09:00:00Z" });
  check("Admin simule le 10 décembre", clockSet.status === 200 && clockSet.data.simulated && clockSet.data.now.startsWith("2025-12-10"), JSON.stringify(clockSet.data));
  const simulatedConfig = await b.call("GET", "/api/config");
  check("Date simulée signalée dans la configuration", simulatedConfig.data.clock?.simulated === true);
  const xmasEvents = await b.call("GET", "/api/v1/events");
  const xmasClaim = await b.call("POST", "/api/v1/events/advent/claim");
  check("Calendrier de l'Avent ouvert à la date simulée", xmasEvents.data.advent?.open === true && xmasClaim.status === 200, `${xmasEvents.data.advent?.open}/${xmasClaim.status}`);
  const clockBack = await fetch(`${BASE}/api/v1/admin/clock`, { method: "DELETE", headers: { Authorization: `Bearer ${ADMIN_KEY}` } }).then((r) => r.json());
  check("Retour à la date réelle", clockBack.simulated === false && Math.abs(Date.parse(clockBack.now) - Date.now()) < 60_000, JSON.stringify(clockBack));
  const demoAdmin = await b.call("POST", "/api/v1/demo/admin", { active: true });
  const meDemo = await b.call("GET", "/api/v1/me");
  check("Admin de démo refusé hors lancement local sécurisé (403)", demoAdmin.status === 403 && meDemo.data.demoAdmin?.available === false, `${demoAdmin.status}`);
  const refillUser = await b.call("POST", "/api/v1/admin/me/refill");
  const refillKey = await admin("/admin/me/refill", {});
  check("Recharge admin refusée à un joueur et à la clé d'API", (refillUser.status === 401 || refillUser.status === 403) && refillKey.status === 400, `${refillUser.status}/${refillKey.status}`);
  check("Pas de dotation admin pour un joueur", meDemo.data.wallet.balance < 10_000, `${meDemo.data.wallet.balance}`);

  console.log("\n▶ Remise à zéro en démo");
  await a.call("POST", "/api/config", { llmMode: "mock" });
  const beforeB = await b.call("GET", "/api/v1/me");
  const missingConfirmation = await a.call("POST", "/api/v1/me/reset", {});
  check("Réinitialisation sans confirmation refusée (400)", missingConfirmation.status === 400);
  const reset = await a.call("POST", "/api/v1/me/reset", { confirmation: "RESET" });
  check("Réinitialisation personnelle en démo", reset.status === 200 && reset.data.reset === true, JSON.stringify(reset.data));
  const after = await a.call("GET", "/api/v1/me");
  check("Identité conservée, XP et économie remis à zéro", after.data.user.id === uidA && after.data.user.xp === 0 && after.data.user.streak === 0 && after.data.wallet.balance === 0 && Object.keys(after.data.inventory).length === 0 && after.data.profile.team === null);
  const afterCards = await a.call("GET", "/api/v1/cards/collection");
  check("Collection et booster quotidien réinitialisés", afterCards.data.owned === 0 && afterCards.data.masteredCount === 0 && afterCards.data.dailyAvailable);
  const afterB = await b.call("GET", "/api/v1/me");
  check("Autre joueur inchangé", JSON.stringify(beforeB.data) === JSON.stringify(afterB.data));
  const afterThrones = await b.call("GET", "/api/v1/thrones");
  check("Trône libéré après remise à zéro", afterThrones.data.thrones.find((t) => t.category === "security").holder === null);
  const afterRoom = await b.call("GET", `/api/v1/rooms/${code}`);
  check("Salle conservée pour l'autre joueur", afterRoom.status === 200 && afterRoom.data.isHost && afterRoom.data.players.length === 1);
  const newDaily = await a.call("POST", "/api/v1/cards/daily");
  check("Booster quotidien rejouable", newDaily.status === 200 && newDaily.data.cards.length === 3);
  await a.call("POST", "/api/config", { llmMode: "litellm" });
  const realReset = await a.call("POST", "/api/v1/me/reset", { confirmation: "RESET" });
  check("Réinitialisation hors démo refusée (403)", realReset.status === 403);
  await a.call("POST", "/api/config", { llmMode: "mock" });

  console.log(`\nRésultat : ${passes} réussis, ${failures} en échec.`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
