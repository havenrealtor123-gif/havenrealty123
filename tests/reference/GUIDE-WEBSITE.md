# Haven Website — guide du prototype intégré

## Installation

Décompresser l'intégralité de l'archive. Ouvrir le dossier racine avec VS Code / Live Server, ou exécuter depuis ce dossier `python -m http.server 8080` (sous Windows, `py -m http.server 8080` si nécessaire). Utiliser **le même hôte et le même port pour les trois interfaces**. Les ouvertures en `file://` ne garantissent pas le partage du localStorage.

| Espace | URL locale |
|---|---|
| Site public connecté | http://localhost:8080/public-preview.html?tenant=morgan |
| Démonstration visuelle (biens fictifs, non publiés) | http://localhost:8080/public-preview.html?tenant=morgan&demo=1 |
| CRM agent | http://localhost:8080/login.html?tenant=morgan |
| Administration | http://localhost:8080/admin/index.html |

Identifiants initiaux : agent `alex.morgan@example.com` / `Haven2026!` ; administrateur `admin@haven.example` / `AdminHaven2026!`. Ces mots de passe sont fictifs et peuvent avoir changé localement dans une installation existante.

## Tester le parcours complet

1. Ouvrir le CRM agent, se connecter, puis Propriétés. Choisir un bien Actif et le publier. Pour tester la location, modifier un autre bien actif, choisir Location et saisir son loyer mensuel ; enregistrer et publier.
2. Ouvrir Mon site web. Vérifier que le site est activé et que les formulaires souhaités sont autorisés. Ouvrir mon site.
3. Le catalogue connecté n'affiche que les biens réellement publiés. Le nom du site, le profil, le logo, la photo, la biographie, les coordonnées et le SEO viennent des paramètres existants. La couleur bleue initiale de l'ancienne maquette est interprétée comme le preset doré de ce nouveau thème ; une autre couleur personnalisée est appliquée au site.
4. Filtrer Vente / Location, ville, type, budget et chambres ; modifier le tri et la vue grille/liste. Ouvrir un bien, changer les images et ajouter/retirer un favori. Les favoris sont privés au navigateur et au tenant, indépendants du CRM.
5. Demander une visite avec des données fictives. Vérifier dans Leads, Tâches et la fiche propriété. Une nouvelle demande avec le même email retrouve le lead existant ; une tâche est créée si l'automatisation est activée. Une demande de visite n'est pas un rendez-vous confirmé.
6. Dépublier le bien dans le CRM et recharger le site : le bien n'est plus accessible publiquement. Suspendre un site ou un agent dans l'administration : le site connecté devient indisponible.
7. Le paramètre `tenant` identifie l'agent dans le registre partagé de démonstration. Ne pas supprimer ce paramètre en testant plusieurs agents. Tous les liens internes de Haven Website le conservent.

## Pages et fonctionnalités

Le site utilise des routes HTML par paramètres d'URL, à partir de `public-preview.html` : accueil, propriétés (grille/liste), biens en vedette, détail, favoris, services, à propos, quartiers, projets, témoignages/engagements, blog, article, FAQ, contact, confidentialité et page 404. Exemples : `?tenant=morgan&view=properties&transaction=Location`, `?tenant=morgan&view=detail&id=p1`, `?tenant=morgan&view=contact`. Les liens permettent aussi de revenir en arrière avec l'historique normal du navigateur.

Les formulaires de contact, visite et vente/estimation réutilisent les fonctions `publicContact`, `receiveInquiry` et `save` du CRM existant. Le formulaire de newsletter enregistre uniquement une manifestation d'intérêt dans le CRM (pas d'envoi d'email). Les vues des annonces connectées sont comptabilisées au plus une fois par bien et par session d'onglet. La démonstration visuelle utilise uniquement les biens fictifs d'origine et ne publie pas les données privées du CRM. Les avis illustratifs ne sont pas présentés comme de vrais avis de clients.

## Référence visuelle et médias

Référence : Realtor Pal, Oxaart, aperçu Home 2 (Hero centré, cartes de services superposées, présentation agent, bandeau bleu ardoise, biens en vedette, quartiers, parcours, bénéfices, témoignages, newsletter et pied de page). https://themeforest.net/item/realtor-pal-real-estate-agent-elementor-pro-template-kit/40207166

Il s'agit d'une recréation indépendante en HTML/CSS/JavaScript, pas d'un export du kit Elementor ni d'une copie pixel pour pixel. Aucun code, logo, photo ou vidéo du kit payant n'est redistribué. Le kit indique que les photos de démonstration nécessitent leur propre licence.

- `assets/website/hero.mp4` : vraie vidéo MP4 H.264 locale, 1280 × 720, 10 s, muette et en boucle. Elle est constituée d'un mouvement de caméra sur une illustration architecturale originale (et non d'une prise de vue réelle). `hero-poster.png` est son image de secours. Les deux fichiers sont remplaçables sans changer le code. Pour un rendu immobilier photographique, télécharger une vidéo sous une licence adaptée ou utiliser une vidéo appartenant à l'agent, l'encoder en MP4 H.264, et remplacer `hero.mp4` ainsi que le poster. Exemple de vidéo à examiner/télécharger sous sa licence : https://www.pexels.com/video/luxurious-modern-home-with-tropical-garden-aerial-view-39105127/ (Alef Morais). La récupération du fichier distant n'a pas été possible dans l'environnement de création.
- Les photos éditoriales et celles du mode démonstration sont des références distantes Unsplash (https://unsplash.com/license), avec illustrations locales de repli. Le chargement distant nécessite Internet et n'a pas pu être vérifié dans le navigateur isolé. Elles ne représentent pas les biens réels de l'agent. Avant commercialisation, substituer des médias dont les droits sont vérifiés.
- Le catalogue connecté affiche exclusivement les photos importées par l'agent, ou les illustrations du CRM explicitement identifiées. La photo de profil est également celle enregistrée par l'agent ; si elle manque, un visuel de remplacement est affiché.

## Fichiers et validation

Toutes les sources originales de Haven_Platform_Admin_CRM.zip sont conservées à l'identique, à l'exception de `public-preview.html`, où deux références CSS/JS supplémentaires ont été ajoutées. Aucun style ni script administrateur ou CRM n'a été réécrit.

Nouveaux fichiers : `assets/website/site.css`, `site.js`, `architecture.svg`, `hero-poster.png`, `hero.mp4` et ce guide.

Validation : contrôle de syntaxe JavaScript, comparaison binaire des fichiers d'origine, rendu Chromium isolé de l'accueil et 13 routes secondaires, filtres, vue liste, favoris, galerie, formulaire de visite, création du lead et de la tâche, blocage d'une annonce non publiée, menu responsive et contrôle pause de la vidéo. La navigation HTTP locale a été bloquée par l'environnement de test. Les parcours ont donc été testés dans un document isolé avec stockage simulé ; ils ne constituent pas une validation complète multipage ou une garantie absolue de non-régression.

**Prototype uniquement :** aucune authentification serveur, aucune isolation de production, aucun paiement réel, aucune vérification DNS réelle, aucun envoi d'email. Ne pas utiliser de données personnelles réelles. En production, utiliser Next.js, Supabase et RLS avec un endpoint public qui ne retourne que les champs autorisés ; traiter les demandes côté serveur, avec anti-abus et validation.
