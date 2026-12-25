// Languages of the public sites (website models and micropages). French is the
// source text: `tr('Me contacter')` looks its English up here and falls back to
// the text itself, which also leaves what the agent wrote untouched.
// tests/languages.cjs checks that every text passed to `tr` has a translation.

export type Lang = 'fr' | 'en';

/** The visitor's language from Accept-Language: French or English, English for
 * any other language. Without the header (search engines) the site stays French. */
export function pickLang(header: string | null | undefined): Lang {
  const wanted = (header ?? '').split(',').map((item, index) => {
    const [tag, ...params] = item.trim().toLowerCase().split(';');
    const q = Number(params.map((p) => p.trim()).find((p) => p.startsWith('q='))?.slice(2) ?? 1);
    return { lang: tag.split('-')[0], q: Number.isFinite(q) ? q : 0, index };
  }).filter((item) => item.lang && item.lang !== '*' && item.q > 0).sort((a, b) => b.q - a.q || a.index - b.index);
  if (!wanted.length) return 'fr';
  return wanted.find((item) => item.lang === 'fr' || item.lang === 'en')?.lang as Lang ?? 'en';
}

export const EN: Record<string, string> = {
  // --- Listings, both site types
  'À vendre': 'For sale', 'À louer': 'For rent', 'À VENDRE': 'FOR SALE', 'À LOUER': 'FOR RENT',
  Maison: 'House', Condo: 'Condo', Townhouse: 'Townhouse', Appartement: 'Apartment', Villa: 'Villa', Terrain: 'Land',
  Type: 'Type', Surface: 'Area', Pièces: 'Rooms', Chambres: 'Bedrooms', 'Salles de bain': 'Bathrooms',
  ' / mois': ' / month', Localisation: 'Location', Description: 'Description',

  // --- HAVEN Property Search and MLS notices
  'DÉMONSTRATION, annonce fictive': 'DEMO, fictitious listing', 'Proposé par {office}': 'Listed by {office}', 'agence non communiquée': 'undisclosed office',
  'Mis à jour le {date}': 'Updated {date}', 'Mentions du MLS': 'MLS notices', 'Données mises à jour le {date}.': 'Data last updated {date}.',
  'Annonces fournies par {mls}. Informations réputées fiables, non garanties.': 'Listings provided by {mls}. Information deemed reliable but not guaranteed.',
  'Le MLS ne connaît pas l’un de ces critères : seuls les biens de votre agent sont affichés.': 'The MLS does not support one of these criteria: only your agent’s listings are shown.',
  'La recherche étendue est momentanément indisponible : seuls les biens de votre agent sont affichés.': 'The extended search is temporarily unavailable: only your agent’s listings are shown.',
  'La carte n’a pas pu se charger.': 'The map could not be loaded.',
  'Les biens de votre agent ({n})': 'Your agent’s listings ({n})', 'Autres biens du MLS ({n})': 'Other MLS listings ({n})',
  'Pages de résultats': 'Result pages', sdb: 'ba', 'Adresse non communiquée': 'Undisclosed address', 'Construit en {year}': 'Built in {year}',
  'Je souhaite visiter ce bien.': 'I would like to visit this property.', 
  'J’accepte que mes coordonnées servent à traiter ma demande.': 'I agree that my contact details may be used to handle my request.',
  'Adresse e-mail': 'Email address', Prénom: 'First name', 
  'Me prévenir des nouveaux biens': 'Tell me about new listings', 'Votre agent sera prévenu dès qu’un nouveau bien correspondra à la recherche ci-dessus.': 'Your agent will be notified as soon as a new listing matches the search above.',
  'J’accepte que mes coordonnées et ma recherche soient conservées pour recevoir ces alertes. Je peux les arrêter à tout moment auprès de mon agent.': 'I agree that my contact details and search are kept for these alerts. I can stop them at any time through my agent.',
  'Créer mon alerte': 'Create my alert', 'Votre alerte est enregistrée.': 'Your alert has been saved.', 'Cette alerte existe déjà.': 'This alert already exists.', 'Vérifiez vos coordonnées et votre accord.': 'Check your contact details and your consent.',
  'Alertes immobilières': 'Property alerts', 'Cette alerte n’existe plus.': 'This alert no longer exists.', 'Vous ne recevrez plus de message pour cette recherche.': 'You will no longer receive messages for this search.', 'Arrêter cette alerte': 'Stop this alert', 'Cette alerte est arrêtée.': 'This alert is stopped.',

  // --- Micropages
  // Property search
  'Trouvez votre bien': 'Find your property', 'Critères de recherche': 'Search criteria', Projet: 'Project',
  Lieu: 'Location', 'Ville, code postal, quartier ou adresse': 'City, ZIP code, neighborhood or address',
  'Le MLS ne connaît pas l’un de ces critères. Retirez-le pour voir des biens.': 'The MLS does not support one of these criteria. Remove it to see homes.',
  'La recherche est momentanément indisponible. Réessayez dans quelques minutes.': 'The search is temporarily unavailable. Please try again in a few minutes.',
  'Vous avez fait beaucoup de recherches : seuls les biens de votre agent sont affichés pour quelques minutes.': 'You have made many searches: only your agent’s homes are shown for a few minutes.',
  'Vous avez fait beaucoup de recherches. Réessayez dans quelques minutes.': 'You have made many searches. Please try again in a few minutes.',
  'Type de bien': 'Property type', 'Tous les types': 'All types', 'Prix min. ({currency})': 'Min. price ({currency})', 'Prix max. ({currency})': 'Max. price ({currency})',
  Indifférent: 'Any', 'Filtres avancés': 'Advanced filters', 'Surface minimum ({unit})': 'Minimum living area ({unit})', Caractéristiques: 'Property features',
  Piscine: 'Swimming pool', Garage: 'Garage', Jardin: 'Garden', 'Bord de l’eau': 'Waterfront', 'Construction neuve': 'New construction', Cheminée: 'Fireplace', 'Visite libre': 'Open house', 'Plain-pied': 'Single story',
  'Rechercher les biens': 'Search properties', 'Le prix minimum dépasse le prix maximum.': 'The minimum price is higher than the maximum price.',
  'Trier par': 'Sort by', 'Plus grande surface': 'Largest area',
  '{n} bien trouvé': '{n} property found', '{n} biens trouvés': '{n} properties found', 'Effacer les filtres': 'Clear filters', Filtres: 'Filters', 'Filtres ({n})': 'Filters ({n})',
  'Aucun bien ne correspond à votre recherche': 'No property matches your search', 'Modifiez ou effacez les filtres, ou contactez votre agent.': 'Change or clear the filters, or contact your agent.',
  'Afficher la carte': 'Show the map', 'Afficher la liste': 'Show the list', 'Carte des biens': 'Map of the properties', 'Carte indisponible pour le moment.': 'The map is unavailable at the moment.',
  'Aller à l’accueil': 'Go to home page', 'Avis clients': 'Client reviews', 'Avis {i} sur {n}': 'Review {i} of {n}', 'Avis précédent': 'Previous review', 'Avis suivant': 'Next review', 'Afficher l’avis {i}': 'Show review {i}', 'Arrêter le défilement': 'Stop the slideshow', 'Reprendre le défilement': 'Resume the slideshow',
  'Nos remises de clés': 'Key handovers', 'Albums précédents': 'Previous albums', 'Albums suivants': 'Next albums', photos: 'photos',
  'Dessiner une zone': 'Draw an area', Redessiner: 'Redraw', 'Effacer la zone': 'Clear area', Annuler: 'Cancel', 'Entourez la zone voulue d’un seul trait.': 'Circle the area you want in a single stroke.', 'Zone trop petite, recommencez.': 'Area too small, please try again.',
  '{n} bien dans cette zone': '{n} property in this area', '{n} biens dans cette zone': '{n} properties in this area', 'Aucun bien dans cette zone': 'No property in this area', 'Dessinez une zone plus grande, effacez-la, ou changez les filtres.': 'Draw a larger area, clear it, or change the filters.',
  'Secteur approximatif': 'Approximate area', 'Zoom avant': 'Zoom in', 'Zoom arrière': 'Zoom out', 'Résultats de recherche': 'Search results',
  '{n} bien sans position précisée ne figure que dans la liste.': '{n} property without a set position appears in the list only.', '{n} biens sans position précisée ne figurent que dans la liste.': '{n} properties without a set position appear in the list only.',
  Pages: 'Pages', Précédent: 'Previous', Suivant: 'Next', 'Page {n} sur {total}': 'Page {n} of {total}',
  'Votre agent immobilier': 'Your real estate agent',
  'Programmer une visite': 'Schedule a visit', 'Me contacter': 'Contact me', Appeler: 'Call', WhatsApp: 'WhatsApp', Visite: 'Visit',
  'Enregistrer mon contact': 'Save my contact', Téléphone: 'Phone', 'Me joindre': 'Reach me',
  'Voir tous les biens disponibles': 'View all available properties', 'Biens à la une': 'Featured properties',
  'Explorez les secteurs couverts par votre agent immobilier': 'Explore the areas covered by your real estate agent',
  '{n} bien': '{n} property', '{n} biens': '{n} properties', '{n} sur 5': '{n} out of 5',
  'Créé avec Haven': 'Made with Haven', Accueil: 'Home', Navigation: 'Navigation', 'Tous les biens': 'All properties',
  'Biens à {name}': 'Properties in {name}', 'ce secteur': 'this area', 'Tous les biens disponibles': 'All available properties',
  Secteurs: 'Areas', 'Tous ({n})': 'All ({n})', 'Actions rapides': 'Quick actions',
  'Aucun bien disponible pour le moment': 'No property available at the moment',
  'Contactez votre agent : de nouveaux biens arrivent régulièrement.': 'Contact your agent: new properties are added regularly.',
  'La carte montre les biens de votre agent et ceux du MLS affichés sur cette page.': 'The map shows your agent’s listings and the MLS listings on this page.',
  'Ceci est un aperçu : l’alerte se crée sur le site en ligne.': 'This is a preview: alerts are created on the live site.',
  'Ce bien n’est plus disponible': 'This property is no longer available',
  'Il est peut-être vendu, loué ou retiré de la vente.': 'It may have been sold, rented or withdrawn.',
  '{title}, photo {i} sur {n}': '{title}, photo {i} of {n}', 'Afficher la photo {i}': 'Show photo {i}', 'Agrandir la photo': 'Enlarge the photo', Zoomer: 'Zoom in', 'Dézoomer': 'Zoom out', 'Carte : {name}': 'Map: {name}',
  'Ceci est un aperçu : aucune demande n’a été envoyée.': 'This is a preview: no request was sent.',
  'Envoi impossible. Vérifiez votre connexion et réessayez.': 'Could not send. Check your connection and try again.',
  'Merci !': 'Thank you!', Fermer: 'Close', 'Site web': 'Website', 'Bien concerné': 'Property', 'Choisissez un bien': 'Choose a property',
  'Aucun bien publié': 'No published property', 'Date souhaitée': 'Preferred date', 'Heure souhaitée': 'Preferred time',
  'Votre projet': 'Your project', 'Choisissez un motif': 'Choose a reason',
  Acheter: 'Buy', Louer: 'Rent', Vendre: 'Sell', Estimation: 'Valuation', Autre: 'Other',
  Nom: 'Name', 'E-mail': 'Email', Message: 'Message',
  'J’accepte que mes coordonnées soient utilisées par l’agent pour traiter ma demande.': 'I agree that the agent may use my contact details to handle my request.',
  'Envoi…': 'Sending…', 'Envoyer ma demande': 'Send my request',
  'Votre demande a bien été envoyée. Votre agent vous répondra rapidement.': 'Your request has been sent. Your agent will reply shortly.',
  'Envoi impossible. Rechargez la page.': 'Could not send. Reload the page.',
  'Renseignez votre nom et votre message.': 'Enter your name and your message.',
  'Vérifiez votre adresse e-mail.': 'Check your email address.', 'Vérifiez votre numéro de téléphone.': 'Check your phone number.',
  'Votre accord est nécessaire pour traiter la demande.': 'Your consent is needed to handle the request.',
  'Choisissez une date à venir.': 'Choose a future date.', 'Choisissez une heure valide.': 'Choose a valid time.', 'Choisissez un motif.': 'Choose a reason.',
  'Les demandes de visite sont désactivées.': 'Visit requests are turned off.',
  'Envoi impossible pour le moment. Réessayez ou appelez directement votre agent.': 'Could not send right now. Try again or call your agent directly.',
  'Vous avez déjà envoyé plusieurs demandes. Réessayez dans une heure.': 'You have already sent several requests. Try again in an hour.',
  'Contact indisponible.': 'Contact unavailable.', 'Agent immobilier': 'Real estate agent',

  // --- Website models: header, footer, status
  'Site temporairement indisponible — Haven': 'Site temporarily unavailable — Haven', 'Nos biens — Haven': 'Our properties — Haven', ' — Nos biens': ' — Our properties',
  'Site temporairement indisponible': 'Site temporarily unavailable', 'Merci de revenir ultérieurement.': 'Please come back later.',
  'Ce site est actuellement désactivé. Revenez bientôt.': 'This site is currently turned off. Please come back soon.',
  'Navigation principale': 'Main navigation', 'Ouvrir le menu': 'Open the menu', Propriétés: 'Properties', 'Toutes les propriétés': 'All properties',
  'Vue liste': 'List view', 'Biens en vedette': 'Featured properties', Services: 'Services', 'À propos': 'About', Découvrir: 'Discover',
  Quartiers: 'Neighborhoods', Témoignages: 'Testimonials', Blog: 'Blog', FAQ: 'FAQ', Contact: 'Contact', 'Rendez-vous': 'Appointment', Hypothèque: 'Mortgage',
  'Mes favoris': 'My favorites', 'FAISONS CONNAISSANCE': 'LET’S MEET', 'Et si votre prochaine adresse': 'What if your next address', 'commençait ici ?': 'started here?',
  'Contactez-moi': 'Contact me', 'Découvrir les biens': 'Browse properties', 'Un accompagnement immobilier à votre mesure.': 'Real estate support tailored to you.',
  Explorer: 'Explore', 'Les propriétés': 'Properties', 'Nos services': 'Our services', 'Votre agent': 'Your agent', Informations: 'Information',
  'Questions fréquentes': 'Frequently asked questions', 'Restons en contact': 'Keep in touch', 'Propulsé par Haven': 'Powered by Haven',

  // --- Website models: hero and services
  'L’immobilier à la hauteur de vos aspirations.': 'Real estate that lives up to your aspirations.',
  'Un nouveau chapitre commence avec le bon partenaire.': 'A new chapter begins with the right partner.',
  'Votre projet immobilier commence ici.': 'Your real estate project starts here.',
  'Votre prochain chapitre commence chez vous.': 'Your next chapter begins at home.',
  'L’art de vivre autrement.': 'A different art of living.', 'Découvrez une sélection de propriétés de caractère.': 'Discover a selection of properties with character.',
  'Trouvez votre futur chez-vous.': 'Find your future home.', 'Acheter, louer ou investir.': 'Buy, rent or invest.',
  'Un lieu, une histoire.': 'A place, a story.', 'Des biens choisis avec soin.': 'Carefully chosen properties.',
  'L’expertise au service de vos projets.': 'Expertise at the service of your projects.', 'Vente, location et estimation.': 'Sales, rentals and valuations.',
  'Vendre un bien': 'Sell a property', 'Une stratégie de mise en marché adaptée à votre propriété.': 'A marketing strategy suited to your property.',
  'Acheter un bien': 'Buy a property', 'Trouvez un lieu qui correspond à votre vie et à vos ambitions.': 'Find a place that matches your life and your ambitions.',
  'Louer un bien': 'Rent a property', 'Découvrez des logements disponibles adaptés à votre quotidien.': 'Discover available homes suited to your everyday life.',
  'Financer votre projet': 'Finance your project', 'Préparez vos démarches et échangez sur votre budget.': 'Prepare the steps and talk through your budget.',
  'Voir les propriétés': 'View properties', 'Ville, adresse ou mot-clé': 'City, address or keyword', Rechercher: 'Search',

  // --- Website models: home sections
  'VOTRE PARTENAIRE IMMOBILIER': 'YOUR REAL ESTATE PARTNER', 'Un accompagnement à la hauteur de votre projet.': 'Support that measures up to your project.',
  'Je vous accompagne à chaque étape de votre projet immobilier, avec attention et transparence.': 'I support you at every step of your real estate project, with care and transparency.',
  'Voir les biens': 'View properties', 'Photo de l’agent non fournie': 'Agent photo not provided', 'Photo de l’agent à personnaliser': 'Agent photo to be added',
  'Biens disponibles': 'Available properties', 'Secteurs couverts': 'Areas covered', 'Accompagnement personnalisé': 'Personalized support', 'Interlocuteur dédié': 'Dedicated contact',
  'SÉLECTION IMMOBILIÈRE': 'SELECTED PROPERTIES', 'Propriétés en vedette': 'Featured properties',
  'Découvrez les biens sélectionnés et publiés par votre agent.': 'Discover the properties selected and published by your agent.',
  'Aucune annonce disponible pour le moment.': 'No listing available at the moment.',
  'Les annonces apparaissent ici dès que l’agent les publie dans Haven CRM.': 'Listings appear here as soon as the agent publishes them in Haven CRM.',
  'TROUVEZ VOTRE QUARTIER': 'FIND YOUR NEIGHBORHOOD', 'Des lieux où il fait bon vivre': 'Great places to live',
  'Explorez les secteurs couverts par votre agent immobilier.': 'Explore the areas covered by your real estate agent.',
  ' biens · Explorer ↗': ' properties · Explore ↗',
  'UN PARCOURS SIMPLE': 'A SIMPLE PROCESS', 'Comment ça marche ?': 'How does it work?',
  'Un premier échange, des solutions concrètes et un accompagnement jusqu’à la signature.': 'A first conversation, practical solutions and support all the way to signing.',
  'Premier rendez-vous': 'First meeting', 'Trouver le bon bien': 'Find the right property', 'Concrétiser votre projet': 'Make your project happen',
  'NOS ENGAGEMENTS': 'OUR COMMITMENTS', 'Une relation qui fait la différence': 'A relationship that makes the difference', 'Engagement de service': 'Service commitment',
  'Un accompagnement clair': 'Clear guidance', 'Chaque étape est expliquée, du premier rendez-vous à la signature.': 'Every step is explained, from the first meeting to signing.',
  'Une approche personnalisée': 'A personal approach', 'Un projet immobilier mérite du temps et une attention particulière.': 'A real estate project deserves time and special attention.',
  'Une relation de confiance': 'A relationship of trust', 'La transparence et la disponibilité sont au cœur de notre démarche.': 'Transparency and availability are at the heart of our approach.',

  // --- Website models: journal
  'CONSEILS IMMOBILIERS': 'REAL ESTATE ADVICE', 'Le journal immobilier': 'The real estate journal', 'Lire l’article': 'Read the article',
  ACHAT: 'BUYING', VENTE: 'SELLING', LIFESTYLE: 'LIFESTYLE',
  'Les étapes essentielles avant d’acheter': 'Essential steps before you buy',
  'Définissez votre budget et vos critères prioritaires avant de commencer les visites.': 'Set your budget and your top criteria before you start visiting.',
  'Comparez les biens disponibles et notez les éléments importants : état général, emplacement et coûts futurs.': 'Compare available properties and note what matters: general condition, location and future costs.',
  'Votre agent peut vous accompagner dans les échanges et la préparation de votre dossier.': 'Your agent can support you with discussions and with preparing your file.',
  'Bien préparer la vente de votre maison': 'Prepare the sale of your home',
  'Rassemblez les informations relatives au bien et préparez les documents utiles.': 'Gather the information about the property and prepare the useful documents.',
  'Travaillez la présentation des pièces, les photos et la stratégie de diffusion.': 'Work on how the rooms are presented, the photos and the marketing strategy.',
  'Demandez une estimation et construisez avec votre agent un calendrier de commercialisation.': 'Ask for a valuation and build a sales schedule with your agent.',
  'Trouver le quartier qui vous correspond': 'Find the neighborhood that suits you',
  'Identifiez les services, les transports et les lieux qui comptent au quotidien.': 'Identify the services, transport and places that matter day to day.',
  'Visitez les alentours à différents moments et comparez les distances.': 'Visit the surroundings at different times and compare distances.',
  'Échangez avec votre agent sur les secteurs qui répondent à vos besoins.': 'Talk with your agent about the areas that meet your needs.',
  BLOG: 'BLOG', 'Conseils et idées pour votre projet.': 'Advice and ideas for your project.', 'Préparer votre projet': 'Prepare your project', 'Comparer vos options': 'Compare your options',
  'Passer à l’action': 'Take action', 'En pratique': 'In practice', 'Retour au journal': 'Back to the journal', 'Article introuvable': 'Article not found', 'Parler à un agent': 'Talk to an agent',

  // --- Website models: contact
  'UN PREMIER ÉCHANGE': 'A FIRST CONVERSATION', 'Comment puis-je vous aider ?': 'How can I help you?',
  'Votre agent est à votre écoute pour votre projet immobilier.': 'Your agent is here to help with your real estate project.',
  'Envoyer une demande': 'Send a request', 'Merci, votre message a bien été envoyé. L’agence vous recontactera rapidement.': 'Thank you, your message has been sent. The agency will get back to you shortly.',
  'Merci d’indiquer votre nom, un email valide et un message.': 'Please enter your name, a valid email and a message.', 'Une erreur est survenue. Réessayez.': 'Something went wrong. Please try again.',
  'Votre nom': 'Your name', 'Votre email': 'Your email', 'Votre téléphone (facultatif)': 'Your phone (optional)', 'Votre message': 'Your message',
  'Vente / estimation': 'Selling / valuation', 'Demande générale (aucun bien précis)': 'General request (no specific property)',
  CONTACT: 'CONTACT', 'Parlons de votre projet': 'Let’s talk about your project', 'Votre agent est à votre écoute.': 'Your agent is here to help.',
  'Les formulaires de contact sont actuellement désactivés par l’agent.': 'Contact forms are currently turned off by the agent.',
  'Téléphone (facultatif)': 'Phone (optional)', Motif: 'Reason', 'Je souhaite en savoir plus sur ce bien.': 'I would like to know more about this property.',

  // --- Website models: listings
  'Voir {name}': 'View {name}', Détails: 'Details', 'ch.': 'bd', chambres: 'bedrooms', chambre: 'bedroom',
  ANNONCE: 'LISTING', 'Ce bien n’est pas disponible': 'This property is not available', 'Il est peut-être vendu ou n’est plus publié.': 'It may have been sold or is no longer published.',
  'Retour aux propriétés': 'Back to properties', 'DÉTAIL DE LA PROPRIÉTÉ': 'PROPERTY DETAILS', 'À PROPOS DE CE BIEN': 'ABOUT THIS PROPERTY', 'Découvrez la propriété': 'Discover the property',
  'Description détaillée disponible sur demande auprès de votre agent.': 'Detailed description available on request from your agent.',
  'Demander une visite': 'Request a visit', 'Contacter mon agent': 'Contact my agent', 'VOTRE AGENT': 'YOUR AGENT',
  'NOTRE CATALOGUE': 'OUR CATALOG', 'Trouvez votre prochain bien': 'Find your next property', 'Des propriétés sélectionnées pour vous.': 'Properties selected for you.',
  'Ville ou adresse': 'City or address', 'Ville, adresse…': 'City, address…', Transaction: 'Transaction', Toutes: 'All', Tous: 'All', Vente: 'For sale', Location: 'For rent',
  'Prix max ({currency})': 'Max price ({currency})', 'Sans limite': 'No limit', Trier: 'Sort', 'Plus récents': 'Most recent', 'Prix croissant': 'Price: low to high', 'Prix décroissant': 'Price: high to low',
  ' bien(s) trouvé(s)': ' properties found', Grille: 'Grid', Liste: 'List', 'Aucun bien correspondant.': 'No matching property.',
  'Modifiez les filtres ou découvrez toutes les propriétés.': 'Change the filters or browse all properties.', 'Afficher davantage': 'Show more',
  'VOTRE SÉLECTION': 'YOUR SELECTION', 'Les biens que vous avez enregistrés sur ce navigateur.': 'The properties you saved in this browser.',
  'Aucun favori pour le moment': 'No favorites yet', 'Cliquez sur le cœur d’une annonce pour la retrouver ici, sur ce navigateur.': 'Click the heart on a listing to find it here, in this browser.',
  'Ajouter aux favoris': 'Add to favorites', 'Retirer des favoris': 'Remove from favorites', 'Image précédente': 'Previous image', 'Image suivante': 'Next image',

  // --- Website models: other pages
  SERVICES: 'SERVICES', 'Un accompagnement à chaque étape': 'Support at every step', 'Acheter, vendre, louer ou préparer votre financement.': 'Buy, sell, rent or prepare your financing.',
  'Parlons-en': 'Let’s talk', 'Voir les annonces': 'View listings', 'À PROPOS': 'ABOUT', 'Rencontrez votre agent': 'Meet your agent',
  'Un partenaire de confiance pour votre projet immobilier.': 'A trusted partner for your real estate project.', QUARTIERS: 'NEIGHBORHOODS', 'Explorez nos secteurs': 'Explore our areas',
  TÉMOIGNAGES: 'TESTIMONIALS', 'La confiance au cœur de nos échanges': 'Trust at the heart of our work', PROJETS: 'PROJECTS', 'Des projets de vie': 'Life projects',
  'Découvrez les biens en cours de commercialisation.': 'Discover the properties currently on the market.', CONFIDENTIALITÉ: 'PRIVACY', 'Vos données': 'Your data',
  'Les informations transmises via ce site servent uniquement à traiter votre demande.': 'Information sent through this site is only used to handle your request.',
  'Vos coordonnées sont utilisées par l’agent pour répondre à votre demande immobilière. Elles ne sont pas publiées sur le site. Pour toute question relative à vos données, utilisez le formulaire de contact.': 'The agent uses your contact details to reply to your real estate request. They are not published on the site. For any question about your data, use the contact form.',
  'Nous contacter': 'Contact us', 'QUESTIONS FRÉQUENTES': 'FREQUENTLY ASKED QUESTIONS', 'Toutes vos questions': 'All your questions', 'Les réponses aux questions les plus courantes.': 'Answers to the most common questions.',
  'Comment prendre rendez-vous pour une visite ?': 'How do I book a visit?', 'Ouvrez une annonce disponible et choisissez « Demander une visite ». Votre demande est transmise à l’agent.': 'Open an available listing and choose “Request a visit”. Your request is sent to the agent.',
  'Comment publier mon bien à vendre ?': 'How do I list my property for sale?', 'Contactez votre agent via le formulaire Vente / estimation pour présenter votre projet.': 'Contact your agent with the Selling / valuation form to present your project.',
  'Comment sauvegarder une propriété ?': 'How do I save a property?', 'Cliquez sur le cœur d’une annonce pour la retrouver dans « Mes favoris » sur ce navigateur.': 'Click the heart on a listing to find it in “My favorites” in this browser.',
  'Pourquoi une annonce a-t-elle disparu ?': 'Why has a listing disappeared?', 'L’agent peut retirer une annonce ou modifier sa disponibilité depuis son CRM.': 'The agent can remove a listing or change its availability from their CRM.',
};

export function translate(lang: Lang, text: string, values?: Record<string, string | number>): string {
  const found = lang === 'en' && Object.hasOwn(EN, text) ? EN[text] : text;
  return values ? found.replace(/\{(\w+)\}/g, (all, key) => (key in values ? String(values[key]) : all)) : found;
}
export type Translate = (text: string, values?: Record<string, string | number>) => string;
export const translator = (lang: Lang): Translate => (text, values) => translate(lang, text, values);

const SOURCES = new Map<string, string[]>();
for (const [fr, en] of Object.entries(EN)) SOURCES.set(en.trim(), [...(SOURCES.get(en.trim()) ?? []), fr.trim()]);
/** The French texts an English one may come from (Studio edits are keyed by, or compared to, the French). */
export const sourcesOf = (text: string): string[] => SOURCES.get(text) ?? [];

const SQ_FT = 10.7639;
/** Surface in the visitor's unit: square metres in French, SQ FT in English.
 * `unit` is the one the agent enters surfaces in. */
export const shownSurface = (value: number, unit: 'm²' | 'ft²', lang: Lang): number =>
  lang === 'en' ? Math.round(unit === 'ft²' ? value : value * SQ_FT) : unit === 'ft²' ? Math.round(value / SQ_FT) : value;
export function formatSurface(value: number, unit: 'm²' | 'ft²', lang: Lang): string {
  const shown = shownSurface(value, unit, lang);
  return lang === 'en' ? `${new Intl.NumberFormat('en-US').format(shown)} SQ FT` : `${shown} m²`;
}

/** Price in the agent's currency, written the visitor's way. Amounts are never converted. */
export function formatPrice(value: number, currency: string, lang: Lang): string {
  const locale = lang === 'en' ? 'en-US' : 'fr-FR';
  if (currency === 'XOF' || currency === 'XAF') return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)} FCFA`;
  return new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(value);
}

/** Short price for a map pin: "$1.2M", "2,5 Md FCFA". */
export function shortPrice(value: number, currency: string, lang: Lang): string {
  if (value < 10000) return formatPrice(value, currency, lang); // rents: never rounded
  const locale = lang === 'en' ? 'en-US' : 'fr-FR';
  const short = { notation: 'compact', maximumFractionDigits: value < 1e6 ? 1 : 2 } as const;
  if (currency === 'XOF' || currency === 'XAF') return `${new Intl.NumberFormat(locale, short).format(value)} FCFA`;
  return new Intl.NumberFormat(locale, { ...short, style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(value);
}
