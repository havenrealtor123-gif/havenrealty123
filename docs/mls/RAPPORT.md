# Rapport final et non-régression, HAVEN MLS Connect

24 décembre 2026, branche `feature/mls-connect`. Rien n'est appliqué à la base de production ni déployé.

## Résultat

- Le parcours complet fonctionne en mode Démonstration, du Super Admin au visiteur.
- Aucune régression constatée. Modules éteints, les vitrines sont restées identiques à la référence : 167 captures sur 168, et la seule différence (0,336 %) apparaissait déjà entre deux captures du code d'origine.
- **Aucun appel réel à Flexmls, Spark ou RESO n'a été fait**, faute d'identifiants. Le mode Production est codé d'après la documentation officielle, pas validé.

## Tests exécutés

| Test | Avant | Après |
|---|---|---|
| `npm run build` | Réussi | Réussi |
| `tsc --noEmit` | Réussi | Réussi |
| `migrations.mjs`, `database.mjs` | Réussis | Réussis |
| `languages.cjs`, `listing-search.cjs`, `template-import.cjs` | Réussis | Réussis |
| `crm-ui.mjs` | 39 lignes PASS | 39 lignes PASS, les mêmes |
| `micropage.mjs` | Non mesuré (1) | 63 sur 63 (2) |
| Playwright `workflows.spec.ts` | 3 réussis, 3 échoués | 3 réussis, **les 3 mêmes échoués** (3) |
| Playwright `assistant.spec.ts` | Non mesuré | 1 réussi, 7 non exécutés (4) |
| `mls.mjs` (nouveau) | | Réussi |
| `mls-rollback.mjs` (nouveau) | | Réussi |
| `mls-ui.mjs` (nouveau, Edge) | | 24 étapes sur 24 |
| Lint | Aucun outil de lint dans le projet | Idem, non exécuté |

1. Lancé d'abord sans sa compilation préalable obligatoire, donc sans résultat exploitable.
2. Une première exécution s'est interrompue : l'onglet Edge a planté (« Target crashed »). La seconde, seule sur la machine, est complète.
3. Problème préexistant, vérifié en rejouant ces tests sur le code d'origine : ils attendent l'ancien écran d'administration de démonstration et un bouton « Prévisualiser Prestige » absent. Ils n'ont pas été modifiés ni désactivés.
4. Ils demandent un vrai compte HAVEN et une clé Anthropic. À lancer avec `HAVEN_TEST_EMAIL` et `HAVEN_TEST_PASSWORD`.

**Non exécutables à ce jour** : connexion réelle à Flexmls, renouvellement et révocation réels, lecture Spark réelle, RESO, codes PropertyType de votre MLS, envoi réel d'un e-mail d'alerte, tâche planifiée dans Supabase.

La comparaison des 168 captures a précédé les dernières retouches. Côté sites publics, celles-ci ne concernent que `search.css`, chargé seulement quand la recherche HAVEN est ouverte.

## Validé en démonstration

| Parcours du cahier des charges | Où |
|---|---|
| Configuration, test et modules par le Super Admin | `mls-ui` 2 |
| CRM normal sans Flexmls | 1, 3, 15 |
| Connexion, refus, retour falsifié, autorisation | 4 |
| Première synchronisation, provenance, lecture seule | 4, 5 |
| Recherche MLS, suivi, note, recherche enregistrée, lead | 6 |
| Recherche publique sur les 5 modèles, mobile, anglais | 7 |
| Publication refusée sans droit, autorisée en IDX, mentions | 5, 8 |
| Micropage avec annonce MLS et mentions | 8b |
| Micropages, 5 modèles : tout le MLS, secteur, zone dessinée, visite, alerte, panne, modules éteints | 11b à 11e |
| Un autre agent n'accède à rien, ni par l'interface ni par l'API | 8c, `mls` |
| Recherche dans tout le MLS, sans doublon, compteur exact | 9 |
| Demande de visite, alerte, tâche, désinscription | 10, 11 |
| Panne du MLS, suspension des droits | 12, 13 |
| Annonce ajoutée, modifiée, retirée ; tâche planifiée protégée | 14, 1 |
| Déconnexion : jetons et annonces effacés, biens manuels intacts | 15 |

## Défauts trouvés par ces tests, corrigés

- La démonstration exigeait un Client ID que l'écran ne proposait pas.
- L'arrêt d'une alerte échouait (erreur 500).
- Le formulaire de recherche était coupé dans l'en-tête sur Modern, Minimal et sur mobile.
- Un agent sans MLS voyait une invitation à se connecter.
- Boutons et champs débordants, liste illisible sur Luxury.

## Fichiers

**Créés** : `src/lib/mls/` ; `src/app/api/{admin/mls,cron/mls,mls/callback}` ; `src/app/account/flexmls` ; `src/app/properties/{mls,saved}` ; `src/app/alertes` ; `src/app/mls-demo` ; `src/app/leads/[id]/lead-mls.tsx` ; `src/app/website/{search-tab.tsx,search-settings-actions.ts}` ; `src/app/vitrine/[tenant]/{property-search.tsx,property-search-map.tsx,search-actions.ts}` ; `src/components/mls-panel.tsx` ; `public/assets/website/search.css` ; `tests/{mls,mls-ui,mls-rollback}.mjs` ; `docs/mls/`.

**Migration ajoutée** : `supabase/migrations/20261228000100_mls_connect.sql`, additive, avec son retour arrière `supabase/rollback/20261228000100_mls_connect.sql`.

**Modifiés** (23 fichiers, 229 lignes ajoutées, 39 retirées) : `public/admin/admin.js` ; `public/assets/css/crm.css` ; `src/components/{surface,refresh-button}.tsx` ; `src/core/i18n.ts` ; `src/lib/ai/{context,tools}.ts` ; `src/app/api/assistant/route.ts` ; `src/app/assistant/page.tsx` ; `src/app/account/page.tsx` ; `src/app/leads/[id]/page.tsx` ; `src/app/properties/{page.tsx,actions.ts,photo-actions.ts,export/route.ts,[id]/page.tsx,[id]/edit/page.tsx}` ; `src/app/vitrine/[tenant]/{page.tsx,micropage.tsx,listing-photos.ts}` ; `src/app/website/{page.tsx,tabs.tsx,actions.ts}`.

## Décisions techniques

- La démonstration passe par le vrai connecteur Spark ; seul le serveur est simulé. Elle teste donc le code de production.
- Annonces de l'agent dans `properties` : le CRM existant les affiche sans écran parallèle. Annonces suivies à part, marché jamais copié.
- Droits revérifiés par la base à chaque affichage public, pas seulement à la publication.
- Pas de PKCE : FBS ne le documente pas.
- Le code fonctionne sans la migration : modules considérés comme éteints.
- Planification par Supabase, car Vercel Hobby se limite à une exécution par jour.

## Limites

Voir [Limites connues](README.md#limites-connues). Principales : RESO jamais essayé sur un serveur ; 10 000 agents actifs dépasseraient le quota d'une seule clé ; pas d'e-mail aux visiteurs sans Resend ; Matrix et Paragon prévus mais non codés.

## Après réception des identifiants

Suivre [HOW_TO_ACTIVATE_FLEXMLS.md](HOW_TO_ACTIVATE_FLEXMLS.md), dans l'ordre, avec un seul agent pilote.
