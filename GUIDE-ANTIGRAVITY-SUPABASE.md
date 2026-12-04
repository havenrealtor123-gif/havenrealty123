# Guide Antigravity et Supabase

## Ouvrir et vérifier le projet

1. Décompresser le ZIP dans un nouveau dossier et ouvrir ce dossier dans Antigravity.
2. Exécuter `npm ci`, puis `npm run dev`. Ouvrir l’URL indiquée avec le compte démo du README.
3. Pour revalider la version de production, exécuter `npm run build`, puis `npm start`. Exécuter `npm run typecheck` pour contrôler les types.
4. Si l’ancien prototype contenait des données locales, faire un export JSON depuis ses paramètres. Les clés locales demeurent compatibles à **origine identique** (protocole, nom d’hôte, port et profil navigateur). Pour reprendre les données stockées sur `http://localhost:8080`, arrêter l’ancien serveur et lancer `npm run dev -- --port 8080`. L’export CRM historique couvre son périmètre d’origine. Le catalogue et l’historique Studio ont leurs propres clés locales.

## Préparer Supabase

Le socle SQL vise une instance Supabase avec Auth et Storage. Les cinq modèles sont insérés par la migration. Pour le développement, utiliser un projet Supabase de test.

```bash
supabase start
supabase db reset
```

Pour un projet distant de test déjà créé, utiliser `supabase link --project-ref VOTRE_REFERENCE`, puis `supabase db push`. Copier `.env.example` vers `.env.local` et renseigner l’URL du projet et la clé publiable. Cette configuration prépare le futur client connecté. Les écrans livrés continuent de lire et d’écrire les données fictives en stockage local.

### Contrat de données

| Élément | Implémentation SQL |
|---|---|
| Locataires et comptes | `tenants`, `tenant_members`, `platform_members`, avec références à `auth.users` |
| Modèles, versions, sites, historique | `templates`, `template_versions`, `sites`, `site_revisions` |
| Domaines | Unicité du nom d’hôte, primaire unique par site, état de vérification et restriction Premium/Team à la lecture par domaine |
| CRM | `properties`, `leads`, `inquiries`, `tasks`, `appointments` avec clés étrangères de même tenant |
| Publication | `publish_haven_site` vérifie les droits, l’offre et le brouillon attendu. Le site, la révision et l’audit sont écrits dans une transaction. |
| Lecture publique | `haven_public_site` renvoie une projection des sites actifs et des annonces publiées, sans les notes privées du bien. |
| Médias | Bucket privé `haven-media`, préfixe par UUID de tenant et politiques Storage |
| Principaux droits | `owner` et `editor` éditent leur espace, `viewer` lit, et `superadmin` a un accès transversal. Les rôles internes supplémentaires existent dans le registre. |

Les premiers membres et sites peuvent être créés par un administrateur de base après la création des utilisateurs Auth. Exemple à adapter dans un projet de développement.

```sql
insert into public.tenants (name, plan) values ('Agence test', 'Premium') returning id;
insert into public.tenant_members (tenant_id, user_id, role)
values ('UUID_DU_TENANT', 'UUID_UTILISATEUR_AUTH', 'owner');
insert into public.sites (tenant_id, slug)
values ('UUID_DU_TENANT', 'agence-test');
```

### Raccordement restant pour la production

- Brancher Supabase Auth et les sessions serveur aux routeurs CRM et Admin. Définir les droits serveur détaillés des équipes support, technique, finance et analyse.
- Relier formulaires, persistance, imports et comptes Admin aux services SQL. Ajouter le traitement transactionnel des demandes publiques avec protections anti-spam et déduplication, puis le vérifier au travers des trois espaces.
- Relier le rendu à la lecture publique côté serveur, produire des métadonnées SSR, résoudre les domaines vérifiés et connecter l’hébergeur pour DNS et HTTPS. Les domaines `haven.example` et les vérifications DNS affichées restent fictifs.
- Relier les médias existants et les téléchargements au bucket privé, avec un mécanisme de lecture publique pour les seuls médias publiés. Le Studio actuel prend des URL de médias. Les annonces et leurs photos se gèrent dans le CRM.
- Les intégrations CRM historiques, les portails, la facturation, les notifications, l’envoi d’emails, l’IA et les achats de domaines relèvent de la démonstration. La migration SQL prépare le noyau métier et la gestion du site. La facturation et les connecteurs demandent leurs services et tables propres.

## Personnalisation et versions

Le Studio édite le hero, l’identité, les couleurs, la police, les textes et images éditoriaux proposés par page, le menu et ses libellés, les paramètres de formulaires et les métadonnées. Le catalogue réutilise les rendus installés et permet de placer les sections prioritaires dans l’ordre choisi. Les éléments dynamiques restent alimentés par le CRM. L’éditeur de contenu dépend du rendu de l’aperçu. Les illustrations SVG calculées et certains libellés et variantes de pages relèvent du moteur de rendu. Le navigateur limite la taille du stockage local. Les titres et descriptions SEO de la démo sont appliqués par JavaScript.

Pour ajouter un rendu codé, enregistrer son identifiant dans `src/core/catalog.ts`, ajouter ses styles et son intégration au moteur public, puis l’autoriser dans une nouvelle migration SQL. Une fois le code livré, le super administrateur peut créer une entrée ou une version associée à ce rendu. La composition et les sections prioritaires se configurent directement dans l’Admin.

- [Installation officielle Next.js](https://nextjs.org/docs/app/getting-started/installation)
- [Migrations locales Supabase](https://supabase.com/docs/guides/local-development/database-migrations)
