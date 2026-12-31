# Instagram : ce qui bloque encore

Compte visé : Instagram professionnel, même application Meta que Facebook. Rien n'a été publié sur Instagram depuis Pubnevo.

Les documents Meta ne sont pas alignés sur le quota : la référence `media_publish` indique 50 publications par 24 heures, le guide Content Publishing indique 100. Pubnevo lit `content_publishing_limit` avant d'envoyer, et refuse si le quota renvoyé par l'API est atteint.

| Point | Qui le fait | Statut actuel |
| --- | --- | --- |
| Cas d'usage Instagram dans l'application Meta | Anthony, tableau de bord Meta | À vérifier. Sans le produit Instagram et le cas de publication de contenu, l'API refuse. |
| Autorisations `instagram_basic` et `instagram_content_publish` | Anthony dans Meta, Pubnevo les demande déjà dans l'URL OAuth | Demandées par le code. Accord réel non confirmé ici. |
| Liaison du compte professionnel à la Page Facebook | Anthony, dans Instagram et la Page | À confirmer. Pubnevo ne connecte Instagram que si Meta renvoie `instagram_business_account`. |
| Page Publishing Authorization | Anthony, si Meta l'exige pour la Page | Inconnu. Meta indique que la publication Instagram échoue tant que la PPA exigée n'est pas faite. |
| Compatibilité des URL Cloudinary | Code Pubnevo | En préparation. L'URL HTTPS de l'original est prévue. Aucun téléchargement Meta n'a encore été observé. |
| Photo JPEG uniquement | Anthony pour le fichier, Pubnevo pour le refus | En préparation. Instagram refuse PNG et WEBP. |
| Reel : `media_type=REELS`, attente `FINISHED`, puis `media_publish` | Code Pubnevo | En préparation. Le code attend le traitement. Aucun test réel. |
| Story : `media_type=STORIES` | Code Pubnevo, choix du format dans le brouillon | En préparation. Aucun test réel. |
| App Review | Anthony, tableau de bord Meta | Nécessaire dès que l'application sert des comptes qui n'ont pas de rôle sur l'application. Pour le compte d'Anthony, le mode développement peut suffire s'il est administrateur. |
| Vérification de l'entreprise | Anthony, Meta Business | Nécessaire pour l'accès avancé et les comptes clients. Non faite ici. |
| Limite 50 publications / 24 h | Meta applique la limite. Pubnevo lit le quota. | Documenté. Aucun appel réel `content_publishing_limit` n'a été fait ici. |

Instagram n'est pas opérationnel.
