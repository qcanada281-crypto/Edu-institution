# Conditions de mise en service

Décision actuelle **publication suspendue**. Aucun transfert effectué.

1. Restaurer une copie anonymisée dans une préproduction séparée. Vérifier PHP, fileinfo, PDO MySQL, disponibilité des sessions, HTTPS et droits DML du compte. Provisionner rate_limits avec la clé primaire composite prévue dans config.php. Vérifier la charge sous adresse partagée, les transitions de minute et le comportement lors d’une indisponibilité.
2. Utiliser `node tools/infinityfree.cjs --verify-only` pour contrôler la transformation sans produire de compte ni exporter de base. Livrer les modules de connexion et config.php ensemble. Garder docs, tests, archives, outils et fichiers locaux hors htdocs. Une mise à jour de traduction seule ne transporte pas toutes ces modifications.
3. Sur Apache de recette, confirmer le support de mod_headers, Options et des règles d’accès. Vérifier le rendu des images existantes, les noms avec plusieurs points, PDF, polices, iframe autorisée, HTTPS et la politique de cache. Vérifier l’absence d’index de répertoire. La CSP ajoutée limite uniquement les ancêtres et la base des URL. Évaluer une CSP scripts en mode rapport avant application. HSTS exige une validation HTTPS préalable.
4. Exécuter les parcours par rôle et par langue avec données fictives et sauvegarde restaurable. Faire valider MFA, accès aux documents privés, journalisation protégée et droits du fournisseur. Ne publier qu’après accord explicite. Utiliser FTPS avec certificat vérifié et compte dédié.
5. En cas de boucle de connexion, erreur 5xx, refus incorrect ou perte de traduction, interrompre la livraison et restaurer le paquet cohérent précédent.

Repères de configuration [CIS](https://www.cisecurity.org/cis-benchmarks) et [OWASP CSP](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html). La configuration réelle de l’hébergeur reste inconnue.
