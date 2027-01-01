# Pubnevo

Tableau de bord local, open source, pour gérer plusieurs clients, préparer leurs publications et les envoyer seulement après validation humaine.

Licence : MIT.

## Prérequis

- Node.js 24 ou plus récent, avec `node:sqlite`
- npm
- Ollama en local si vous voulez les agents de rédaction

## Démarrer

```bash
npm install
cp .env.example .env.local
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Ouvrir `http://127.0.0.1:3000`.

Au premier lancement, créer le compte propriétaire. Ce mot de passe protège Pubnevo. Ne jamais saisir le mot de passe d'un réseau social.

Les commandes détaillées sont dans `docs/lancement-local.md`.

## Ce qui fonctionne en local

- Espaces clients séparés, comptes équipe et comptes clients.
- Brouillons, médias privés, validation humaine, calendrier, journal.
- Suspension des automatisations.
- Agents de stratégie, création, calendrier et statistiques.
- File traitée chaque minute, et par `POST /api/jobs/process`.
- Connecteurs OAuth prêts à démarrer dès qu'une application développeur est enregistrée.
- Page Mise en service : `http://127.0.0.1:3000/mise-en-service`.

## Cloudinary

Cloudinary sert uniquement de stockage et de lien HTTPS public, sur le plan gratuit. À la validation, l'original part dans un dossier par client, sans transformation. Voir `docs/cloudinary.md`.

## Ce qui n'est pas encore une publication réelle via Pubnevo

La connexion Facebook a déjà été testée une fois par Anthony, puis la preuve a été supprimée. Le test photo puis vidéo via Pubnevo, avec l'URL Cloudinary, reste à lancer par lui. Voir `docs/facebook-test.md`.

Instagram n'est pas opérationnel. Les blocages sont listés dans `docs/instagram-blocages.md`.

Aucun réseau n'est marqué publié que si l'API renvoie un identifiant.

## Données

La base reste `data/regie.sqlite` pour conserver les données déjà créées. La clé locale est `data/master.key`. Les médias sont dans `data/media`. Ces fichiers restent sur la machine. Ils ne doivent pas être publiés. Les secrets vont dans `.env.local`.
