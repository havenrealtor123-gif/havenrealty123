# Activer Flexmls dans HAVEN

À suivre le jour où FBS (éditeur de Flexmls et de Spark API) vous a donné vos identifiants. Aucune ligne de code à modifier.
Aucun appel réel n'a encore été fait : les étapes 5 à 10 sont aussi la première validation en conditions réelles.

## Avant de commencer

| À obtenir | Auprès de | Remarque |
|---|---|---|
| Compte développeur | https://sparkplatform.com/register/developers | FBS annonce jusqu'à 3 jours ouvrés |
| Une clé **OpenID Connect** : Client ID et secret | api-support@sparkplatform.com | Pas une clé « Access Token », limitée à un seul utilisateur |
| Le **rôle** de la clé : Private, IDX ou VOW | FBS et le MLS | Seule une clé **IDX** permet un affichage public |
| L'accord écrit du MLS | Votre MLS (ex. Columbus REALTORS) | Précise publication, recherche IDX, durée, mentions obligatoires, IA |
| Le tarif | FBS | 50 $ par mois et par MLS relevé sur sparkapi.io/pricing le 24/12/2026, à confirmer |

Une seule fois, sur le serveur :

1. Appliquer la migration `supabase/migrations/20261228000100_mls_connect.sql` (`supabase db push`), après une [sauvegarde](README.md#sauvegarde-et-retour-arrière).
2. Dans Vercel, *Settings → Environment Variables*, environnement Production :

| Variable | Valeur | Obligatoire |
|---|---|---|
| `MLS_ENCRYPTION_KEY` | 32 octets en base64 : `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` | Oui |
| `CRON_SECRET` | Autre valeur aléatoire, même commande | Oui |
| `RESEND_API_KEY`, `HAVEN_MAIL_FROM`, `HAVEN_SITE_ORIGIN` | Envoi des alertes par e-mail aux visiteurs | Non |

   Gardez une copie de `MLS_ENCRYPTION_KEY` dans un gestionnaire de mots de passe : sans elle, les secrets enregistrés deviennent illisibles. Ne la préfixez jamais par `NEXT_PUBLIC_`.
3. Redéployer, puis exécuter [schedule.sql](schedule.sql) dans l'éditeur SQL de Supabase : il lance la synchronisation toutes les 5 minutes.

## 1. Ouvrir le Dashboard Super Admin

`https://<adresse de HAVEN>/admin`, connexion avec un compte super administrateur, menu **Intégrations**, encadré **MLS Providers** en bas de page.

## 2. Renseigner les identifiants

Bouton **Ajouter un MLS**. Enregistrez une première fois avec l'environnement **Désactivé** ; le champ **Secret client** apparaît ensuite sur la fiche de la configuration. Le secret est chiffré et n'est plus jamais réaffiché.

## 3. Les champs

| Champ | Valeur |
|---|---|
| Nom | Libre, ex. « Flexmls Columbus » |
| Environnement | Désactivé pour l'instant |
| API | Spark API |
| Authentification | Compte de chaque agent (OpenID) |
| Client ID | Fourni par FBS |
| Adresse de HAVEN | `https://…`, sans barre finale, l'adresse où les agents se connectent |
| Rôle de la clé | Exactement celui accordé par FBS |
| Devise | USD. Doit être celle du profil de l'agent |
| Requêtes par 5 minutes | 1500 pour une clé IDX, 4000 pour VOW ou Broker Back Office |
| Codes PropertyType de location / de terrain | Lettres propres à votre MLS, à demander au MLS. Sans eux, une location peut être classée en vente |
| Référence et fin de l'accord | Référence du contrat. Obligatoire pour cocher un droit |
| Agents concernés | Commencez par **un seul agent** |
| Droits accordés par écrit | Rien pour l'instant (voir étape 11) |

## 4. Déclarer l'adresse de retour chez FBS

Le formulaire affiche l'adresse exacte, de la forme `https://<adresse de HAVEN>/api/mls/callback`. Transmettez-la à FBS comme *redirect URI* de votre clé. Elle doit être identique au caractère près.

## 5. Tester la connexion

Bouton **Tester la connexion**. Avec OpenID, ce premier test prouve seulement que Flexmls répond et que la configuration est complète. La clé elle-même est prouvée à la connexion du premier agent (étape 8) : **refaites alors le test**, qui doit répondre « Accès confirmé par l'API ».

## 6. Vérifier les permissions

Après ce second test, la fiche indique le nom du MLS. Contrôlez que le rôle affiché (PRIVATE, IDX ou VOW) est celui du contrat. Le message « Votre licence MLS ne permet pas cette action » signifie que FBS ou le MLS n'a pas ouvert ce droit : HAVEN ne le contourne pas.

## 7. Passer en Live

1. **Modifier** → Environnement **Production** → Enregistrer. HAVEN refuse tant qu'aucun test n'a réussi.
2. Dans **Modules**, choisissez « Agents choisis » et votre agent pilote pour : *HAVEN MLS Connect*, *Authentification Flexmls*, *Synchronisation MLS*, *MLS Explorer*.

Ne transformez pas une configuration de démonstration : créez-en une nouvelle. Changer le Client ID, le secret ou le rôle repasse la configuration à Désactivé jusqu'au prochain test.

## 8. Connecter le premier agent

L'agent ouvre **Paramètres → Intégrations → Flexmls → Connecter mon compte Flexmls**. Il saisit son mot de passe **sur le site de Flexmls**, jamais dans HAVEN, puis revient sur HAVEN avec l'état « Connecté ».

## 9. Première synchronisation

Elle démarre seule. Bouton **Synchroniser maintenant** pour la relancer, puis **Actualiser** pour suivre l'avancement.

## 10. Vérifier les propriétés importées

Dans **Propriétés**, comparez avec Flexmls pour 5 annonces au moins :

- [ ] même nombre d'annonces ;
- [ ] prix, statut, chambres, surface ;
- [ ] vente ou location, type de bien (sinon, corrigez les codes PropertyType) ;
- [ ] photos ;
- [ ] adresse absente si le vendeur l'a masquée ;
- [ ] prix modifié dans Flexmls, répercuté sous 30 minutes environ.

Les annonces MLS sont en lecture seule et **aucune n'est publiée** à ce stade.

## 11. Ouvrir l'IDX, une fois l'accord reçu

1. Configuration : rôle **IDX**, référence et fin de l'accord, puis seulement les droits accordés : « Publier les annonces de l'agent », « Rechercher dans tout le MLS ». Tester, repasser en Production.
2. Modules : *HAVEN IDX Connect*, et *HAVEN Property Search* (ce dernier fonctionne aussi sans Flexmls).
3. L'agent publie chaque annonce depuis sa fiche. La publication automatique est éteinte par défaut (**Mon site web → Recherche**).
4. L'agent choisit **Tout le MLS (IDX)** au même endroit.
5. Faites valider par le MLS, captures à l'appui, l'agence affichée, le texte légal, le logo et la date de mise à jour.

*Fonctions MLS de l'assistant IA* : n'activez ce module et la case « assistant IA » qu'avec un accord écrit qui le mentionne.

## 12. En cas d'erreur

Regardez **Journal** et le tableau **Agents** en bas de MLS Providers. Aucun secret n'y est écrit.

| Message | Cause probable | Solution |
|---|---|---|
| « La demande de connexion a expiré ou ne vient pas de cette session » | Plus de 10 minutes, lien réutilisé, autre navigateur | Recommencer |
| « refusée par Flexmls ou annulée » | Refus de l'agent, mauvais secret, adresse de retour différente | Comparer Client ID, secret et adresse de retour avec FBS |
| « n'est pas entièrement configurée » | Client ID, secret, adresse ou `MLS_ENCRYPTION_KEY` absent | Compléter |
| « À reconnecter » | Session Flexmls révoquée ou expirée (code 1020) | L'agent clique sur Reconnecter |
| « Votre licence MLS ne permet pas cette action » | Droit non accordé par FBS ou le MLS | Écrire à api-support@sparkplatform.com |
| « La limite de requêtes du MLS est atteinte » (code 1550) | Trop de requêtes | HAVEN reprend seul ; allonger les intervalles |
| Code 1021 dans le Journal | Clé de réplication utilisée sans réplication, ou l'inverse | Corriger la case Réplication |
| Rien ne se synchronise seul | Tâche planifiée absente ou `CRON_SECRET` différent | Requêtes de contrôle à la fin de [schedule.sql](schedule.sql) |

**Tout arrêter immédiatement** : bouton **Suspendre** de la configuration, ou module *HAVEN MLS Connect* sur Désactivé. Les annonces MLS quittent les sites publics à l'affichage suivant ; les biens ajoutés à la main ne bougent pas et rien n'est supprimé.
