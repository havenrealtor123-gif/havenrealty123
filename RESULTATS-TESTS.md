# HAVEN · Résultats de validation

Résultat final du 4 décembre 2026. Build et TypeScript réussis, **6 tests Playwright sur 6** sous Edge et test de migration SQL/RLS réussi dans PGlite. Chaque fichier du ZIP a été comparé à la source de livraison par empreinte SHA-256.

## Sources

| Source | Identification |
|---|---|
| Archive antérieure exacte | `Haven_Platform_Admin_CRM_Website.zip` · SHA-256 `200262D6782B445A014F9652EC15234E54A1C28B0775A62A420744497074A7EE` |
| Cadrage fonctionnel et illustrations | `HAVEN_Proposition_Templates_Websites_illustree.docx` récupéré dans Téléchargements sous ce nom · SHA-256 `051766D73CFABCCE512AD237D78EE17D3ED62F023A57A9FFB367FBC6993EDCD8` |
| Référence de test | Les 29 fichiers de l’archive décompressée ont été vérifiés par empreinte avant leur inclusion sous `tests/reference`. |

## Build et types

- `npm run build` compile l’application de production et génère 20 pages incluant les routes techniques et les anciennes URL.
- `npm run typecheck` génère les types de routes et exécute `tsc --noEmit`.
- `node --check` vérifie la syntaxe des trois scripts historiques modifiés.

## Comparaisons et parcours dans Edge

| Contrôle | Couverture |
|---|---|
| CRM comparatif | 14 écrans, dont vue d’ensemble du site et domaines. Comparaison du texte rendu, avec neutralisation du port local et du nouveau lien Studio. Géométrie de la barre latérale sur le tableau de bord. |
| Admin et Prestige comparatifs | 12 sections Admin et 9 vues Prestige en 1 440 px et 390 px. Comparaison du texte rendu et de la géométrie du contenu principal du site. |
| Annonces et demandes comparatives | Publication d’un bien, demande de visite, déduplication sur email insensible à la casse, deux demandes et deux tâches liées, retrait du bien |
| Studio | Aperçus des cinq modèles, trois largeurs, droits Standard et Premium, domaine principal simulé, brouillon, publication, restauration, maintien de l’adresse et des données CRM |
| Catalogue Admin | Création d’une composition, publication, archivage et audit |
| Reprise de données | Données et identifiants issus de l’archive, accès à l’annonce publiée, favoris et filtre de recherche |

## Migration SQL et RLS

`node tests/database.mjs` exécute la migration dans PGlite avec des équivalents minimaux des rôles et schémas Supabase. Le test vérifie l’isolation tenant, le rôle lecteur, les offres, la protection du brouillon, la publication transactionnelle, l’audit et l’exposition des seules annonces publiques.

## Reproduire

```bash
npm ci
npm run build
npm run typecheck
node tests/database.mjs
npx playwright install chromium
npm test
```

Suite navigateur exécutée sous Microsoft Edge sur Windows. Pour reproduire avec Edge déjà installé, définir `HAVEN_BROWSER=msedge` avant `npm test` (PowerShell : `$env:HAVEN_BROWSER='msedge'`). Playwright démarre Next.js et la référence HTML sur deux ports locaux. Les tests bloquent les requêtes vers les images distantes pour rester reproductibles.

## Limites de la validation

La comparaison porte sur le texte rendu, certaines dimensions et les parcours ci-dessus. Une comparaison pixel par pixel, la couverture exhaustive des actions historiques, les photos externes, les DNS, HTTPS, les intégrations réelles, les paiements et l’exécution sur Supabase hébergé restent à vérifier. Le test SQL utilise PGlite. Le guide indique le raccordement restant.
