# Arena Copilot Bridge

Extension VS Code facultative qui permet à l'application Arena d'appeler le modèle Copilot **via l'API officielle Language Model de VS Code**. Aucun jeton GitHub n'est lu, exporté ou stocké par Arena.

## Prérequis

- VS Code 1.96 ou supérieur
- Extension GitHub Copilot installée et connectée
- Abonnement/accès permettant d'utiliser les modèles dans les extensions VS Code

## Installation locale

Dans un terminal ouvert à la racine du dépôt :

```powershell
npx --yes @vscode/vsce package --cwd .github/tools/vscode-copilot-bridge
code --install-extension .github/tools/vscode-copilot-bridge/arena-copilot-bridge-1.0.0.vsix
```

Redémarrez VS Code, ouvrez la palette de commandes et exécutez **Arena Copilot Bridge: démarrer**. VS Code demande alors le consentement Copilot de l'utilisateur. Le pont écrit un fichier éphémère dans `%USERPROFILE%\.arena\copilot-bridge.json`; Arena le lit au démarrage.

Dans `.env.local` :

```dotenv
LLM_MODE=copilot
LLM_MODEL=gpt-4o
STORE_MODE=pglite
```

Relancez `npm run start:local`. Dans Arena, vérifiez l'état du fournisseur dans **Profil → Laboratoire**.

## Sécurité

- Le serveur écoute uniquement sur `127.0.0.1`, sur un port éphémère.
- Chaque démarrage génère un jeton cryptographique aléatoire; seul le processus local qui lit le fichier de configuration peut l'appeler.
- Le fichier de configuration est créé avec des permissions privées (`0700` pour le dossier, `0600` pour le fichier, selon le système de fichiers).
- Le corps est limité à 1 Mo, la sortie à 4096 tokens; aucune route CORS n'est exposée.
- La sélection des modèles et l'autorisation sont déclenchées par une commande explicite de l'utilisateur, conformément au consentement requis par VS Code.
- Le pont est expérimental, pour le développement local uniquement. Ne l'exposez jamais sur le réseau et ne l'utilisez pas comme passerelle partagée en production. En entreprise, configurez LiteLLM côté serveur.

## Dépannage

- Si le pont était déjà lancé avant de configurer `LLM_MODE=copilot`, arrêtez-le depuis la palette et redémarrez-le, puis redémarrez Arena.
- Si aucun modèle n'est disponible, vérifiez l'authentification GitHub Copilot et les droits Language Model API.
- Commandes : **Arena Copilot Bridge: démarrer** et **Arena Copilot Bridge: arrêter**.
