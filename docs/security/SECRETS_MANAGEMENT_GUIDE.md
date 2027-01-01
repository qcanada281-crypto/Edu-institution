# Gestion des secrets

1. Attribuer à chaque environnement un compte distinct et un responsable. Conserver les valeurs dans le coffre de l’organisation. Le registre doit contenir uniquement le responsable, le service, la date de rotation et l’échéance.
2. En local, exporter les variables de .env.example dans le processus. PHP ne lit pas ce fichier automatiquement. Ne pas publier ce modèle. Le générateur de production remplace la configuration locale et dépend d’un fichier privé spécifique à l’hébergement.
3. Avant ouverture, vérifier que le fichier privé reste inaccessible au public. Privilégier un stockage hors racine lorsque le fournisseur le permet. Ne jamais diffuser de valeur dans les journaux, sauvegardes en clair ou tâches de CI.
4. Après accord du propriétaire, créer une nouvelle valeur, la distribuer au service, vérifier sur environnement isolé puis révoquer la précédente. Conserver uniquement la preuve de rotation.

Les exclusions Git ne retirent rien de l’historique ni des fichiers déjà suivis. Aucun inventaire de valeurs, aucune rotation et aucune vérification de l’historique effectués.
