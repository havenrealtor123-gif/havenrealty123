# HAVEN · Prototype Next.js

Plateforme immobilière avec CRM agent, console SaaS, sites publics et Studio. Le dossier contient le projet App Router et une copie de référence du prototype HTML pour les comparaisons.

## Démarrer dans Antigravity

Ouvrir le dossier qui contient `package.json`, puis exécuter dans le terminal avec Node.js 20.9 ou supérieur.

```bash
npm ci
npm run dev
```

Utiliser le même hôte et le même port pour les trois espaces, par exemple `http://localhost:3000`.

| Espace | Adresse | Compte initial de démonstration |
|---|---|---|
| CRM Alex Morgan | `/login.html?tenant=morgan` | `alex.morgan@example.com` / `Haven2026!` |
| Admin | `/admin/index.html` | `admin@haven.example` / `AdminHaven2026!` |
| Site connecté | `/public-preview.html?tenant=morgan` | Accès public local |
| Site et annonces illustratives | `/public-preview.html?tenant=morgan&demo=1` | Accès public local |

Dans **CRM → Mon site web → Studio**, choisir un modèle, comparer les vues Bureau, Tablette et Mobile, modifier le brouillon, puis publier. Dans **Admin → Modèles de sites web**, le super administrateur gère les versions et l’offre minimale, crée des compositions à partir des moteurs installés, publie, archive et consulte l’usage par agence.

- **Standard** donne accès à Prestige, Modern et Minimal.
- **Premium** ajoute Luxury, Corporate et les domaines personnels simulés.
- **Team** inclut les droits Premium et peut accéder aux futures versions réservées à Team par l’Admin.
- L’archivage retire la version des nouvelles sélections. Une version déjà publiée reste attachée au site.

## Architecture de cette version

- `src/app` contient les routes Next.js App Router, dont les adresses historiques `.html`.
- `src/components` contient le Studio, la console du catalogue et le chargement des interfaces.
- `src/core` contient le catalogue typé, les droits du Studio, les versions et les adaptations du rendu public.
- `public/assets` et `public/admin` reprennent les écrans, styles, médias et interactions historiques. Les moteurs CRM, Admin et Website de l’archive restent en JavaScript dans cette migration progressive.
- `supabase` contient le socle PostgreSQL. `tests/reference` contient l’archive d’origine décompressée pour permettre de reproduire les comparaisons.

Une publication Studio enregistre la version du modèle et son contenu sous une clé propre au tenant. Les annonces, prospects, tâches, rendez-vous, favoris, domaines et anciennes clés de compte restent dans les espaces historiques. Le Studio hérite de la configuration du CRM pour les champs laissés en héritage. Une demande de visite crée une demande et éventuellement une tâche, conformément au prototype historique.

Le site, la console et les comptes s’exécutent en **démo locale**, avec les données fictives du navigateur. Les variables Supabase servent de point de départ au branchement. Le guide indique le périmètre à connecter et les vérifications déjà réalisées.

## Documentation

- [Guide Antigravity et Supabase](docs/guides/GUIDE-ANTIGRAVITY-SUPABASE.md)
- [Résultats et couverture des tests](RESULTATS-TESTS.md)
- [Guide Admin historique](tests/reference/GUIDE-ADMIN.md)
- [Guide Website historique](tests/reference/GUIDE-WEBSITE.md)
