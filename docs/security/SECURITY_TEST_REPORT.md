# Procès-verbal local

Environnement Windows, PHP 8.2.12, Node 24.19.0, SQLite en mémoire et Chrome avec réponses simulées. Exécuter depuis la racine avec PHP et Node sur le PATH. Les tests PHP utilisent des données fictives.

|Commande ou contrôle|Référence|Après modification|
|---|---|---|
|php -l sur les 59 PHP du backend|Résultat initial non repris|59 réussis|
|node --check sur js, sw.js et le générateur|Non mesuré|Réussi|
|node --test tools/*.test.cjs|21/21|21/21|
|php tools/portal-access.test.php|Réussi|Réussi|
|php tools/localization-php.php|Réussi|Réussi|
|node tools/localization-release.cjs|38 fichiers|38 fichiers validés|
|php tools/security-policy.test.php|Absent|Réussi|
|node tools/localization-browser.cjs|Non mesuré|30 contrôles par largeur à 390, 768 et 1440 px, aucune erreur remontée|
|node tools/infinityfree.cjs --verify-only|Absent|39 modules transformés et analysés syntaxiquement, sans génération SQL|
|git diff --check|Non mesuré|Code de sortie 0|

Le test de politique exécute une rotation PHP réelle en CLI, vérifie la disparition des attributs et du jeton antérieurs, la borne de 28 800 secondes, le refus des anciennes sessions, les rôles, les champs et les métadonnées du navigateur. Il contrôle un aller-retour de mot de passe PHP sans compte réel. Il simule les compteurs en transaction SQLite, le refus au-delà du quota, le renouvellement et le rollback. Il teste PNG, texte, dépassement de taille et journal filtré. Le câblage des quatre connexions, des deux opérations galerie, des options PDO, du cache et de la réponse de réinitialisation repose sur des assertions de source.

Ces contrôles n’exécutent pas une requête multipart, un service HTTP réel ou une connexion MySQL. Le navigateur simule les réponses, sans prouver les droits serveur. Les contrôles de galerie JPEG et WebP, les collisions simultanées, les en-têtes Apache, la restauration, MFA, les notifications et les droits interclasses restent Not Verified. Aucun résultat de scan offensif, de recherche de secrets, de SCA, de SonarCloud ou de tests de production. Aucune preuve d’une architecture multi-tenant ou d’un webhook à valider dans le périmètre examiné.
