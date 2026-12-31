# Lancer Pubnevo en local

Pubnevo tourne sur votre ordinateur. Aucun accès distant n'est requis.

## Prérequis

- Node.js 24 ou plus récent
- npm
- Ollama seulement si vous voulez les agents de rédaction

Vérifier Node :

```bash
node -v
```

La version doit commencer par `v24` ou un numéro plus grand.

## Installation

Dans le dossier du dépôt :

```bash
npm install
cp .env.example .env.local
```

Sous Windows, si `cp` n'existe pas :

```bash
copy .env.example .env.local
```

Ouvrir `.env.local` et coller les identifiants Cloudinary, puis l'App ID et le secret Meta si vous ne les enregistrez pas dans Connecteurs.

## Lancement

```bash
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Ouvrir [http://127.0.0.1:3000](http://127.0.0.1:3000).

Au premier lancement, créer le compte propriétaire. Ce mot de passe protège Pubnevo. Ne jamais saisir le mot de passe d'un réseau social.

## Contrôles utiles

```bash
npm run lint
npm run typecheck
npm run build
```
