# Dossier de conception

## Agent IA commercial et marketing de JAMAAL

**Version de cadrage — 21 décembre 2026**  
**Périmètre :** boutique JAMAAL, activité commerciale et réseau de revendeurs au Sénégal  
**Statut :** proposition de produit et d’architecture, à valider avant réalisation

## Synthèse pour la direction

JAMAAL peut se doter d’un agent IA qui aide l’équipe à trouver des opportunités commerciales, comprendre les besoins exprimés par les clients, préparer des recommandations de parfums, organiser des campagnes et développer le réseau de revendeurs.

L’agent doit fonctionner comme un **responsable commercial assisté par IA**, avec des rôles spécialisés derrière une interface commune. Il peut analyser le catalogue et les données commerciales autorisées, proposer des segments, construire des listes de travail, rédiger des messages adaptés au français du Sénégal, préparer un plan d’action et mesurer les résultats. L’équipe choisit les campagnes, vérifie les contacts et décide du lancement. L’envoi automatisé n’est activé que pour des contacts dont l’autorisation de communication est documentée.

Le système ne doit pas chercher à identifier ou contacter des personnes à partir de données personnelles aspirées sur les réseaux ou le Web. La loi sénégalaise encadre strictement la prospection directe fondée sur des données personnelles et exige le consentement préalable. WhatsApp impose aussi une autorisation de contact et le respect immédiat des demandes de retrait. Il faut donc séparer la **recherche de marché par zones et segments agrégés** de la **prospection nominative de contacts autorisés**. [Loi sénégalaise 2008-12](https://senlii.org/en/akn/sn/act/2008/12/fra%402008-05-03) · [Politique WhatsApp Business](https://whatsappbusiness.com/policy/)

La recommandation est de construire d’abord un **copilote commercial** dans le back-office JAMAAL. Il exploite le catalogue, les commandes et les conversations déjà disponibles dans le cadre autorisé. Il suggère des profils sans déduire la religion, l’origine, la santé ou d’autres attributs sensibles. Il crée des campagnes en brouillon, explique chaque recommandation et demande une validation humaine avant tout envoi. Une autonomie plus élevée pourra être envisagée après les essais, la validation des règles et la mesure des résultats.

## 1. Vision et objectifs

### Vision

Donner à JAMAAL un département commercial numérique capable de transformer les données autorisées de la boutique en actions compréhensibles, mesurables et validées par l’équipe.

### Objectifs métier

- Augmenter les ventes répétées et la valeur du panier grâce à de meilleurs conseils produits.
- Repérer les besoins par zone, saison, type de produit et comportement d’achat agrégé.
- Donner aux commerciaux et revendeurs des listes de prospects à traiter, avec leur origine et leur statut de consentement.
- Identifier des candidats revendeurs et les accompagner jusqu’à la candidature, la formation et l’activation.
- Préparer des campagnes WhatsApp, e-mail, SMS et appels, puis mesurer les résultats par segment.
- Réduire le temps consacré à la recherche, à la rédaction, au tri des demandes et au suivi.
- Conserver une validation humaine pour les décisions commerciales engageantes et toute prise de contact sortante.

### Résultats attendus

L’équipe doit pouvoir répondre à des demandes telles que :

- « Quels parfums proposer cette semaine aux clientes qui ont déjà acheté des parfums floraux et qui acceptent les offres WhatsApp ? »
- « Compare les commandes et les produits disponibles à Dakar, Thiès et Saint-Louis. Donne-moi des pistes de campagne par ville, sans afficher de contacts non autorisés. »
- « Prépare une campagne pour trouver des revendeurs à Kaolack et Ziguinchor. Quels profils de boutique et quels arguments tester ? »
- « Donne-moi les clients à relancer qui ont accepté les offres, qui n’ont pas été contactés récemment et pour lesquels le produit recommandé est en stock. »
- « Explique pourquoi tu as recommandé cette gamme, quels signaux tu as utilisés et quelles informations manquent. »

## 2. Périmètre fonctionnel

| Domaine | Fonctions proposées |
|---|---|
| Stratégie commerciale | Objectifs, calendrier, priorités, prévisions et plans d’action |
| Étude de marché | Ventes, demande, couverture géographique, saisonnalité, concurrence documentée et manques de données |
| Segmentation | Règles éditables, suggestions de segments et estimation de leur taille |
| Catalogue et conseil | Recherche, compatibilité avec les besoins exprimés, prix, disponibilité, alternatives et argumentaire |
| Prospection client | Liste de contacts autorisés, score explicable, prochaine action et historique de contact |
| Réseau revendeur | Recherche de zones, campagnes de recrutement, qualification, formation et suivi de performance |
| Contenu marketing | Messages, scripts, offres, publications, briefs de visuels et variantes à faire approuver |
| Exécution | Tâches et rappels dans JAMAAL, envoi autorisé, traitement de réponses et mise à jour du CRM |
| Pilotage | Résultats, coûts, conversion, désabonnements, plaintes et comparaison des campagnes |

### Hors périmètre de la première version

- Acheter des listes de particuliers ou récupérer automatiquement des numéros sur le Web et les réseaux sociaux.
- Envoyer des messages à froid sur WhatsApp, SMS ou e-mail.
- Décider seul d’une remise, d’un prix, d’une promesse de livraison ou d’un remboursement.
- Déduire le niveau d’instruction, la religion, l’origine, l’état de santé, les revenus exacts ou la situation intime d’un client.
- Se présenter comme un humain ou comme un revendeur réel sans identification explicite comme assistant de JAMAAL.
- Distribuer automatiquement des territoires ou recruter un revendeur sans contrôle de l’équipe.

## 3. Les rôles de l’agent

L’interface présente un seul agent commercial. En interne, des compétences séparées et des permissions limitées réalisent les tâches.

| Rôle | Responsabilité | Résultat remis à l’équipe |
|---|---|---|
| Analyste commercial | Lit les commandes, le catalogue et les indicateurs disponibles | Tendances, opportunités et limites des données |
| Concepteur de segments | Transforme un objectif en critères éditables | Définition, taille estimée, exclusions et sources |
| Conseiller parfum | Associe les besoins déclarés aux produits réellement au catalogue | Sélection, raisons, prix, disponibilité et précautions de conseil |
| Chargé de prospection | Prépare des actions auprès de contacts autorisés | Liste priorisée, message, canal et prochaine action |
| Développeur de réseau | Cherche et qualifie des pistes de revendeurs professionnels | Fiche candidat, éléments à vérifier, proposition de rendez-vous |
| Créateur de campagne | Prépare messages et calendrier par audience | Brouillon avec variantes locales et conditions d’envoi |
| Contrôleur | Vérifie données, autorisations, prix, stocks et limites de ton | Alerte, motif de blocage ou validation nécessaire |
| Responsable de campagne | Suit les résultats et propose les ajustements | Tableau de bord et enseignements réutilisables |

Chaque rôle appelle des fonctions serveur précises. Le modèle IA ne reçoit pas un accès libre à la base de données, au navigateur ou aux comptes de messagerie.

## 4. Profils et ciblage paramétrables

### Créer un profil d’audience

L’équipe choisit un objectif puis configure les dimensions autorisées. Les champs sont optionnels et chaque critère peut être inclus, exclu ou marqué comme indicatif.

| Dimension | Exemples de critères | Utilisation conseillée |
|---|---|---|
| Géographie | Région, département, ville, zone desservie, zone revendeur | Campagne locale et faisabilité de livraison |
| Intérêt produit déclaré | Parfum, soins, coffret, cadeau, format, famille olfactive demandée | Recommandations pertinentes |
| Historique commercial | Catégories commandées, récence, fréquence, montant par tranche, panier moyen | Fidélisation et réassort |
| Relation à la marque | Nouveau client, client actif, inactif, abonné à une liste précise | Parcours relationnel |
| Canal choisi | WhatsApp, e-mail, téléphone ou SMS selon consentement enregistré | Respect de la préférence de contact |
| Moment | Fête, saison, cadeau, ouverture de boutique, disponibilité produit | Planification de campagne |
| Profil revendeur | Type de commerce, zone, capacité de livraison, expérience, statut de candidature | Développement du réseau |
| Données de qualification fournies | Tranche d’âge si nécessaire, langue préférée, contexte d’usage déclaré | Conseil sur demande avec finalité expliquée |

Le formulaire explique le sens de chaque champ, pourquoi il est proposé et si la personne l’a déclaré ou si l’indicateur vient d’une tendance agrégée. Les champs à risque peuvent être désactivés par l’administrateur.

### L’âge, le sexe et le niveau d’instruction

L’agent peut aider l’équipe à formuler une **hypothèse marketing agrégée**, par exemple « tester un contenu cadeau auprès d’adultes intéressés par les coffrets ». Il ne doit pas attribuer à une personne un sexe, un âge ou un niveau d’études en se fondant sur son nom, sa photo, son quartier, son langage ou ses achats.

- **Âge :** ne collecter une tranche que si elle est nécessaire à une offre destinée aux adultes et que la personne la fournit volontairement. Exclure les mineurs des campagnes de parfum et de recrutement de revendeurs.
- **Sexe ou genre :** ne pas inférer ni utiliser comme substitut automatique à une préférence parfum. Demander le type de parfum ou la personne à qui le cadeau est destiné.
- **Instruction :** ne pas déduire ce niveau et ne pas l’utiliser pour classer la valeur d’une personne. Préférer la langue choisie, le format du message et une explication claire.
- **Revenu :** ne pas inférer une rémunération individuelle à partir d’une adresse ou d’un téléphone. Utiliser les gammes de prix consultées ou le budget que le client choisit de communiquer.
- **Données sensibles :** religion, origine raciale ou ethnique, santé, opinions, sexualité, syndicat et situation pénale ne sont pas des critères de segmentation commerciale.

### Profils prédéfinis et flexibles

JAMAAL peut proposer des modèles modifiables : nouveaux clients, réachat parfum, cadeau, soin, clients inactifs ayant accepté les offres, recherche de revendeurs, boutiques beauté, salons ou commerce de proximité. Chaque modèle affiche les filtres, la taille estimée, les exclusions, les canaux autorisés et l’aperçu de messages.

Les suggestions de l’IA restent des brouillons. L’équipe peut enregistrer, dupliquer, comparer et versionner un profil. Toute modification de critère doit montrer son effet sur le nombre de personnes retenues et les autorisations disponibles.

## 5. Prospection par zone et création de listes

### Deux types de résultats doivent être clairement séparés

**A. Étude de marché agrégée**  
L’agent peut analyser le volume de commandes par zone, les catégories populaires, les ruptures, les distances de livraison et la couverture des revendeurs. Le résultat est une carte, un tableau ou une liste de zones prioritaires sans coordonnées personnelles.

**B. Liste nominative de travail**  
Cette liste ne peut inclure que des contacts issus d’une source autorisée et accompagnés des éléments nécessaires : origine, date, finalité, canal permis, preuve ou statut d’autorisation et demandes de retrait. Un nom ou un numéro visible publiquement ne signifie pas automatiquement que la personne accepte la prospection.

### Recherche de nouveaux clients

Le système peut recommander des campagnes par région et préparer des audiences à partir des personnes qui ont choisi de recevoir des offres. Il peut aussi proposer des moyens de collecter de nouveaux contacts de façon volontaire : formulaire de conseil parfum, quiz, inscription aux actualités, évènement en boutique, QR code ou parrainage avec invitation.

### Recherche de revendeurs

L’agent peut produire une étude de zones sous-couvertes et définir les caractéristiques professionnelles utiles d’un revendeur : commerce actif, zone, capacité à conseiller, disponibilité et intérêt déclaré pour l’activité. Il peut préparer des appels à candidature, scripts de rendez-vous et critères d’évaluation.

Pour les entreprises ou commerces repérés dans des sources publiques, il prépare une **liste de pistes à vérifier par un humain**, indique la source professionnelle et ne déclenche pas de sollicitation automatisée vers une personne physique sans autorisation adaptée. Les candidatures entrantes et recommandations volontaires constituent le canal prioritaire.

### Format d’une liste de travail

| Champ | Contenu attendu |
|---|---|
| Priorité | Score explicable, niveau de confiance et raison |
| Contact ou zone | Identifiant CRM, canal autorisé ou agrégat géographique |
| Besoin possible | Catégorie et source de l’observation |
| Proposition | Produits, argument et gamme de prix |
| Action suivante | Message autorisé, rappel, appel à candidature ou étude complémentaire |
| Autorisation | Canal, preuve, date, finalité et statut de retrait |
| Référence | Commande, formulaire, parrainage ou source professionnelle |
| Responsable | Conseiller ou équipe à qui la tâche est affectée |
| Contrôle | Brouillon, à vérifier, approuvé, envoyé, réponse, refus, retiré |

## 6. Conseil produit et rôle de revendeur virtuel

### Référentiel produit

Le conseil s’appuie sur les données JAMAAL : nom, catégorie, prix affiché, stock, formats, notes ou familles olfactives déjà documentées, usages, images et alternatives. L’agent cite le produit et les informations ayant justifié son choix. Si la fiche produit ne permet pas une conclusion, il le dit.

### Dialogue commercial recommandé

1. Comprendre pour qui est le parfum, l’occasion, le budget, les préférences déjà exprimées et les formats souhaités.
2. Poser peu de questions à la fois et laisser une option « je ne sais pas ».
3. Proposer jusqu’à trois options disponibles, avec une raison par option et leurs prix exacts.
4. Expliquer les différences sans inventer la tenue, les effets ou la composition.
5. Proposer une alternative en cas de rupture et indiquer clairement toute incertitude.
6. Demander l’accord du client avant de créer un panier, une commande, une réservation ou une prise de contact commerciale future.
7. Transférer vers un conseiller humain en cas de réclamation, allergie, question de santé, paiement contesté, remise exceptionnelle ou demande ambiguë.

### Revendeur virtuel

L’agent peut être présenté comme **assistant commercial IA de JAMAAL**. Il peut conseiller, expliquer la gamme, orienter vers un revendeur local, préparer le panier et prendre une demande de rappel autorisée. Il ne revend pas en son nom, ne promet pas de stock non confirmé et n’invente pas de relation personnelle avec le client.

## 7. Parcours de campagne de bout en bout

1. **Brief** — objectif, période, budget indicatif, offre autorisée, produits, zone et responsable.
2. **Proposition IA** — audience, sources, estimation, message, canal, calendrier et risques.
3. **Vérification** — prix, stock, conditions, autorisation de contact et exclusion des personnes retirées.
4. **Approbation humaine** — responsable commercial valide le segment, les messages et la limite d’envoi.
5. **Pilote** — petit groupe de contacts autorisés ou test de contenus sans envoi direct.
6. **Envoi autorisé** — via intégration officielle et règles du canal, en respectant la fréquence et le retrait.
7. **Suivi** — réponses, commandes attribuées, refus, désabonnements et plaintes.
8. **Apprentissage** — l’agent explique ce qui a marché, sans réentraîner un profil individuel sur des attributs sensibles.

## 8. Architecture fonctionnelle et technique

### Architecture cible

```text
Back-office JAMAAL
  ├─ Espace Agent Commercial
  │   ├─ Brief, segmentation, listes, campagnes, approbations, résultats
  │   └─ Conversation et transfert à un humain
  ├─ Orchestrateur métier côté serveur
  │   ├─ Garde de permissions et règles de prospection
  │   ├─ Outils catalogue, commandes, CRM, stocks et statistiques
  │   ├─ Moteur de score explicable et validation des sorties IA
  │   └─ File de tâches, rappels, journaux et idempotence
  ├─ Sources JAMAAL
  │   ├─ PostgreSQL / Prisma : produits, variantes, commandes, consultants
  │   ├─ Historique des conversations et consentements autorisés
  │   └─ Statistiques agrégées par période et géographie
  ├─ Fournisseur IA configurable
  │   └─ Gemini ou fournisseur compatible existant, derrière une interface serveur
  └─ Connecteurs activés par étapes
      ├─ WhatsApp Business Platform ou fournisseur déjà approuvé
      ├─ E-mail et SMS avec preuve d’autorisation
      ├─ Cartographie / géocodage pour zones et livraisons
      └─ CRM ou exports contrôlés si un système externe est retenu
```

### Raccordement au code Jamaal

Le dépôt contient déjà les données de produits et commandes, un assistant de boutique, des actions serveur, des mécanismes de notification WhatsApp, des préférences d’IA compatibles Gemini et des rôles d’administration. La nouvelle fonctionnalité doit s’appuyer sur ces modules et réutiliser leurs contrôles, au lieu de créer une base parallèle ou d’exposer Prisma au navigateur.

Les noms d’API ci-dessous sont indicatifs et ne signifient pas qu’ils existent déjà :

| Service logique | Responsabilité |
|---|---|
| `commercial/brief` | Enregistrer un objectif et ses contraintes |
| `commercial/segments/preview` | Calculer une audience et signaler les critères risqués |
| `commercial/leads` | Lister et attribuer les contacts admissibles |
| `commercial/campaigns` | Préparer, approuver, suspendre et clôturer une campagne |
| `commercial/messages/draft` | Générer des brouillons depuis les données catalogue validées |
| `commercial/consent` | Consulter et enregistrer les autorisations et retraits |
| `commercial/metrics` | Calculer les résultats avec attribution documentée |
| `commercial/handoff` | Créer une tâche pour un conseiller humain |

### Contrôle d’accès aux outils IA

| Outil autorisé | Action de l’IA | Validation nécessaire |
|---|---|---|
| Recherche catalogue | Lire les fiches et prix actuels | Aucune pour la lecture |
| Statistiques | Lire des agrégats limités | Aucune si l’agrégat ne réidentifie pas |
| Aperçu de segment | Compter et expliquer les filtres | Vérification des règles de contact |
| Brouillon de message | Rédiger et adapter le ton | Validation avant l’envoi |
| Création de tâche | Affecter un suivi à un conseiller | Selon rôle et équipe |
| Envoi externe | Envoyer un message à un contact | Approbation de campagne et vérification du canal |
| Prix, remboursement, validation de paiement | Aucune décision autonome | Action réservée au rôle habilité |

## 9. Données, consentement et gouvernance

### Enregistrement d’une autorisation

Chaque contact utilisé dans une campagne nominative doit comporter une piste de consentement ou une autre autorisation juridiquement confirmée pour la finalité visée. La fiche conserve au minimum :

- la source de collecte et son URL ou identifiant de formulaire ;
- la finalité formulée au moment de la collecte ;
- le canal concerné et la portée de l’autorisation ;
- la date, la version de la notice et la preuve disponible ;
- la date de retrait ou de contestation, le cas échéant ;
- le statut d’exclusion commun aux campagnes.

L’agent doit consulter ce registre avant de générer une liste d’envoi. Une personne sans statut vérifiable n’est pas incluse dans une campagne sortante.

### Conservation et minimisation

Ne collecter que les informations nécessaires au conseil et au suivi. Fixer avec le responsable de traitement des durées adaptées par type de donnée, prévoir la rectification et la suppression, limiter les exports et conserver les journaux d’approbation. Vérifier avec le conseil juridique et la CDP les formalités applicables, les transferts à un fournisseur IA et les contrats de sous-traitance.

### Traçabilité d’une recommandation

Pour chaque segment ou liste, garder le propriétaire, la requête, la version du profil, les sources, la date, les règles appliquées, le résultat, les approbations, l’envoi et le motif de toute exclusion. L’équipe peut ainsi expliquer pourquoi le client a été ciblé.

### Profilage autorisé par défaut

Le profilage recommandé repose sur des signaux commerciaux ou des préférences fournies volontairement : achats antérieurs, catégories demandées, budget indiqué, canal choisi, ville de livraison ou intérêt déclaré. Il reste limité à la finalité annoncée et compréhensible pour l’équipe.

## 10. Modèle de données proposé

Ces structures sont des objets fonctionnels à examiner avec le schéma Prisma actuel avant développement.

| Objet | Données principales |
|---|---|
| `CommercialGoal` | Nom, objectif, période, propriétaire, indicateurs |
| `AudienceSegment` | Filtres versionnés, origine des critères, règles d’exclusion, portée |
| `ContactPermission` | Contact, canal, finalité, source, date, preuve, retrait |
| `CommercialLead` | Contact CRM ou prospect professionnel, source, statut, score, responsable |
| `Campaign` | Segment, objectif, produit, canal, messages, dates, état, approbateurs |
| `CampaignRecipient` | Campagne, contact, permission vérifiée, statut d’envoi, résultat |
| `CommercialTask` | Contact ou zone, action, responsable, échéance, résultat |
| `Interaction` | Canal, horodatage, résumé, consentement, commande ou candidature liée |
| `AgentAudit` | Utilisateur, prompt de tâche, outils utilisés, décisions, version de modèle |
| `Experiment` | Hypothèse, variantes, groupe, période, métrique, résultat |

Les données brutes de conversation ne doivent pas être copiées dans les prompts si une synthèse suffit. Les identifiants directs et les coordonnées ne sont récupérés que pour les tâches qui en ont besoin.

## 11. Modèle de score commercial

Le score sert à ordonner les tâches de l’équipe. Il n’établit pas la valeur d’une personne et ne déclenche pas, seul, un message.

| Signal possible | Exemple de poids de départ | Explication visible |
|---|---:|---|
| Intérêt déclaré pour une catégorie | 0–30 | Le contact a demandé cette catégorie |
| Achat récent cohérent avec la proposition | 0–25 | Produit complémentaire ou réachat possible |
| Compatibilité de budget déclarée | 0–15 | Gamme choisie par la personne |
| Produit disponible dans la zone | 0–15 | Stock et service vérifiés à l’instant du calcul |
| Interaction récente avec JAMAAL | 0–10 | Demande ou réponse récente, dans le canal concerné |
| Contactabilité autorisée | Condition obligatoire | Canal et finalité doivent être validés |

Les coefficients sont paramétrables et évalués sur un pilote. Le système doit montrer les signaux manquants, dater le stock et éviter une précision artificielle. La permission est une condition d’admissibilité, pas une bonification du score.

## 12. Expérience utilisateur du back-office

### Accueil commercial

- Objectifs et résultats de la période.
- Alertes : campagne à approuver, demandes clients sans réponse, produits à forte demande, zones non desservies.
- Tâches prioritaires avec motifs et responsable.
- Bouton « Demander une analyse à l’agent ».

### Espace de conversation

Le commercial demande une analyse en français courant ou sénégalais. L’agent répond en séparant les faits, les hypothèses et les propositions. Les boutons peuvent être : **Voir les critères**, **Modifier le profil**, **Créer le brouillon**, **Attribuer à l’équipe**, **Approuver la campagne** et **Annuler**.

### Constructeur de segment

Filtres par menus et langage naturel, estimation du volume, mode agrégé ou nominatif, indicateur de permission, exclusions, aperçu de quelques exemples autorisés et bouton de sauvegarde. L’agent reformule le segment avant de le créer.

### Campagne

Objectif, audience, canaux, fréquence maximale, message, langue, produit, budget et fenêtre d’envoi. Le bouton d’envoi n’apparaît qu’aux rôles habilités et après contrôles.

## 13. Indicateurs et mesure

| Niveau | Indicateurs |
|---|---|
| Activité | Temps de préparation, tâches créées, conversations prises en charge |
| Prospection | Contacts admissibles, réponses, rendez-vous, candidatures revendeur |
| Vente | Conversion, panier moyen, marge si disponible, réachat, ventes par zone |
| Qualité | Recommandations acceptées, exactitude prix/stock, transferts humains, motifs d’erreur |
| Consentement | Autorisations vérifiables, retraits traités dans les délais, envois bloqués correctement |
| Expérience | Plaintes, refus, désabonnements, réponses négatives, satisfaction après conseil |
| Revendeur | Candidatures, activation, première commande, activité à 30/60/90 jours, rétention |

Chaque campagne utilise une référence d’attribution stable. Les résultats sont comparés à une période témoin ou à un petit test contrôlé quand c’est possible. Ne pas créditer à l’IA toute vente simplement parce qu’un client a vu un message.

## 14. Plan de réalisation

| Phase | Livrable | Critère de sortie |
|---|---|---|
| 0. Cadrage | Finalités, règles de données, rôles, canaux, mesures et validation juridique | Responsable nommé et règles écrites |
| 1. Copilote catalogue | Recherche, conseil parfum et brouillons à partir du catalogue | Prix/stock fiables et transfert humain fonctionnel |
| 2. Analyse et segments | Agrégats de vente, filtres modifiables et aperçus de taille | Explications reproductibles et tests de biais métier |
| 3. CRM et revendeurs | Leads entrants, candidatures, tâches et suivi du réseau | Source et permission enregistrées pour chaque contact |
| 4. Campagnes pilotes | Brouillons WhatsApp/e-mail, validation, liste d’exclusion et résultats | Petit pilote autorisé, retrait testé, journal complet |
| 5. Automatisation limitée | Relances autorisées, règles de fréquence, alertes et arrêt d’urgence | Mesures stables et supervision de l’équipe |
| 6. Optimisation | Comparaisons de segments et recommandations de budget | Décision commerciale toujours explicable |

Une durée indicative peut être établie après audit du schéma de données, des permissions WhatsApp, des règles commerciales, de la qualité catalogue et de la disponibilité des personnes responsables. Les phases 0 et 1 sont le point de départ le plus utile.

## 15. Tests d’acceptation

- Le conseil ne propose que des produits présents au catalogue et affiche les prix provenant de JAMAAL.
- Un produit épuisé est signalé et remplacé par une option disponible ou un transfert humain.
- Le segment montre ses critères et sa taille avant sauvegarde.
- Un contact sans permission vérifiable n’est jamais inclus dans une campagne WhatsApp.
- Un retrait bloque immédiatement les prochains envois et laisse une trace d’audit.
- L’agent n’invente pas l’âge, le sexe, le niveau d’instruction, les revenus ou les préférences.
- Une demande de campagne géographique peut produire un rapport agrégé sans liste nominative.
- Les prospects revendeurs ont une source, un statut de vérification et aucune sollicitation automatique à froid.
- Les prix, remises, paiements, remboursements et confirmations de commande restent soumis aux règles JAMAAL.
- Chaque action externe est attribuable à un utilisateur, une campagne et une version de message.
- Une erreur de modèle ou d’API laisse la commande et les données commerciales intactes.
- Les réponses ambiguës en français du Sénégal, français formel et langage courant provoquent une question de clarification plutôt qu’une action irréversible.

## 16. Risques et réponses

| Risque | Réponse de conception |
|---|---|
| Prospection non sollicitée | Autorisation vérifiée avant toute inclusion ou envoi, liste d’exclusion centrale |
| Profilage intrusif ou discriminant | Critères minimisés, pas d’inférence d’attributs sensibles, revue des segments |
| Recommandation fausse | Réponse liée au catalogue, explication des sources, transfert humain |
| Prix ou stock périmé | Lecture serveur à l’instant de la proposition et contrôle à la commande |
| Mauvais usage de WhatsApp | API et pratiques officielles, consentement explicite, fréquence et retrait |
| Fuite de coordonnées vers un modèle | Minimisation, pseudonymisation, fournisseurs et contrats examinés, contrôle serveur |
| Campagne excessive | Plafonds par contact, validation, observabilité et bouton d’arrêt |
| Candidature revendeur trompeuse | Critères transparents, validation par l’équipe, aucune promesse de revenu non documentée |
| Dépendance à un seul modèle | Interface IA interchangeable, versionnage, secours manuel |
| Attribution commerciale erronée | Références de campagne, période témoin et méthode d’attribution déclarée |

## 17. Décisions à prendre par JAMAAL

1. Qui est le propriétaire métier de l’agent et qui peut approuver une campagne ?
2. Quels objectifs viennent en premier : vente répétée, conseil, revendeurs, réactivation ou ouverture de zones ?
3. Quels canaux sont actuellement disponibles avec autorisation et quel outil officiel gère WhatsApp ?
4. Quelles catégories de contact et quelles durées de conservation sont déjà validées ?
5. L’agent commence-t-il avec les seuls clients et demandes entrantes, puis élargit-il aux candidatures revendeur ?
6. Quels champs d’âge, de genre ou de langue ont un besoin métier réel et une collecte volontaire documentée ?
7. Quelles offres, marges, stocks et règles de livraison l’agent est-il autorisé à utiliser ?
8. Quels indicateurs définissent une campagne réussie et quel taux de retrait ou de plainte déclenche sa suspension ?

## 18. Recommandation finale

Construire l’agent en trois capacités complémentaires :

1. **Conseiller** — chercher les bons produits et accompagner un client dans une conversation transparente.
2. **Analyste** — étudier la demande, les zones et les résultats, puis suggérer des audiences et des campagnes.
3. **Copilote de prospection** — organiser les contacts admissibles, rédiger des messages et préparer le suivi des clients et revendeurs.

La première livraison doit être un espace commercial dans JAMAAL qui utilise les données existantes, propose des profils flexibles et remet des listes explicables à l’équipe. Le passage à l’envoi de campagnes vient après la validation des autorisations, des canaux et de la mesure. Cette progression permet à l’IA d’aider réellement à piloter le département commercial tout en gardant l’équipe responsable des contacts et des décisions.

## Références

- [Loi sénégalaise n° 2008-12 sur la protection des données personnelles](https://senlii.org/en/akn/sn/act/2008/12/fra%402008-05-03)
- [Politique WhatsApp Business](https://whatsappbusiness.com/policy/)
- [Règles WhatsApp pour les messages marketing](https://whatsappbusiness.com/wp-content/uploads/2026/04/Best-Practices-for-Marketing-Messages-on-WhatsApp-.pdf)
- [Dépôt Jamaal et assistant déjà présent](https://github.com/mamadouelimanewane/jamaal)
- [Documentation officielle Orange Sonatel pour le cadre de l’API et de l’assistance](https://developer.orange-sonatel.com/help)

**Note de cadrage :** ce dossier est une proposition de produit et de système. Il ne remplace pas la validation juridique, les autorisations de la CDP ni les conditions des fournisseurs et canaux utilisés.
