# Contrats API

35 références PHP distinctes littérales dans le HTML et le JS hors scripts de démonstration. Une référence peut couvrir plusieurs actions. Le total ne mesure ni les routes dynamiques ni les autorisations vérifiées.

|Famille|Contrat attendu|Preuve initiale|
|---|---|---|
|Connexion et sortie|Identité établie côté serveur, renouvellement puis invalidation|Lecture partielle des flux de connexion|
|Portail, annonces, avis|Élève courant, lien parental et classe courante|Tests unitaires de la garde|
|Enseignement|Session enseignant et affectation par classe|Lecture de la garde de rôle uniquement|
|Administration|Rôle autorisé par opération|Lecture de la garde commune uniquement|
|Galerie et documents|Lecture selon visibilité, écriture autorisée, validation du fichier|Not Verified en HTTP|

Pour la recette, relever par action la méthode, le rôle, l’objet, le résultat attendu, le statut et l’absence de mutation lors d’un refus. Utiliser uniquement une base jetable. [Référence OWASP API](https://owasp.org/API-Security/editions/2023/en/0x11-t10/).
