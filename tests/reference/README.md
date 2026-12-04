# Haven CRM 3.0 — CRM + site immobilier + domaines

Prototype local HTML/CSS/JavaScript Vanilla, sans dépendance externe. Le projet reprend les 12 pages de Haven CRM 1.0, les styles et le Dashboard d'origine. Les nouvelles fonctionnalités se greffent sur les fichiers existants.

## Démarrage recommandé

1. Décompresser le ZIP dans un dossier.
2. Ouvrir un terminal dans ce dossier, puis lancer `python -m http.server 8080` (ou `python3 -m http.server 8080` selon l'installation). On peut aussi utiliser Live Server dans VS Code.
3. Ouvrir `http://localhost:8080/login.html` dans Chrome, Edge ou Firefox récent.
4. Compte initial : `alex.morgan@example.com` / `Haven2026!`.

Lancer toutes les pages depuis la même adresse et le même port. Ne pas ouvrir les fichiers HTML séparément avec `file://` : le partage du localStorage n'est pas garanti. La page `index.html` redirige vers la connexion si aucune session locale valide n'existe. Le mot de passe et l'email peuvent être modifiés dans Paramètres ; utiliser ensuite les nouveaux identifiants. Le bouton Remplir est disponible lors de la première connexion.

## Parcours de démonstration

- Dans Propriétés, ouvrir un bien Actif (par exemple 1248 Oakwood Drive), cliquer Publier. Les biens existants sont initialement non publiés : aucune publication implicite n'est effectuée lors de la migration.
- Ouvrir Mon site web > Ouvrir mon site. Le catalogue n'affiche que les biens publiés si l'aperçu est activé. Vente et Location sont distinguées, avec loyer mensuel.
- Ouvrir la fiche publique du bien > Demander une visite. Renseigner un nom et un email fictifs, un message et la confirmation de démonstration. La demande apparaît dans Leads et Mon site web, avec un lien au bien. Le prospect est créé s'il n'existe pas ; sinon l'email (insensible à la casse) identifie le prospect existant et la nouvelle demande lui est associée. Une tâche est créée si l'option est activée. La demande de visite n'est pas un rendez-vous confirmé.
- Dans Mon site web, modifier le nom, l'accroche, la présentation, la couleur, les formulaires, la visibilité des coordonnées et les métadonnées SEO. Photo et logo viennent des Paramètres du CRM.
- Dans Paramètres > Sécurité du compte, changer le mot de passe, se déconnecter, puis se reconnecter avec le nouveau.
- Dépublier un bien ; le catalogue et sa fiche publique ne le proposent plus. Passer un bien à Vendu, Loué ou Brouillon le dépublie également.

## Fichiers supplémentaires

- `login.html` : connexion simulée.
- `website.html` : gestion de l'aperçu public depuis le CRM.
- `public-preview.html` : passerelle locale de test, pas le design définitif du site public.
- `assets/js/app.js` et `assets/css/style.css` : extensions du code v1.

## Données et limites

- La clé `haven-crm-v1` est conservée afin de reprendre les données existantes à la même origine (protocole, hôte, port et profil de navigateur). Une ouverture sur un autre port ou un autre navigateur crée un espace de démonstration distinct. Faire un export JSON depuis les Paramètres avant toute migration.
- Identifiants de démonstration uniquement : la connexion locale vérifie une empreinte PBKDF2 via Web Crypto et simule une session. Elle ne constitue pas un contrôle d'accès serveur. Les données restent inspectables via les outils du navigateur, y compris depuis l'aperçu public. Ne jamais utiliser de vrai mot de passe, ni de vraies données clients. Réinitialiser les données CRM depuis Paramètres ne réinitialise pas le mot de passe local. Pour repartir complètement à zéro, effacer les données du site dans le navigateur (cela efface également les prospects et propriétés locales).
- Les échanges entre onglets se font via localStorage. En cas d'édition simultanée, recharger avant de réessayer si un avertissement signale une modification dans un autre onglet. Ce n'est pas une synchronisation distribuée.
- Pas de vrai déploiement web, envoi d'email, DNS, synchronisation entre appareils, API externes, authentification serveur, facturation ou IA réelle. La gestion des domaines est entièrement simulée (voir ci-dessous). Les intégrations portails et import CSV/Excel sont reportés à une étape ultérieure.
- Pour la production : Next.js + Supabase Auth, Database, Storage, RLS et endpoints publics contrôlés (validation, limitation de débit et protection anti-spam).

## Vérifications réalisées en version 2 (historique)

12 fichiers HTML initiaux identiques, CSS v1 conservé en préfixe, fonction Dashboard identique. Syntaxe JS validée. Rendu des 13 pages CRM et de la connexion dans Chromium isolé ; parcours publication, location, demande, déduplication, tâche, retrait, configuration de site et menu mobile testés avec stockage injecté. Mécanisme de hash et de session vérifié séparément sous Node Web Crypto. Le navigateur de test interdit la navigation HTTP locale : le parcours réel multipage avec Web Crypto et localStorage natifs reste à vérifier sur l'ordinateur de l'utilisateur.


## Nouveauté v3 : Mon site web > Domaines

Ouvrir l’onglet **Domaines** depuis Mon site web. La vue d’ensemble et les formulaires de publication restent disponibles. Les adresses sont désormais éditées dans cet onglet (les anciens champs sont remplacés par un raccourci).

- Sous-domaine : changer l’identifiant, vérifier la syntaxe et la disponibilité fictive, enregistrer. `admin`, `www`, `api` sont réservés ; `sarahwilson` et `davidmiller` sont des exemples déjà pris. `haven.example` est un domaine réservé aux exemples et ne sera jamais déployé.
- Domaine personnalisé : ajouter une adresse telle que `alexmorgan.com` ; cocher les deux cases de simulation dans la modale DNS ; simuler la vérification. La configuration DNS (A/CNAME, TXT) est illustrative, ne pas l’appliquer chez un registrar. Aucun contrôle de propriété, certificat TLS, achat, redirection ou trafic réel.
- Définir un domaine vérifié comme principal, copier l’adresse, déconnecter, reconnecter ou retirer la configuration locale. Le sous-domaine devient principal lorsque le domaine principal est déconnecté, retiré ou suspendu. L’aperçu reste accessible via `public-preview.html` indépendamment des adresses fictives.
- Standard : sous-domaine inclus ; Premium : domaines personnels. L’ancien plan Starter correspond à Standard (29 $/mois fictifs) ; Professional à Premium (59 $/mois fictifs) ; Team reste disponible avec les droits Premium (99 $/mois fictifs). Passer en Standard suspend les domaines personnalisés sans les effacer ; revenir en Premium restaure leurs états de connexion simulés, sans changer automatiquement le domaine principal. Marque blanche et personnalisation avancée : propositions commerciales pour la version serveur, pas de restriction supplémentaire sur les écrans existants. Pas de paiement réel.
- Les champs `website.slug` et `website.domain` de v2 sont conservés ; l’ancien domaine est migré vers la liste des domaines en attente. Toutes les clés de stockage et de session sont inchangées. Garder la même origine et faire un export JSON avant remplacement des fichiers.
- Pour la production : registre des domaines unique en base, authentification et autorisations serveur, contrôle de propriété via API Vercel, DNS réels, HTTPS, suivi des états, routage multi-tenant et redirections canoniques. Ne jamais exposer de clé Vercel dans le JavaScript public.


## Vérifications v3

- Comparaison binaire : les 15 fichiers HTML sont identiques à v2 ; le CSS v2 est conservé intégralement, avec ajout de styles v3 ciblés. La fonction Dashboard et son contenu HTML rendu sont identiques.
- Rendu des 15 écrans HTML en Chromium isolé ; onglet Domaines testé en clair, sombre et mobile (390 px, sans débordement horizontal).
- Tests interactifs : syntaxe et identifiants réservés/occupés, persistance du sous-domaine, validation du domaine, doublon, simulation DNS, domaine principal, changement d’offre, déconnexion, reconnexion, suppression et migration du champ domaine v2. Enregistrement de la vue d’ensemble préservant les domaines. Publication d’un bien, demande publique, création de prospect et de tâche toujours fonctionnelles en test.
- Syntaxe JavaScript vérifiée avec Node. Le navigateur de test interdit les navigations HTTP locales : tests réalisés avec DOM isolé et stockage local simulé, sans nouvelle validation de bout en bout de la connexion native, des liens multipages ou du DNS. Les mécanismes de connexion et de mot de passe de v2 sont conservés sans modification. Ne pas considérer cette démonstration comme prête pour des données réelles.

## Extension Administration SaaS

Voir [GUIDE-ADMIN.md](GUIDE-ADMIN.md) pour l’accès administrateur, les comptes et les échanges entre CRM. Lancez le projet sur localhost ; ouverture recommandée : `admin/index.html`.
