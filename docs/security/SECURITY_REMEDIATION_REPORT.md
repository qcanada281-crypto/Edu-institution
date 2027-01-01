# Changements locaux

|Phase|Modification|Limites|
|---|---|---|
|02|Les quatre connexions passent par school_begin_login. Renouvellement obligatoire, suppression de tout état précédent et durée absolue de huit heures. Les enseignants ont cinq tentatives par minute et par adresse.|Les anciennes sessions doivent se reconnecter. Le quota inclut les réussites et peut affecter une école partageant une adresse. MFA, révocation sur tous les appareils et récupération de compte restent à valider.|
|03|La garde administrative limite toute liste déléguée à directeur et secrétariat. Les rôles inconnus restent refusés.|Ne démontre pas les droits sur chaque objet.|
|04|Suppression des traces DEBUG dans teacher.js et réponse privée sans stockage dans config.php.|Vérifier les réponses qui réécrivent les en-têtes et le stockage navigateur.|
|05–06|Champs obligatoires scalaires, jeton CSRF de type chaîne, rejet des écritures signalées cross-site par le navigateur. Erreurs techniques masquées pour réinitialisation, connexion DB et galerie.|L’absence de métadonnées reste compatible. Ce filtre ne remplace pas les jetons CSRF par action.|
|07|Mise à jour conditionnelle du compteur avec paramètres liés et clé composite. Création de table seulement si absente. Erreur interne du compteur renvoyée en 503, échec de connexion DB en 500.|Tester les accès simultanés MySQL et provisionner la table avant de restreindre les droits.|
|08|Ajout et remplacement utilisent la même détection du type via fileinfo et dimensions. Noms aléatoires et extensions serveur jpg, png ou webp. Limites de 5 Mio et 25 mégapixels. Les erreurs de formulaire restent traduites.|Ni décodage complet, ni antivirus. Le comportement des autres documents reste à contrôler.|
|09–11|Exclusions Git, modèle sans secret, règles Apache, génération à blanc, CI en lecture et SBOM.|Aucun déploiement ni changement de compte.|
|12–13|Aucun moteur IA observé. Événements de sécurité limités à une liste et une date UTC.|Aucune centralisation active.|

Voir les recommandations [sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) et [fichiers](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).
