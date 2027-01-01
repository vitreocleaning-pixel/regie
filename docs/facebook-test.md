# Test Facebook de bout en bout via Pubnevo

Statut de la connexion Facebook : **Testé par Anthony, preuve supprimée**. Une publication réelle a déjà réussi sur la Page via l'application Meta, puis le post a été retiré.

Le test ci-dessous est différent : photo, puis vidéo, créées en brouillon dans Pubnevo, validées dans l'application, puis publiées avec l'URL Cloudinary. Il doit être lancé par Anthony. Le statut ne passe à **Testé** que si l'API renvoie un identifiant de post.

Aucune publication n'est déclenchée automatiquement par cette procédure.

## Préparer Meta

1. Ouvrir [https://developers.facebook.com/apps](https://developers.facebook.com/apps) et l'application déjà utilisée.
2. Vérifier Facebook Login, avec l'URI de retour `http://127.0.0.1:3000/api/oauth/facebook/callback`.
3. Vérifier les autorisations `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`. Pour une vidéo, Meta demande aussi `publish_video` dans certaines pages de documentation. Pubnevo demande `publish_video` en plus.
4. Copier l'App ID et le secret d'application.

## Coller l'App ID et le secret

Deux emplacements possibles, jamais dans git :

- `.env.local` : `META_APP_ID` et `META_APP_SECRET`
- ou Connecteurs, dans Pubnevo, réservé au propriétaire. Le secret est chiffré et n'est plus réaffiché.

Le jeton de Page n'est pas collé à la main. Il arrive après OAuth, puis il est chiffré en local.

## Préparer Pubnevo

1. Cloudinary configuré dans `.env.local`.
2. Lancer l'application, se connecter.
3. Ouvrir le client, cliquer Connecter sur Facebook, autoriser Meta, confirmer la Page.
4. Ajouter une photo JPEG, puis plus tard une vidéo MP4.

## Photo

1. Sur la fiche client, enregistrer un brouillon Facebook avec la photo, un texte, et un créneau déjà passé ou l'heure actuelle.
2. Dans Publications et calendrier, Soumettre, puis Valider. À cette étape, le fichier part sur Cloudinary. Aucun post Facebook n'est encore créé.
3. Programmer, puis Publier maintenant, toujours sur la même fiche. Le tableau de bord n'est plus nécessaire.
4. Lire le statut sur la fiche. Le statut **Testé** exige un identifiant renvoyé par Meta, affiché sur la publication.

## Vidéo

Reprendre les mêmes étapes avec la vidéo MP4. Facebook reçoit `file_url`, l'URL Cloudinary de l'original.

## Ce qui n'est pas encore fait

Ce test n'a pas été exécuté ici. Aucun identifiant de post Pubnevo n'existe encore.
