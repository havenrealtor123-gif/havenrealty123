# Haven Platform — prototype intégré Admin + CRM agent

## Démarrage (sans dépendance externe)

Décompresser l'archive dans un dossier. Ouvrir un terminal **dans ce dossier** et lancer :

```bash
python -m http.server 8080
```

Ou utiliser Live Server dans VS Code. Ouvrir `http://localhost:8080/admin/index.html` (administration), ou `http://localhost:8080/login.html?tenant=morgan` (CRM agent historique). Ne pas ouvrir les fichiers directement en `file://` : le stockage partagé et Web Crypto nécessitent une origine commune (localhost/HTTPS). Utiliser exactement le même hôte et port pour les deux espaces. Le premier accès Admin initialise le registre sans écraser les données CRM précédentes de Morgan si elles sont déjà présentes sur cette origine. Sauvegarder la V3 via Paramètres avant toute mise à jour.

## Identifiants de démonstration

- Super administrateur : `admin@haven.example` / `AdminHaven2026!`.
- Alex Morgan : `alex.morgan@example.com` / `Haven2026!`, sauf mot de passe déjà modifié dans la V3.
- Sarah Wilson : `sarah.wilson@example.com` / `Haven2026!` (via lien dédié à l'agent).
- David Miller : `david.miller@example.com` / `Haven2026!` (via lien dédié à l'agent).

Ces comptes et mots de passe sont fictifs. L'accès aux agents supplémentaires passe par Agents & agences → Détails → Ouvrir la connexion CRM. Créer un nouveau compte depuis le même menu. Transmettre son lien et les identifiants fictifs manuellement. Aucun courriel d'invitation réel.

## Modules Admin

1. Vue d'ensemble : MRR, agents, paiements et alertes.
2. Analytics SaaS : ventilation par offres/statuts, indicateurs d'usage des CRM initialisés.
3. Supervision CRM : disponibilité locale, initialisation, accès, liens vers la connexion de chaque espace.
4. Agents & agences : recherche, filtres, fiche, création, modification, suspension/réactivation, réinitialisation du mot de passe et export CSV.
5. Comptes & droits : comptes administrateurs internes, rôle, activation, suspension, changement de mot de passe, matrice des permissions.
6. Abonnements : changement de formule et statut, date de renouvellement, MRR et ARR estimés, export.
7. Offres & tarifs : Standard 29 USD, Premium 59 USD, Team historique 99 USD ; modification des tarifs proposés.
8. Facturation : création de facture fictive, échéance, statut de paiement, détail et justificatif CSV non fiscal, export.
9. Sites & domaines : catalogue et noms de domaine de chaque espace, aperçu, suspension plateforme et déconnexion simulée de domaines personnels.
10. Intégrations : paramètres indicatifs Stripe, Vercel, Supabase, Zillow, Realtor.com, Zapier, Resend, OpenAI ; aucun secret demandé ni requête distante.
11. Support : création, priorité, suivi, résolution et notes de ticket.
12. Audit : journal local des opérations administratives et export CSV.
13. Configuration : nom, email support, durée proposée des essais, notes, export du registre sans empreintes de mot de passe. Profil administrateur : changement du mot de passe.

## Droits

- Super administrateur : tous les modules et actions, création des comptes, agents et rôles, modification du statut d'accès.
- Finance : Dashboard, agents en lecture, abonnements, tarifs, factures, analytics, audit.
- Support : Dashboard, agents et sites en lecture, tickets, audit.
- Technique : Dashboard, agents en lecture, sites/domaines, intégrations, supervision, audit.
- Analyste : Dashboard et analytics agrégés uniquement.
- Agent propriétaire : son CRM ; pas d'accès à l'administration SaaS. Pas de sous-comptes collaborateur dans le CRM pour cette version.

## Liaison technique locale

`assets/js/platform.js` définit le registre commun `haven-platform-v1` et les clés d'espace. `assets/js/app.js` conserve les modules V3 et ajoute le contexte d'agent, le contrôle d'accès, l'offre définie par l'administration et les règles de publication. Les CSS et le design agent historiques sont conservés. Le compte Morgan garde les clés V3 existantes. Les autres agents ont des clés de données, identifiants et sessions séparées par identifiant de tenant. L'identifiant apparaît dans l'URL de connexion/aperçu et reste actif dans l'onglet lors des navigations. Les liens depuis l'administration sélectionnent le bon espace ; aucune usurpation de session agent par l'administrateur. Pour une démonstration, utiliser des onglets séparés et les liens d'espace fournis.

Les changements d'offre sont lus par le CRM. Standard désactive l'usage des domaines personnels sans supprimer leurs paramètres. La suspension d'agent ou l'annulation d'abonnement bloque l'accès CRM et public. Le statut Impayé maintient l'accès en attente d'une régularisation manuelle. La suspension de site bloque le public sans supprimer les annonces. La facturation est manuelle : une facture marquée payée ne modifie pas automatiquement l'abonnement. Les dates d'essai et de renouvellement sont informatives ; pas de tâche de renouvellement automatique. Les tarifs modifiés n'affectent pas les anciennes factures.

L'admin lit les volumes d'activité des CRM enregistrés. Les autres agents sont initialement vides. Les historiques/graphes préexistants du CRM sont des démonstrations. Les indicateurs SaaS sont calculés localement : MRR = somme des tarifs des comptes et abonnements actifs payants ; ARR = 12 × MRR ; encaissements = somme des factures payées. Les comptes en essai, impayés ou suspendus sont exclus du MRR. Pas de calcul de churn historique ni de télémétrie serveur.

## Parcours conseillé

1. Connectez-vous comme super administrateur et créez un agent (nom, email fictif, sous-domaine, offre, mot de passe temporaire).
2. Ouvrez sa connexion CRM via Détails ; connectez-vous avec les identifiants créés ; ajoutez un bien puis publiez-le depuis le CRM.
3. Ouvrez le site public depuis le CRM et envoyez une demande fictive ; observez son apparition dans Leads et les volumes dans Admin après actualisation.
4. Modifiez l'abonnement dans Admin (Standard → Premium) ; contrôlez Mon site web → Domaines dans le CRM ; essayez ensuite Premium → Standard.
5. Suspendez le site dans Admin ; le catalogue public est indisponible. Réactivez-le. Suspendez l'agent ; il ne peut plus accéder au CRM. Réactivez-le et reconnectez-vous.
6. Créez un utilisateur Finance dans Comptes & droits ; déconnectez-vous, connectez-vous avec son compte, vérifiez que les menus de gestion des comptes sont inaccessibles.
7. Créez une facture, changez son statut en Payée, observez les revenus, créez un ticket puis résolvez-le. Consultez le journal d'audit.

## Limites de sécurité et de production

Prototype local uniquement, sans serveur applicatif ni base Supabase. L'authentification par empreinte PBKDF2, le RBAC, le multi-tenant, les sessions et l'audit sont des simulations dans le navigateur, pas une frontière de sécurité ; les utilisateurs disposant des outils de développement peuvent modifier les données. Ne saisissez aucune donnée personnelle, financière ou identifiant réel. Le stockage local est limité, les modifications ne sont pas synchronisées entre appareils et il n'y a pas de transactions atomiques entre clés. Les accès DNS/HTTPS, paiements Stripe, factures fiscales, emails, IA, télémétrie, checkout public et intégrations sont à implémenter. Pour la production : Next.js + Supabase Auth/RLS, MFA pour administrateurs, contrôle serveur des droits et des offres, Stripe Billing/webhooks signés, DNS/Vercel, audit serveur et sauvegardes. Les tarifs et droits commerciaux sont des choix de démonstration issus de la V3 ; pas d'achat de domaine ni de facturation réelle.

## Vérification

Syntaxe JavaScript vérifiée avec Node. Tests de rendu et interactions dans Chromium isolé avec stockage, navigation et Web Crypto adaptés au test (PBKDF2 reproduit), car les URL HTTP sont bloquées par l'environnement de test. Vérifiés : affichage des 13 modules admin, création d'un agent et connexion, espace vide, changement d'offre reconnu dans le CRM, suspension et redirection, création compte Finance et contrôle du menu/route interdite, rendu des écrans CRM d'origine, facture et statut de paiement, ticket et résolution, suspension du site public, mode sombre et menu mobile. Les tests ne valident pas exhaustivement tous les boutons, ni la navigation HTTP réelle, ni les services externes. Le nouvel administrateur de domaines et les derniers ajustements de tarifs sont des ajouts vérifiés syntaxiquement. Tester le parcours complet sur localhost avant présentation.
