# Matrice de compatibilité Flexmls, Spark API, RESO

Documentation officielle lue le 24 décembre 2026. **Aucun appel réel n'a été effectué**, faute d'identifiants : « Production » décrit ce que la documentation autorise, pas un résultat constaté.
Les références sont relatives à `https://sparkplatform.com/docs/`.

| Fonction HAVEN | API utilisée | Référence | Droit nécessaire | Restrictions | Démo | Production | À valider en externe |
|---|---|---|---|---|---|---|---|
| Connexion de l'agent | OpenID `sparkplatform.com/openid/authorize`, `/openid/token` | authentication/openid_connect_authentication | Clé OpenID | Jeton de 24 h, renouvelable. PKCE non documenté, donc non envoyé | Oui, simulée | Codée | Client ID, secret, adresse de retour |
| Révocation | `/openid/revoke` | idem (RFC 7009) | Clé OpenID | Copie locale effacée même en cas d'échec | Oui | Codée | Réponse réelle |
| Identité de l'agent | `GET /v1/my/account` | api_services/my_account | Jeton de l'agent | | Oui | Codée | |
| Jeton d'un seul agent | Access Token | authentication/access_token | Clé Access Token | Un seul utilisateur : dépannage, pas un SaaS | Non | Codée | |
| Nom, mentions et logo du MLS | `GET /v1/system` | api_services/system_info | Clé active | Affichage obligatoire en IDX | Oui | Codée | Validation visuelle par le MLS |
| Champs interrogeables | `GET /v1/standardfields` | api_services/standard_fields | Clé active | Un filtre non pris en charge est masqué ou signalé | Oui | Codée | Champs réels du MLS |
| Annonces de l'agent | `GET /v1/listings` avec `_filter` | api_services/listings, supporting_documentation/sparkql_grammar | Private ou IDX | 25 par page ; jour et champs masqués respectés | Oui | Codée | Codes PropertyType du MLS |
| Mise à jour incrémentale | filtre `ModificationTimestamp bt …` | supporting_documentation/replication | Idem | Cache de 10 min côté Spark : reprise avec 15 min de recouvrement | Oui | Codée | |
| Photos | `_expand=Photos` | api_services/listings/photos | Idem | Affichées depuis les adresses fournies, jamais copiées | Oui | Codée | |
| MLS Explorer | `GET /v1/listings`, SparkQL, `_page`, `_orderby` | supporting_documentation/search_and_paging_syntax | Selon le rôle | À la demande, aucun import de masse | Oui | Codée | Étendue ouverte par la clé |
| Annonces publiées sur le site | Aucune requête de plus | supporting_documentation/compliance, roles | Clé **IDX** et accord | Une clé Private n'est jamais publique | Oui | Codée, éteinte | Accord écrit |
| Recherche publique dans tout le MLS | `GET /v1/listings` | idem | Clé **IDX** et accord | Agence, mentions, date affichées | Oui | Codée, éteinte | Accord écrit |
| Copie plus de 24 h | `replication.sparkapi.com` | supporting_documentation/replication | Droit de réplication | Sans lui, données effacées après 24 h | Non | Codée | Droit de réplication |
| Accès RESO | `replication.sparkapi.com/Version/3/Reso/OData/` | reso/overview, reso/request_parameters | Clé de réplication | Équivalence `ListAgentKey` et compte Spark non confirmée | Non | Codée, **non essayée sur un serveur** | Oui |
| Assistant IA | Données déjà autorisées | terms_of_use/developer_agreement_and_terms_of_use | Accord du MLS | Aucune clause IA trouvée : traité comme interdit par défaut | Oui | Codée, éteinte | Accord écrit |
| HAVEN Property Search | Base HAVEN | | Aucun | | Oui | Prête, sans Flexmls | |
| Smart Matching | Base HAVEN, et MLS si autorisé | | Aucun pour les biens HAVEN | E-mails : compte Resend requis | Oui | Prête | |
| Recherches et contacts enregistrés chez Flexmls | `savedsearches`, `contacts` | api_services/saved_searches, contacts | Private | HAVEN garde les siens | Non | **Non codée** | |
| Écriture dans le MLS | | | | HAVEN ne modifie jamais une annonce MLS | Non | **Exclue** | |
| Matrix, Paragon | | | | Interface `MlsAdapter` prête | Non | **Non codée** | Documentation et accès |

Limites de débit documentées : 1 500 requêtes par 5 minutes (IDX), 4 000 (VOW, Broker Back Office). Codes d'erreur traités : supporting_documentation/error_codes.
Non documentés officiellement, donc non supposés : PKCE, contenu de l'`id_token`, adresse d'un bac à sable.
