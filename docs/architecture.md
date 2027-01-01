# Architecture de Pubnevo

Budget : 0 €.
État : socle local, Cloudinary prévu comme stockage HTTPS, publication réelle encore soumise à validation humaine et à un identifiant renvoyé par l'API.

## Choix retenus

- Application Next.js locale, en français.
- Base SQLite dans `data/regie.sqlite`, via `node:sqlite`. Le nom de fichier est conservé pour ne pas perdre les données existantes.
- Sessions par cookie HttpOnly `pubnevo_session`, avec lecture de l'ancien cookie `regie_session`.
- Mots de passe hachés avec scrypt.
- Secrets d'application et jetons chiffrés en AES-256-GCM. Les clés Cloudinary restent dans `.env.local`.
- Agents stratégie et création branchés sur Ollama local, avec repli de modèle.
- Agent calendrier déterministe.
- File de publication traitée chaque minute. Un envoi n'est marqué publié que si l'API renvoie un identifiant.
- Validation humaine obligatoire avant programmation. À la validation, un média local est envoyé sur Cloudinary sans transformation.

## Connecteurs

- Facebook et Instagram : application Meta, OAuth, jeton de Page, confirmation Graph.
- Facebook : photo via `url`, vidéo via `file_url`, toutes deux en HTTPS Cloudinary.
- Instagram : photo, Reel et story préparés dans le code, encore bloqués hors application.
- LinkedIn : OAuth, identité `userinfo`, publication Posts API.
- YouTube : retiré, aucune chaîne n'est reliée.
- TikTok : OAuth et Content Posting API, bloqués tant que l'URI de retour n'est pas HTTPS.

## Phases restantes

1. Coller les identifiants Cloudinary et Meta dans `.env.local`.
2. Autoriser OAuth et vérifier un jeton réel.
3. Lancer le test Facebook photo puis vidéo dans Pubnevo, puis contrôler l'identifiant renvoyé.
4. Lever les blocages Instagram listés dans `docs/instagram-blocages.md`.
5. Lire les statistiques réelles après une connexion réussie.
