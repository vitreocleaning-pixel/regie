# Architecture de Régie

Budget : 0 €.
État : socle local renforcé. La publication réelle dépend encore des applications développeur et des autorisations OAuth.

## Choix retenus

- Application Next.js locale, en français.
- Base SQLite dans `data/regie.sqlite`, via `node:sqlite`.
- Sessions par cookie HttpOnly.
- Mots de passe hachés avec scrypt.
- Secrets d'application et jetons chiffrés en AES-256-GCM.
- Agents stratégie et création branchés sur Ollama local, avec repli de modèle.
- Agent calendrier déterministe.
- File de publication traitée chaque minute. Un envoi n'est marqué publié que si l'API renvoie un identifiant.
- Validation humaine obligatoire avant programmation.

## Connecteurs

- Facebook et Instagram : application Meta, OAuth, jeton de Page, confirmation Graph.
- YouTube : OAuth Google, lecture de chaîne, envoi `videos.insert`.
- LinkedIn : OAuth, identité `userinfo`, publication Posts API.
- TikTok : OAuth et Content Posting API, bloqués tant que l'URI de retour n'est pas HTTPS.

## Phases restantes

1. Créer les applications développeur, sans publication.
2. Autoriser OAuth et vérifier un jeton réel.
3. Publier un contenu validé, puis contrôler l'identifiant renvoyé.
4. Lire les statistiques réelles après une connexion réussie.
5. Exposer une URL HTTPS publique lorsque Instagram ou TikTok doivent être utilisés.
