# Suivi des phases

## Publication du 1 janvier 2027 après accord du propriétaire

Après le bilan initial, 14 fichiers publiés par FTPS avec relecture binaire de chaque fichier. La route backend/login.php absente du serveur n’a pas été ajoutée. Aucune migration ni rotation de secret. Les pages d’accueil, enseignant, élève/parent et galerie ont affiché leur contenu en HTTPS avec HTTP 200 dans Chrome, sans soumission de formulaire. Les transactions authentifiées, le comportement MySQL du compteur et les téléchargements restent Not Verified. La copie temporaire des fichiers d’origine ne contient pas la base de données.

|Phase|État et preuve locale|Reste à vérifier|
|---|---|---|
|01 Audit|Inventaire fonctionnel et référence consignés|Not Verified pour la revue exhaustive|
|02 Authentification|Verified en CLI pour rotation, durée et quotas simulés|MFA, récupération, révocation globale et comptes réels de recette|
|03 Autorisation|Verified pour prédicats de rôle et portail|Couverture de chaque objet et classe|
|04 Interface|Verified pour les 90 contrôles simulés|Cache réel et CSP complète|
|05 Backend|Verified pour les champs et le contrat d’erreur ciblé|Traitement exhaustif des exceptions|
|06 API|Verified pour la décision Fetch Metadata|Jetons CSRF et méthodes par action|
|07 Données|Verified sur SQLite pour les compteurs|MySQL, concurrence, droits, chiffrement et restauration|
|08 Fichiers|Verified pour le prédicat PNG et deux refus|Envoi réel, autres formats et stockage privé|
|09 Secrets|Modèle et exclusions créés|Not Verified pour valeurs et historique. Rotation Pending Approval|
|10 Infrastructure|Verified pour transformation PHP, livraison FTPS et quatre pages HTTPS|Restauration, règles Apache détaillées et parcours authentifiés Not Verified|
|11 Dépendances|SBOM généré et CI configurée|Not Verified pour avis de sécurité, scans et exécution distante|
|12 IA|Not Applicable dans les modules examinés|Réévaluer si ajout d’un modèle, agent, outil externe ou base vectorielle|
|13 Incidents|Verified pour la liste d’événements locale|Alertes, collecte protégée, durée de rétention et exercice|

Mettre à jour après chaque recette avec date, responsable, environnement et preuve. Les statuts Verified sont limités à la colonne centrale.
