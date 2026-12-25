# HAVEN MLS Connect

Documentation technique et fonctionnelle. Voir aussi : [activer Flexmls](HOW_TO_ACTIVATE_FLEXMLS.md), [matrice de compatibilité](COMPATIBILITY.md), [rapport final et non-régression](RAPPORT.md).

## En bref

- Un agent peut connecter son compte Flexmls. Ce n'est jamais obligatoire.
- Tout est éteint par défaut. Huit modules s'ouvrent séparément, pour tous ou pour des agents choisis.
- Ses annonces MLS arrivent dans **Propriétés**, en lecture seule et non publiées. Le reste du marché se consulte à la demande.
- Rien ne devient public sans : clé IDX, accord écrit référencé, configuration non suspendue, module ouvert, donnée fraîche, et choix de l'agent.
- Le mode Démonstration utilise le vrai connecteur Spark contre un faux serveur Spark intégré. Ses données sont fictives, marquées, réservées aux agents choisis.

## Architecture fonctionnelle

```mermaid
flowchart LR
  SA[Super Admin] -->|modules, clés, droits| P[MLS Providers]
  A[Agent] -->|connexion facultative| C[Compte Flexmls]
  C --> S[Synchronisation]
  S --> MP[Mes propriétés]
  A --> E[Recherche MLS] --> F[Annonces suivies] --> L[Leads]
  M[Biens ajoutés à la main] --> MP
  MP -->|publication choisie| V[Sites et micropages]
  E2[Tout le MLS, clé IDX] -->|si autorisé| V
  V --> R[Recherche publique] --> D[Demandes de visite] --> L
  R --> AL[Alertes] --> T[Tâches et historique du lead]
```

Quatre catégories de biens : ajoutés à la main (`properties`, `source = manual`), annonces MLS de l'agent (`properties`, autre `source`), annonces suivies (`mls_listings`), marché (jamais enregistré).

## Architecture technique

```mermaid
flowchart TB
  subgraph Navigateur
    AD[/admin/] ; CRM[CRM] ; SITE[Sites publics]
  end
  subgraph Next.js, serveur uniquement
    API[api/admin/mls] ; CB[api/mls/callback] ; CRON[api/cron/mls]
    AG[agent.ts, market.ts, alerts.ts, ai.ts] ; SY[sync.ts]
    AP{{MlsAdapter}} ; SP[spark.ts] ; RE[reso.ts] ; DE[demo.ts, faux serveur]
  end
  DB[(Supabase, RLS)]
  FX[(Spark API)]
  AD --> API ; CRM --> AG ; SITE --> AG ; CRM --> CB
  API & AG & SY & CB --> DB
  CRON --> SY & AG
  AG & SY --> AP --> SP & RE
  SP -->|Production| FX
  RE --> FX
  SP -->|Démonstration| DE
```

| Fichier de `src/lib/mls` | Rôle |
|---|---|
| `types.ts` | Interface `MlsAdapter`, annonce normalisée, erreurs |
| `spark.ts`, `reso.ts`, `demo.ts` | Connecteurs, faux serveur Spark |
| `oidc.ts`, `http.ts`, `crypto.ts` | Connexion, appels bornés, chiffrement |
| `server.ts` | Configurations, secrets, renouvellement des jetons, journal |
| `sync.ts`, `convert.ts` | File de synchronisation, conversion vers une propriété |
| `agent.ts`, `flags.ts` | Ce qui est ouvert à un agent |
| `market.ts` | Recherche publique, mentions obligatoires |
| `alerts.ts`, `ai.ts` | Smart Matching, assistant IA |

Ajouter Matrix ou Paragon : écrire un `MlsAdapter`, ajouter une ligne dans `mls_providers`, le choisir dans `adapterFor`.

## Modèle de données

```mermaid
erDiagram
  mls_providers ||--o{ mls_configs : ""
  mls_configs ||--o{ mls_connections : ""
  mls_configs ||--o{ mls_secrets : "clé"
  mls_connections ||--o{ mls_secrets : "jetons"
  mls_configs ||--o{ mls_oauth_states : ""
  tenants ||--o{ mls_connections : ""
  mls_connections ||--o{ properties : "annonces de l'agent"
  mls_connections ||--o{ mls_sync_jobs : ""
  mls_configs ||--o{ mls_listings : "copie temporaire"
  mls_listings ||--o{ agent_mls_listings : "suivie par"
  mls_listings ||--o{ lead_properties : ""
  leads ||--o{ lead_properties : ""
  tenants ||--o{ mls_saved_searches : ""
  tenants ||--o| mls_site_settings : ""
  leads ||--o{ property_alerts : ""
  property_alerts ||--o{ property_alert_hits : ""
```

S'y ajoutent `feature_flags`, `mls_logs` et `mls_api_usage`. `properties` gagne neuf colonnes ; les lignes existantes valent `manual`.

## Authentification et multi-agents

```mermaid
sequenceDiagram
  participant A as Agent
  participant H as HAVEN
  participant F as Flexmls
  A->>H: Connecter mon compte
  H->>H: état et nonce à usage unique, 10 min, liés à l'agent
  H-->>A: redirection
  A->>F: mot de passe saisi chez Flexmls
  F-->>A: code
  A->>H: /api/mls/callback
  H->>H: vérifie état, agent, agence, droits
  H->>F: code + secret, de serveur à serveur
  F-->>H: jetons
  H->>H: jetons chiffrés, première synchronisation
```

Une connexion appartient à un utilisateur dans une agence. Jetons, annonces suivies et recherches sont séparés ; un seul processus à la fois renouvelle un jeton.

## Synchronisation

```mermaid
flowchart LR
  C[Toutes les 5 min] --> Q[mls_enqueue_due] --> J[(mls_sync_jobs)]
  J --> K[mls_claim_job, SKIP LOCKED] --> P[Une page] --> U[Insertion ou mise à jour]
  U -->|page suivante| P
  U -->|fin| X[Curseur avancé]
  P -->|quota, panne| W[Reprise plus tard, même page]
  P -->|session expirée| Z[À reconnecter]
```

- **Mise à jour** (15 min) : annonces modifiées depuis le dernier passage, 15 min de recouvrement. **Contrôle complet** (12 h) : retire les annonces disparues. **Annonces suivies** (30 min).
- Identifiant déterminé par le fournisseur, le MLS et la clé de l’annonce, dans chaque agence : répéter une synchronisation ne crée pas de doublon.
- Sans droit de réplication, les données sont effacées 24 h après leur dernière lecture (72 h avec) ; la référence et vos notes restent.
- Lecture de la file avec 10 000 tâches : 2 ms environ dans le test local (PGlite). Avec une clé unique à 1 500 requêtes par 5 min, 10 000 agents toutes les 15 min dépassent la limite : il faudra plusieurs clés, un intervalle plus long ou la réplication.

## Recherche publique et sites

- *HAVEN Property Search* remplace le formulaire de l'accueil et de la page Propriétés des cinq modèles. Sans lui, les pages sont inchangées. Il fonctionne sans Flexmls.
- **Standard** : biens publiés de l'agent. **Avancé (IDX)** : ses biens d'abord, puis « Autres biens du MLS », sans doublon de numéro MLS ni d'adresse.
- Si le MLS tombe, les biens de l'agent restent affichés avec un message.
- **Micropages** (5 modèles) : leur formulaire habituel, un seul. En IDX, il cherche aussi dans tout le MLS ; une annonce d'une autre agence a sa fiche, ses mentions et la demande de visite habituelle. Les alertes se créent sous les résultats. Sans ces modules, rien ne change.
- Une zone dessinée sur la carte d'une micropage est envoyée au MLS par la fonction `polygon()` que Spark documente. Au-delà de 90° de longitude, ou avec RESO, seuls les biens de l'agent sont affichés, avec un message. La carte montre les biens de l'agent et ceux du MLS de la page en cours.
- Réglages : **Mon site web → Recherche**.

## Règles de publication

| Condition | Contrôlée par |
|---|---|
| Module HAVEN MLS Connect ouvert, configuration active, clé IDX, droit coché, accord non expiré | `haven_mls_publishable`, à chaque affichage |
| Annonce relue dans le délai autorisé, statut Actif ou Sous contrat | `haven_public_listings`, `haven_public_micropage_listings` |
| Droit coché seulement avec une référence d'accord | contraintes de `mls_configs` |
| Publication décidée par l'agent, automatique éteinte par défaut | déclencheur `haven_guard_mls_listing`, `mls_site_settings` |

## Sécurité

- Secrets et jetons chiffrés (AES-256-GCM, clé hors de la base, contexte lié au propriétaire), jamais renvoyés au navigateur ni écrits au journal. Changement de clé : placer l'ancienne dans `MLS_ENCRYPTION_KEY_PREVIOUS`.
- HAVEN ne voit jamais le mot de passe Flexmls.
- RLS sur toutes les nouvelles tables. Un membre lit ses connexions, ses annonces suivies, ses recherches, et les liens, alertes et réglages de son agence. `mls_configs`, `mls_secrets`, `mls_oauth_states`, `mls_sync_jobs`, `mls_logs` : serveur uniquement.
- Une annonce MLS ne peut être ni modifiée ni supprimée par un membre, même par l'API Supabase.
- Les champs confidentiels ou masqués (`********`) sont retirés avant enregistrement.
- IA : ni MLS ni adresse MLS transmise sans le module **et** l'accord. Aucun entraînement.

## Points d'accès

| Adresse | Protection |
|---|---|
| `GET, POST /api/admin/mls` | Session administrateur ; écriture limitée aux rôles autorisés ; audit |
| `GET /api/mls/callback` | Session de l'agent, état à usage unique |
| `GET /api/cron/mls` | `Authorization: Bearer CRON_SECRET` |
| `/account/flexmls`, `/properties/mls`, `/properties/mls/[key]`, `/properties/saved` | Session et module |
| `/alertes/[token]` | Jeton aléatoire de 256 bits ; arrêt d'une alerte |
| `/mls-demo` | Session et configuration de démonstration |

## Configuration

| Variable | Rôle |
|---|---|
| `MLS_ENCRYPTION_KEY` | Chiffrement, 32 octets en base64. Requise dès qu'un agent se connecte |
| `MLS_ENCRYPTION_KEY_PREVIOUS` | Ancienne clé, pendant un remplacement |
| `CRON_SECRET` | Tâche planifiée |
| `RESEND_API_KEY`, `HAVEN_MAIL_FROM`, `HAVEN_SITE_ORIGIN` | E-mails d'alerte. Sans elles, seul l'agent est prévenu |

## Maintenance

| Fréquence | Action |
|---|---|
| 5 min | [schedule.sql](schedule.sql) appelle `/api/cron/mls` : file, alertes, purge |
| Hebdomadaire | MLS Providers : agents « À reconnecter », pointe de requêtes, journal |
| Annuelle | Fin de l'accord, remplacement du secret et de la clé de chiffrement |

Dépannage : tableau de l'étape 12 du [guide d'activation](HOW_TO_ACTIVATE_FLEXMLS.md#12-en-cas-derreur).

## Sauvegarde et retour arrière

Du plus léger au plus complet :

1. **Suspendre** la configuration : les annonces MLS quittent les sites.
2. Module **HAVEN MLS Connect** sur Désactivé : le CRM revient à l'état d'avant. Rien n'est supprimé.
3. Revenir au déploiement précédent dans Vercel. L'ancienne version fonctionne avec la nouvelle base ; laissez d'abord le module éteint.
4. Retirer la migration : [rollback](../../supabase/rollback/20261228000100_mls_connect.sql). **Supprime** les données MLS, les alertes et les configurations ; conserve biens manuels, leads, tâches et demandes. Remettre l'ancien code en ligne d'abord.

Avant la migration ou l'étape 4, sauvegarder : Supabase, *Database → Backups* (selon l'offre), ou `supabase db dump --linked --data-only -f sauvegarde.sql` (demande Docker Desktop, absent du poste actuel). Rangez ce fichier hors du dépôt, qui est public.

## Tests

```
node tests/mls.mjs            # connecteurs, chiffrement, droits, synchronisation, RLS
node tests/mls-rollback.mjs   # retour arrière
node tests/mls-ui.mjs         # parcours complet dans Edge, démonstration
node tests/mls-ui.mjs serve   # ouvrir la démonstration locale soi-même
```

## Limites connues

- Aucun appel réel à Flexmls, Spark ou RESO n'a été fait.
- Compteur public parfois supérieur d'une unité ou deux quand un bien manuel et une annonce MLS partagent la même adresse.
- Au plus 25 annonces de l'agent sont exclues par numéro de la recherche MLS ; au-delà, la page les retire à l'affichage.
- Pas de conversion de devise : un agent dont le profil n'est pas dans la devise du MLS ne peut pas se connecter.
- L'export CSV ne contient pas les annonces MLS.
