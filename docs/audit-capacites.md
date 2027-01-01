# Audit des capacités de Pubnevo

Date : 24 décembre 2026.

## Machine

- Next.js local, SQLite, Ollama, n8n.
- Mémoire libre observée pendant cette passe : environ 694 Mo.
- Le modèle `qwen2.5:1.5b` est présent. Il est tenté en premier, avec repli si Ollama refuse.

## Automatisable maintenant

- Créer et isoler les espaces clients.
- Préparer stratégie, contenus et calendrier.
- Valider, programmer, suspendre, journaliser.
- Traiter la file et enregistrer un échec réel si le réseau n'est pas connecté.
- Démarrer OAuth dès qu'une application développeur est enregistrée.

## Encore bloqué sans intervention humaine

- Créer les applications Meta, Google, LinkedIn et TikTok.
- Accorder les autorisations OAuth.
- Fournir une URL HTTPS publique pour Instagram et pour le retour TikTok.
- Passer les revues d'application exigées pour servir plusieurs clients.
