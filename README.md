<div align="center">

<img src="doc/assets/lumi.svg" alt="Lumi, la mascotte d'Arena" width="120" height="120" />

# Arena

### Apprenez en jouant. Progressez en pratiquant. Dépassez-vous ensemble.

**La plateforme de formation interactive qui transforme chaque sujet en aventure : parcours générés sur mesure par IA, entraînement réaliste, arène compétitive et récompenses qui donnent envie de revenir.**

<br />

![Node.js](https://img.shields.io/badge/Node.js-22%20%7C%2024%20LTS-5FA04E?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-%7C%20MongoDB-4169E1?logo=postgresql&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1-6BA539?logo=openapiinitiative&logoColor=white)

[**Démarrer en 2 minutes**](#-démarrer-en-2-minutes) · [**Fonctionnalités**](#-ce-quarena-vous-offre) · [**Documentation**](doc/README.md) · [**Déployer**](doc/05-installation-deploiement.md)

</div>

---

## ✨ Et si apprendre redevenait un plaisir ?

Imaginez : un collaborateur écrit *« Je veux maîtriser Kubernetes »*. Quelques questions plus tard, Arena lui compose un **parcours complet** — leçons, quiz, mini-jeux, exercices de code, boss final — taillé pour son niveau, son temps disponible et son contexte. Il avance étape par étape, **Lumi**, son tuteur, à ses côtés. Il gagne de l'XP, débloque des badges, ouvre des boosters de cartes, défie ses collègues dans l'Arène et grimpe au classement de la saison.

Pas de catalogue figé. Pas de modules oubliés. **Une formation qui s'adapte, qui récompense et qui se pratique.**

## 🚀 Ce qu'Arena vous offre

<table>
<tr>
<td width="50%" valign="top">

### 🎓 Apprendre
- **Parcours générés à la demande** par IA, sur n'importe quel sujet
- Leçons en slides, quiz vérifiés, flashcards
- **7 mini-jeux** : memory, ordre, vrai/faux, texte à trous, grand tri, mot mystère, trouve l'erreur
- **Exercices de code** avec éditeur Monaco, multi-fichiers, exécution simulée et revue IA
- **Lumi**, tuteur toujours disponible, qui guide sans donner la réponse
- **Certificat** à la fin de chaque parcours

</td>
<td width="50%" valign="top">

### 🥋 S'entraîner
- **Dojo de revue de code** : de vraies merge requests (JS, TS, Python, Java, C#, Go, SQL, Kotlin, PHP) à commenter ligne par ligne, corrigées et notées
- **Mises en situation** Business Analyst, Lead Dev, Dev : personnages, incidents, décisions, jauges et bilan de compétences

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🏟️ Jouer dans l'Arène
- **Défi quotidien**, **trônes** thématiques et éphémères
- **Salles en direct** avec jokers : Gel ❄️, Ralentissement 🐌, Bouclier 🛡️
- **Table du Savoir** et **Le Million Tech** — 15 questions pour un million de points
- Défis partageables entre collègues

</td>
<td width="50%" valign="top">

### 🃏 Collectionner & progresser
- **202 cartes métier**, 5 domaines, boosters, échanges, duels
- XP, gemmes, niveaux, ~**60 badges**, séries
- Classements individuels, d'équipe et de **saison**
- Boutique : cadres animés, titres, avatars, accessoires pour Lumi, **11 thèmes**
- Événements : calendrier de l'Avent 🎄

</td>
</tr>
</table>

### 🛠️ Une console d'administration pensée pour les formateurs

| | |
|---|---|
| 📚 **Revue & publication** | Relisez les parcours proposés, publiez-les au catalogue pour tous |
| 📤📥 **Export / import JSON** | Sauvegardez, versionnez et transférez un parcours **complet** (structure + contenus) entre instances |
| ⚡ **Génération complète en un clic** | Les admins génèrent *tout* un parcours d'un coup par IA, puis le relisent et le publient |
| 👥 **Gestion des joueurs** | Gemmes, niveaux, XP de saison, modération |
| 🏆 **Saisons & annonces** | Lancez des saisons, diffusez un bandeau en direct |
| 🕰️ **Horloge simulée** | Testez Noël ou une fin de saison sans attendre |
| 🔔 **Webhooks Teams** | Cartes adaptatives, signatures HMAC, protection SSRF |

## 💎 Pourquoi Arena est différente

- **⚡ Zéro friction** — un `npm run start:local` suffit : IA simulée et base PostgreSQL embarquée, **sans Docker ni clé d'API**.
- **🧠 IA maîtrisée** — réponses validées par schéma, régénérées si non conformes (jamais de faux contenu), budgets, disjoncteur, modèles lourd/léger par tâche.
- **🏢 Prête pour l'entreprise** — SSO (OIDC ou proxy), rôles par e-mail, PostgreSQL ou MongoDB, API **OpenAPI 3.1**, images Docker non-root, journaux sans données sensibles.
- **🔌 Fournisseurs IA au choix** — endpoint compatible OpenAI, LiteLLM, ou GitHub Copilot en local.
- **♿ Accessible** — navigation clavier, petits écrans, animations réductibles.
- **🎨 Soignée** — 11 thèmes (7 sombres, 4 clairs), animations fluides, mascotte attachante.

## ⚡ Démarrer en 2 minutes

Prérequis : **Node.js 22 ou 24 LTS**.

```powershell
# Windows
.\run-local.ps1
```

```bash
# Windows, macOS, Linux
npm run start:local
```

Attendez le message **Ready**, puis ouvrez <http://127.0.0.1:3000>. C'est tout : IA simulée, base persistante dans `~/.arena/pglite`, aucune configuration.

> **Passer en IA réelle ?** Copiez `.env.example` en `.env.local` et renseignez `LLM_MODE` (`openai`, `litellm`, `copilot`). Voir [la documentation IA](doc/08-intelligence-artificielle.md).
>
> **Tester l'administration ?** Dans le profil, **Passer administrateur** (poste local uniquement).
>
> **Une base de test prête à l'emploi ?** Le dépôt embarque un [jeu de données léger](doc/09-donnees.md#restaurer-le-jeu-de-données-léger).

## 🏗️ Architecture en un coup d'œil

```mermaid
flowchart LR
  U([Utilisateur]) --> P[Reverse proxy · TLS · SSO]
  P --> W[Front Next.js]
  W -- /api --> A[API Fastify]
  A --> D[(PostgreSQL · MongoDB)]
  A --> L{{IA · OpenAI-compatible · LiteLLM · Copilot}}
  A --> T[Teams · Webhooks]
```

Monorepo TypeScript : [`apps/web`](apps/web) (front), [`apps/api`](apps/api) (API), [`packages/db`](packages/db) (accès aux données multi-moteurs), [`packages/domain`](packages/domain) (schémas et règles partagés). Front et API **sans état**, déployables et scalables indépendamment.

## 📚 Documentation

| | |
|---|---|
| 🧭 [Vision produit](doc/01-vision-produit.md) | Mission, publics, principes de conception |
| 🎮 [Guide utilisateur](doc/02-guide-utilisateur.md) | Parcours, entraînement, Arène, cartes, profil |
| 🛠️ [Guide administrateur](doc/03-guide-administrateur.md) | Revue, export/import, génération complète, joueurs, saisons |
| 🏗️ [Architecture](doc/04-architecture.md) | Composants, flux, modèle de données |
| 🚢 [Installation & déploiement](doc/05-installation-deploiement.md) | Local, Docker Compose, Kubernetes, sans Docker |
| ⚙️ [Configuration](doc/06-configuration.md) | Variables d'environnement, feature flags |
| 🔌 [API](doc/07-api.md) | OpenAPI 3.1, endpoints, erreurs RFC 9457 |
| 🤖 [Intelligence artificielle](doc/08-intelligence-artificielle.md) | Fournisseurs, routage, garde-fous, coûts |
| 🗄️ [Données](doc/09-donnees.md) | Stockages, base de test, sauvegardes |
| 👩‍💻 [Développement & tests](doc/10-developpement.md) | Monorepo, conventions, CI |
| 🔐 [Sécurité & exploitation](doc/11-securite-accessibilite-exploitation.md) | Auth, protections, dépannage |
| 🏅 [Gamification & économie](doc/12-gamification-economie.md) | XP, gemmes, badges, saisons |

## 🧪 Qualité

```bash
npm ci               # installation reproductible
npm run typecheck    # TypeScript strict sur tous les workspaces
npm test             # tests unitaires + stores (mémoire, PGlite, MongoDB)
npm run build        # build de production
```

## 🔒 Sécurité

Entrées validées (Zod), garde-fous sur les contenus soumis à l'IA, limitation de débit et budgets, webhooks signés avec protection SSRF, secrets jamais versionnés, images Docker non-root. Détails : [sécurité & exploitation](doc/11-securite-accessibilite-exploitation.md).

## 🤝 Contribuer

Les conventions, la structure du code et la façon d'ajouter une fonctionnalité sont décrites dans le [guide de développement](doc/10-developpement.md). Les principes de design du produit sont dans [PRODUCT.md](PRODUCT.md).

---

<div align="center">

**Arena** — *Se former en jouant.*

</div>
