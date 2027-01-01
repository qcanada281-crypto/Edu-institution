# Réponse aux incidents

Le responsable technique reçoit les alertes. La direction pilote la réponse en cas d’accès possible à des données scolaires. Attribuer des suppléants et un canal privé avant publication.

- Surveiller les événements http_401, http_403, http_429, session_expired, limiter_error, database_error, gallery_error et reset_error. Les trois premiers couvrent les réponses passant par json_response. L’application écrit vers le journal PHP. Tester sa collecte et son contrôle d’accès avant activation. Une panne persistante ou une exposition suspectée nécessite une escalade immédiate.
- Horodater en UTC, consigner la portée estimée et les décisions. Préserver une copie protégée des preuves. Ne pas joindre de bulletins, identifiants de session ou mots de passe aux tickets.
- Isoler la fonction affectée, demander l’accord pour toute modification en production et coordonner révocations et notifications avec la direction et le référent compétent.
- Reproduire le comportement sur données fictives, vérifier la correction et le retour au service. Surveiller les erreurs, documenter la cause et assigner les actions de suivi.

Collecte centralisée, alertes et exercice de crise Not Verified. Références [NIST SP 800-61r3](https://csrc.nist.gov/pubs/sp/800/61/r3/final) et [OWASP Logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).
