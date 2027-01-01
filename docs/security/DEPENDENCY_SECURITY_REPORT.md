# Dépendances

Le [SBOM CycloneDX 1.5](sbom.cdx.json) est un instantané de 34 entrées. Il recense 32 paquets Node de l’environnement de test hors livraison et deux bibliothèques CDN observées dans les pages, Font Awesome 6.5.1 et html2pdf.js 0.10.1. Les empreintes originales disponibles sont reprises du verrou local, sans vérification des artefacts distants. Les polices dynamiques, extensions serveur et dépendances transitives des bundles CDN restent hors inventaire.

Reproduction depuis la même installation avec `node tools/security-sbom.cjs`. Le fichier interne npm local est ignoré par Git. Sans manifeste et verrou de projet validés, une nouvelle installation identique n’est pas garantie. Inventaire sans analyse d’avis de sécurité, sans validation externe du schéma et sans mise à jour de paquet. Validation des versions et intégrité des ressources distantes requises avant publication.

La CI de contrôle local utilise un checkout épinglé, sans persistance des identifiants ni secret applicatif. SonarCloud reste séparé. Exécution distante Not Verified.
