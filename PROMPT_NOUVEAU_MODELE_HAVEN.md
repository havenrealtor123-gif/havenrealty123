# Prompt à fournir avec le ZIP d’un modèle HAVEN

Copie le texte ci-dessous dans ChatGPT et joins le fichier `.zip` téléchargé depuis **HAVEN Admin → Modèles de sites web → Télécharger**. Remplace la ligne « Direction artistique souhaitée » par ton brief.

---

Tu es designer et développeur front-end. Je joins une archive ZIP complète d’un modèle de site immobilier HAVEN. Crée **une nouvelle direction graphique** à partir de cette archive et rends-moi **un nouveau fichier ZIP prêt à importer dans HAVEN Admin**.

**Direction artistique souhaitée :** [Décris ici le style, les couleurs, la typographie, les références visuelles, l’ambiance et le public visé.]

## Résultat attendu

- Un modèle visuellement distinct, cohérent sur ordinateur, tablette et mobile. Travaille notamment le hero, la navigation, les cartes de biens, les sections, les boutons, les espaces, les contrastes et les états interactifs.
- Le site doit toujours se lancer localement après décompression : depuis le dossier extrait, lancer un serveur local (par exemple Live Server ou `py -m http.server 8080`), puis ouvrir `http://localhost:8080/`.
- Fournis le **ZIP final en pièce jointe**, avec les fichiers directement à la racine de l’archive. Ne rends pas seulement du code dans la conversation, une image, une maquette ou un fichier HTML isolé.
- Donne aussi un court résumé des changements et le nom du ZIP final.

## Fichiers à modifier pour le design

- `haven-template.json` : conserve `format: "haven-template-v1"`. Pour **ajouter un nouveau modèle**, attribue un `id` inédit en minuscules, chiffres et tirets (exemple : `elegance-atelier`), un `name` et une `description`. Pour **faire évoluer le même modèle**, conserve son `id` ; HAVEN Admin créera une nouvelle version. Garde un `renderer` installé parmi `prestige`, `luxury`, `modern`, `minimal`, `corporate` : il fournit la structure et les fonctions communes.
- Dans `haven-template.json`, règle `design.accent`, `design.background`, `design.foreground` et `design.surface` en couleurs `#RRGGBB`. `design.font` doit être `Georgia`, `Arial`, `Trebuchet MS`, `Times New Roman` ou `Verdana`. `design.radius` doit être un entier de 0 à 40 ; `design.heroAlign` doit être `left` ou `center`.
- `assets/website/custom.css` : ajoute ici les styles propres à la nouvelle direction. Tu peux aussi modifier `assets/website/site.css` et `assets/website/templates.css` si nécessaire : leurs changements CSS sont repris à l’import. Préserve l’affichage responsive et l’accessibilité.
- Tu peux remplacer `assets/website/hero.mp4`, `hero-poster.png` et `architecture.svg` par des médias adaptés, en conservant exactement ces chemins et formats. Respecte les limites : vidéo 10 Mo, PNG 5 Mo, SVG 1 Mo.

## Ce qui doit rester fonctionnel

- Conserve `index.html`, `public-preview.html`, `assets/website/site.js`, `assets/js/app.js`, `assets/js/platform.js` et `assets/css/style.css`, ainsi que les chemins des fichiers. Ils permettent le lancement local et les interactions de référence.
- Ne modifie pas le JavaScript pour obtenir un effet sur la vitrine publiée : HAVEN n’exécute pas le JavaScript importé. Les annonces, formulaires, leads, favoris et contrôles CRM restent gérés par l’application HAVEN.
- Ne change pas `pages.json` : ma demande concerne seulement le design, pas les textes des pages.
- N’ajoute pas de dépendance à installer, d’appel à une API privée, de clé secrète ou de média distant indispensable au rendu. N’utilise pas `@import`, `expression(...)`, `url(data:...)`, `url(javascript:...)` ni `</style` dans le CSS ; l’import les refuse.
- Ne supprime pas les fichiers nécessaires. L’archive doit rester sous 20 Mo, contenir au plus 80 entrées et conserver au minimum `index.html`, `public-preview.html`, `assets/website/site.css` et `assets/website/site.js`.

## Vérification avant livraison

1. Décompresse ton ZIP final dans un dossier vide et vérifie que les fichiers sont à la racine, sans dossier parent supplémentaire.
2. Lance le serveur local et ouvre l’accueil ainsi que les vues propriétés, détail, services, à propos et contact. Vérifie les tailles bureau, tablette et mobile.
3. Vérifie que le site s’affiche sans erreur JavaScript, que les liens et menus fonctionnent, que les médias se chargent et que le texte reste lisible.
4. Vérifie que `haven-template.json` est un JSON valide et que le ZIP peut être réimporté comme **nouveau modèle** ou **nouvelle version** dans HAVEN Admin.

Si une modification souhaitée exige de changer les fonctions métier ou la structure du renderer HAVEN, signale-la dans ton résumé au lieu de prétendre qu’un simple import ZIP l’appliquera à la vitrine publiée.
