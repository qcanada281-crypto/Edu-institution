# Modèle STRIDE

Navigateur → PHP → session et MySQL. Les fichiers passent aussi par Apache. Le paquet passe des outils locaux à l’hébergeur. Les informations des mineurs restent privées à chaque frontière.

|Risque|Impact métier|Contrôle et preuve recherchée|
|---|---|---|
|Usurpation|Lecture d’un dossier tiers|Renouvellement et expiration de session testés|
|Altération|Notes modifiées|Attribution serveur et transaction annulable sur jeu fictif|
|Répudiation|Décision non traçable|Journal protégé et horodaté des opérations sensibles|
|Divulgation|Documents ou données d’enfant affichés|Filtrage par propriétaire et absence de cache partagé|
|Indisponibilité|Cours inaccessibles|Quotas de fichiers et exercice de reprise|
|Élévation de privilèges|Accès administratif indu|Refus par défaut et tests par rôle|

Ce sont des scénarios de conception, sans constat d’incident.
