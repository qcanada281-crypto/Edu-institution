# Audit de localisation arabe et français

Version du 1er janvier 2027 pour Kawkab Al Ouloum

## Résultats locaux

Le catalogue partagé de `js/messages.js` contient 2 094 entrées. Les 2 094 clés ont un texte arabe et un texte français. Le contrôle automatisé trouve zéro clé dupliquée, valeur vide ou écart de paramètres entre les deux langues. Ce décompte mesure le catalogue, pas la couverture de tous les parcours.

Les tests ont porté sur les 15 pages HTML à la racine, y compris les éléments masqués, les libellés de formulaires, les infobulles et les attributs d’accessibilité. L’analyse a aussi porté sur les modèles JavaScript, les messages PHP et les styles directionnels. Les fichiers utilisateur, les photos, les secrets, les sauvegardes et les données de production sont hors du périmètre des traductions.

| Vérification | Résultat |
| --- | --- |
| Node, tests existants et nouveaux tests avec jsdom | 21 réussites sur 21 |
| Contrôles PHP des réponses, du repli et des paramètres | Réussis |
| Syntaxe PHP | 58 fichiers applicatifs valides |
| Syntaxe JavaScript | 24 scripts et le service worker valides |
| Chrome local | 15 pages × 2 langues × 3 largeurs, 90 contrôles de direction et de largeur réussis |
| Compilation de la sélection de production | 38 fichiers préparés et 11 traitements PHP testés hors ligne |
| Mise en forme des modifications suivies | git diff --check réussi |

Les largeurs de test sont 390, 768 et 1 440 pixels. Les tests ont utilisé Chrome sans chargement des ressources externes. Ils contrôlent le débordement horizontal de la page, sans garantir l’absence de troncature dans chaque composant. Les tests parcourent les menus de la direction et du secrétariat avec des sessions de démonstration, les six rubriques du compte enseignant et les espaces élève et parent avec des réponses simulées. Ils vérifient aussi le maintien du code saisi, du semestre sélectionné et du nom de l’élève. Le contrôle de langue des données dynamiques reste partiel, notamment pour les noms propres des annuaires et des listes administratives.

## Fichiers et corrections

- Pages modifiées — `about.html`, `admin.html`, `contact.html`, `courses.html`, `gallery.html`, `index.html`, `inscription.html`, `les notes.html`, `lessons.html`, `login.html`, `programs.html`, `reset_password.html`, `reset_password_form.html`, `teacher.html`, `teachers.html`.
- Interface — `js/i18n.js`, `js/messages.js`, `css/i18n.css`, `sw.js`. L’arabe est la langue initiale. Le choix est enregistré localement et dans un cookie limité au chemin de l’application. Le service worker conserve la préférence pour la page hors ligne et les notifications.
- Scripts adaptés dans `js/` — admin, admin-courses, admin-gallery, admin-notices, blog, gallery, lessons, portal, school-app, script, teacher et teachers. Les contrôles couvrent entre autres le code élève, le prénom, le nom, le sexe, la classe, les absences, les semestres, les notes et les messages de connexion.
- Styles adaptés dans `css/` — admin-login, admin-page, faculty-directory, inner-pages, mobile-public, school-footer et teacher-profile.
- PHP dans `backend/` — i18n, config, admin_auth, blog_api, courses_api, dashboard, forgot_password, gallery_api, get_courses, logout, notifications_api et subscribe_newletter. Les réponses traduisent les champs de service et conservent les données métier.
- Livraison et contrôles dans `tools/` — infinityfree.cjs, production-client.cjs, localization-release.cjs, publish-localization.py, localization.test.cjs, localization-browser.cjs, localization-live.cjs et localization-php.php.

Les textes existants servent de repli dans les composants historiques. Le système utilise les clés explicites et reconnaît aussi les textes connus injectés après chargement. Une formulation inconnue reste dans sa langue d’origine. Les champs saisis ne sont pas réécrits. Dans les zones dynamiques sans marqueur de protection, un contenu identique à un libellé connu peut encore être traduit à l’affichage.

## Hébergement

Publication terminée et contenu relu avec succès pour 45 fichiers, dont 14 pages HTML, 8 fichiers PHP, 8 feuilles de style et 15 fichiers JavaScript, service worker compris. Le test Chrome sur le domaine public a réussi sur les 14 pages publiées. Il a vérifié la langue du titre, le passage dans les deux sens entre RTL et LTR, la persistance entre les pages et l’absence des scripts de démonstration. Le test a bloqué les requêtes autres que GET et les ressources externes. Il ne constitue pas un test de connexion en production.

Le déploiement FTPS utilise le domaine kawkab-alouloum.site.je et le répertoire /htdocs. Le processus vérifie le contenu temporaire avant renommage puis relit le chemin final. Les modifications du code commun PHP s’appliquent à la version distante pour conserver les paramètres de l’hébergeur. Aucun import SQL, changement de mot de passe, envoi de notification ou transfert de fichiers utilisateur n’est prévu.

La page about.html reste la redirection de production existante. Les fichiers locaux backend/get_courses.php, backend/subscribe_newletter.php, backend/forgot_password.php et backend/dashboard.php étaient absents du serveur et n’ont pas été créés. Les deux pages de récupération utilisent backend/reset_password.php.

## Limites

Les diagnostics techniques, les scripts de migration, les données libres de la base et les contenus rédigés par les utilisateurs ne sont pas certifiés bilingues. Les exports PDF réels, les courriels, les notifications système, WhatsApp, les sélecteurs natifs du navigateur, les erreurs de production et les opérations authentifiées sur des données réelles ne sont pas vérifiés de bout en bout. La couverture globale et le nombre de chaînes dynamiques encore non traduites restent indéterminés.

## Reproduire les contrôles

Avec Node, jsdom 31.3.0, Playwright 1.66.1, Chrome, PHP et Python depuis la racine du projet sous Windows, exécuter les commandes suivantes.

```powershell
node --test tools/*.test.cjs
node tools/localization-browser.cjs
D:\xammpp\php\php.exe tools/localization-php.php
python -B tools/publish-localization.py --check
node tools/localization-live.cjs
```

