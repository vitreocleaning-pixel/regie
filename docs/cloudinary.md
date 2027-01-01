# Cloudinary gratuit pour Pubnevo

Cloudinary sert uniquement de stockage et de lien HTTPS public. Pubnevo n'applique aucune transformation : pas d'eager, pas de `f_auto`, pas de `q_auto`, pas de redimensionnement, pas de conversion. L'URL enregistrée est la `secure_url` de l'original.

## Compte gratuit

1. Ouvrir [https://cloudinary.com/users/register_free](https://cloudinary.com/users/register_free).
2. Créer le compte. Le plan Free est indiqué sans carte bancaire, à 0 $, 25 crédits par mois.
3. Vérifier dans la console que le plan affiché est Free.
4. Ouvrir [https://console.cloudinary.com/app/settings/api-keys](https://console.cloudinary.com/app/settings/api-keys).
5. Copier le cloud name, l'API key et l'API secret.

## Où coller les identifiants

Dans le dossier du projet, créer `.env.local` à partir de `.env.example` :

```bash
cp .env.example .env.local
```

Puis renseigner uniquement dans `.env.local` :

```bash
CLOUDINARY_CLOUD_NAME=votre_cloud_name
CLOUDINARY_API_KEY=votre_api_key
CLOUDINARY_API_SECRET=votre_api_secret
```

`.env.local` est ignoré par git. Ne jamais coller ces valeurs dans le chat, dans une capture, ni dans un fichier suivi.

Redémarrer ensuite `npm run dev`.

## Limites vérifiées du plan gratuit

Sources : [tarifs](https://cloudinary.com/pricing), [comparaison des plans](https://cloudinary.com/pricing/compare-plans), [facturation](https://cloudinary.com/documentation/billing_and_plans).

- 25 crédits par mois.
- 1 crédit = 1 Go de stockage, ou 1 Go de bande passante image, ou 1 Go de bande passante vidéo sur le plan Free.
- Pas de carte bancaire pour s'inscrire.
- Taille maximale d'une image : 10 Mo.
- Taille maximale d'une vidéo : 100 Mo.
- Résolution maximale d'une image : 25 mégapixels.

Les vidéos prévues ici font 20 à 45 secondes, en MP4 vertical 1080×1920. Une telle durée reste en général sous 100 Mo si le fichier est un export réseau social classique. Le risque apparaît si le débit est très élevé, par exemple un export peu compressé. Pubnevo refuse localement une vidéo de plus de 100 Mo et une image de plus de 10 Mo, avant tout envoi Cloudinary.

Une photo 1080×1920 fait environ 2 mégapixels, donc sous la limite de 25 mégapixels. Elle peut toutefois dépasser 10 Mo si elle est en PNG peu compressé. Dans ce cas, il faut un JPEG plus léger, sans passer par une transformation Cloudinary.

## Ce que fait Pubnevo

- À la validation humaine, le fichier local part vers Cloudinary, `resource_type` image ou vidéo, dossier `pubnevo/<id-client>`.
- La `secure_url` HTTPS est enregistrée en base.
- L'option « supprimer de Cloudinary après publication confirmée » est activée par défaut.
- Le tableau de bord lit l'API usage et affiche une alerte à 80 % des crédits.

Aucun envoi Cloudinary n'a encore été exécuté depuis cet environnement : les identifiants ne sont pas présents ici.
