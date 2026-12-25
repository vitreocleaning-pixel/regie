# Régie

Tableau de bord local, open source, pour gérer plusieurs clients, préparer leurs publications et les envoyer seulement après validation humaine.

Licence : MIT.

## Prérequis

- Node.js 24 ou plus récent, avec `node:sqlite`
- npm
- Ollama en local si vous voulez les agents de rédaction

## Démarrer

```bash
npm install
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Ouvrir `http://127.0.0.1:3000`.

Au premier lancement, créer le compte propriétaire. Ce mot de passe protège Régie. Ne jamais saisir le mot de passe d'un réseau social.

## Ce qui fonctionne en local

- Espaces clients séparés, comptes équipe et comptes clients.
- Brouillons, médias privés, validation humaine, calendrier, journal.
- Suspension des automatisations.
- Agents de stratégie, création, calendrier et statistiques.
- File traitée chaque minute, et par `POST /api/jobs/process`.
- Connecteurs OAuth prêts à démarrer dès qu'une application développeur est enregistrée.
- Page Mise en service : `http://127.0.0.1:3000/mise-en-service`.

## Ce qui n'est pas encore une publication réelle

Aucun réseau n'est connecté tant qu'une application développeur n'a pas été créée par vous, puis autorisée par OAuth. Une publication n'est marquée publiée que si l'API renvoie un identifiant.

Instagram exige une URL HTTPS publique du média. TikTok exige une URI de redirection HTTPS. Ces deux conditions ne sont pas remplies par `http://127.0.0.1:3000`.

## Données

La base est `data/regie.sqlite`. La clé locale est `data/master.key`. Les médias sont dans `data/media`. Ces fichiers restent sur la machine. Ils ne doivent pas être publiés.
