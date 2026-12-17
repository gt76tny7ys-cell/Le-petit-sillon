# Le Petit Sillon — automatisation des guides (V1 non déployée)

Branche de préparation uniquement. Ne pas fusionner avant la recette complète.

## Installation initiale (une seule fois)

1. Dans la banque éditoriale permanente, Extensions > Apps Script. Créer le script lié et remplacer Code.gs par le fichier de cette branche.
2. Dans Paramètres du projet > Propriétés du script, ajouter BREVO_API_KEY (clé API créée dans Brevo) et TURNSTILE_SECRET (clé secrète du widget Cloudflare existant). Ne jamais mettre ces clés dans GitHub, le HTML, le tableur ou une conversation. CATALOGUE_ID est détecté lors de l'initialisation du script lié. SIGNING_KEY est générée sur le serveur. BREVO_SENDER_EMAIL est choisi parmi les expéditeurs actifs, sinon le renseigner selon le journal.
3. Exécuter initialiser_ depuis l'éditeur et autoriser les accès. L'initialisation ne doit envoyer aucun e-mail. Elle copie le PDF 1 historique dans le Drive privé si nécessaire, vérifie le PDF 2, la liste Brevo et les attributs. Si la fonction n'est pas proposée dans le sélecteur, l'appeler via une fonction temporaire d'éditeur puis supprimer cette fonction avant déploiement.
4. Déployer > Nouveau déploiement > Application Web. Exécuter en tant que propriétaire; accès « Tout le monde » (anonyme, si permis par le compte). Transmettre uniquement l'URL publique /exec. Garder les anciennes automatisations en pause.
5. L'assistant renseignera l'URL dans le formulaire de préparation et testera le catalogue public, qui ne doit exposer ni ID Drive ni contacts ni secrets. Ajouter/vérifier la politique de confidentialité et ses liens avant mise en production. Tester la soumission depuis une page sur l'hôte GitHub Pages autorisé.

## Recette obligatoire

- Tester guide 1 seul, guide 2 seul, les deux, et répétition avec un contact existant; vérifier une seule livraison transactionnelle par demande et les valeurs Brevo.
- Vérifier le refus sans CAPTCHA, sans coordonnées, avec un guide inconnu, ou avec un jeton de téléchargement modifié/expiré. Vérifier les PDF sur ordinateur et smartphone. Vérifier le consentement optionnel et l'absence de réabonnement automatique.
- Vérifier l'expéditeur et la délivrabilité; les liens signés expirent après 30 jours et sont partageables pendant cette période. La protection ne peut pas empêcher un destinataire de redistribuer le PDF.
- Ne pas casser les QR ni modifier les URL. Remplacer seulement les pages sur les chemins existants après validation. Les guides déjà publiés dans le dépôt public et son historique demeurent accessibles; traiter leur migration distinctement sans casser les liens envoyés par le passé. Les futurs PDF ne devront jamais être commis dans un dépôt public.
- La bibliothèque des guides doit également être générée depuis le catalogue; cette adaptation reste à faire après validation du service.

## Nouvelle parution

Déposer le PDF privé dans Drive et ajouter une ligne dans Catalogue des guides (ID unique guide-N, numéro, titre stable, mois, ID Drive, état PRÊT, description). Le service trie par numéro décroissant, affiche automatiquement le dernier guide présélectionné et ajoute au besoin les nouvelles options Brevo. Les envois sont génériques; aucune branche ou campagne à créer. La taille maximale V1 est de 15 Mio par PDF; vérifier la taille et la compatibilité des téléchargements avant publication. Ne pas changer les titres utilisés comme options Brevo sans stratégie de migration.
