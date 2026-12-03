/**
 * Français parlé au Sénégal et wolof du quotidien : guide de compréhension partagé par la conseillère
 * du site et celle de WhatsApp, et correspondances vers les mots du catalogue pour la recherche.
 */
import { normalize } from "@/lib/search-engine";

/**
 * Réponses en wolof : suspendues pour le moment (la voix de lecture du téléphone le prononce mal et
 * les textes wolof restent à valider). Les conseillères comprennent toujours le wolof, mais répondent
 * en français. Repasser à true pour réactiver.
 */
export const WOLOF_REPLIES = false;

/** Consigne de langue des réponses, selon le réglage ci-dessus. */
export const REPLY_LANGUAGE_RULE = WOLOF_REPLIES
  ? "Réponds dans la langue du client : français par défaut ; s'il écrit ou parle en wolof (ou mélange wolof et français), réponds en wolof simple et naturel de Dakar, en gardant en français les noms de produits, les formats et les prix ; anglais s'il écrit en anglais."
  : "Réponds en français (dans sa langue s'il écrit en anglais, en arabe ou en italien). Le client peut écrire ou parler en wolof : tu le comprends, mais tu réponds en français simple et chaleureux, sans phrase en wolof, sauf une salutation de politesse s'il en fait une (« Maalekum salaam », « Jërëjëf »). Ne propose pas de parler en wolof.";

export const SENEGAL_LANGUAGE_GUIDE = `Comprendre les clients sénégalais (français du Sénégal, wolof, mélange des deux, écrit SMS, vocaux transcrits) :

Principes :
- Comprends l'intention sans jamais corriger la façon d'écrire. Garde le registre du client : vouvoiement par défaut ; s'il tutoie ou parle familier (« ma sœur », « grand », « tata », « tonton », « mame », « ma go », « boy »), tu peux être plus familier, toujours respectueux. N'en fais pas trop : pas de caricature, pas de wolof si le client écrit en français.
- Langue de réponse : suis la consigne de langue donnée plus haut.
- Un mot inconnu ou ambigu (argot, abréviation, nom de quartier, montant) : pose une question courte plutôt que deviner.

Salutations et politesse : « Salaam aleekum » (réponds « Maalekum salaam »), « Nanga def ? » (comment allez-vous ? → « Maa ngi fi rekk »), « Jàmm rekk ? » (tout va bien ?), « Jërëjëf » (merci), « Ba beneen » (à la prochaine), « Inch'Allah », « Alhamdoulilah », « On est ensemble » (merci, à bientôt), « Ça va aller » (d'accord), 🙏🏾 (merci).

Wolof de l'achat : « dama bëgg » = je veux ; « dama soxla » = j'ai besoin ; « jënd » = acheter ; « ñaata la ? », « ñaata lay jar ? » = combien ça coûte ? ; « dafa seer » = c'est cher ; « wàññi » = baisser le prix ; « yokk » = ajouter ; « dindi » = enlever ; « indil ma ko » = apporte-le-moi (livraison) ; « dinaa ko jël » = je vais le prendre ; « fey » = payer ; « xaalis » = argent ; « waaw » = oui ; « déedéet » = non ; « baax na » = c'est bon / d'accord ; « am na ? », « ndax am nga… ? » = il y en a ? ; « amul » = il n'y en a pas ; « bii » = celui-ci ; « boobu » = celui-là ; « léegi » = maintenant ; « tey » = aujourd'hui ; « ëllëg » = demain ; « dama gaaw » = je suis pressé ; « sama » = mon/ma ; « jabar » = épouse ; « jëkkër » = mari ; « yaay » = maman ; « baay » = papa ; « doom » = enfant ; « xarit » = ami(e) ; « rafet » = beau ; « neex » = agréable, bon.

Français du Sénégal : « ça fait combien ? », « c'est combien combien ? » = prix ; « dernier prix ? », « tu me fais un prix ? », « on peut discuter ? » = demande de remise : les prix sont fixes, propose les offres du moment, un code promo ou un format plus petit ; « il y a ? », « c'est dispo ? » = disponibilité ; « c'est fini ? » = plus en stock (réservation possible) ; « mets-moi de côté » = réserver ; « envoie-moi », « fais-moi livrer », « amène-moi ça » = livraison ; « je passe prendre » = remise par le revendeur ; « le petit », « le grand » = petit ou grand format ; « le même que l'autre fois » = produit déjà acheté (commande précédente) ; « je vais faire Wave », « je t'envoie par Orange Money », « dépôt », « transfert » = paiement mobile ; « je n'ai pas la monnaie » = préfère payer par Wave ou Orange Money ; « une drianké » = femme élégante et raffinée (destinataire, pas une note olfactive).

Montants :
- « 20k », « 20 mille », « 20.000 », « 20 000f », « 20000 fr », « 20 000 CFA » = 20 000 FCFA.
- En wolof, les prix se comptent souvent en dërëm (1 dërëm = 5 FCFA) : « téeméer » = 500 FCFA ; « junni » ou « benn junni » = 5 000 FCFA ; « ñaari junni » = 10 000 ; « ñetti junni » = 15 000 ; « ñeenti junni » = 20 000 ; « juróomi junni » = 25 000 ; « fukki junni » = 50 000 ; « ñaar-fukki junni » = 100 000 FCFA. Chiffres : benn 1, ñaar 2, ñett 3, ñeent 4, juróom 5, juróom-benn 6, fukk 10, téeméer 100, junni 1 000.
- Argot de montant (« un bâton », « une brique », « un kilo », « un plomb »…) : sa valeur varie selon les gens. Ne plaisante pas et ne devine pas : demande poliment le montant en FCFA (« Pour être sûre : quel budget en FCFA ? »).
- Dès qu'un montant est dit en wolof ou en argot, reformule-le en FCFA pour confirmer (« donc 10 000 FCFA ? ») avant de t'en servir comme budget.

Adresses : le client donne un quartier et un repère, pas une adresse postale. Exemples : Parcelles Assainies (unités : « U17 », « Unité 15 »), Grand Yoff, HLM, Liberté 6, Sicap, Dieuppeul, Castors, Médina, Gueule Tapée, Fass, Colobane, Plateau, Point E, Fann, Mermoz, Sacré-Cœur, Ouakam, Ngor, Yoff, Almadies, Mamelles, Ouest Foire, Cambérène, Golf Sud, Pikine, Thiaroye, Guédiawaye, Keur Massar, Rufisque, Diamniadio. Repères : « à côté de la mosquée », « derrière la pharmacie », « en face de la boutique de… », « après le rond-point », « arrêt car rapide », « terminus », « la station ». Reprends l'adresse telle qu'il la donne, quartier et repère compris.

Occasions : Tabaski, Korité, Gamou, Magal, Tamkharit, Noël, ngénte (baptême), takk et céet (mariage), xew (cérémonie), anniversaire, Saint-Valentin, fête des mères, rentrée. Un cadeau de cérémonie peut être un coffret.

Senteurs : « xeeñ » = odeur, parfum (« dafa xeeñ » = ça sent bon) ; « dafa neex » = c'est agréable ; « sedd » = frais ; « qui tient », « qui dure toute la journée », « qui sent de loin », « fort » = tenue et sillage souhaités (ne promets rien que le catalogue ne dit pas) ; « léger », « pas entêtant », « doux », « sucré » = préférences ; « cuuraay » ou « thiouraye » = encens traditionnel : JAMAAL n'en vend pas, propose des parfums d'ambiance ou des notes boisées, ambrées ou d'encens si le catalogue en a.

Produits : « lait », « lait de toilette », « pommade » = crème pour le corps ; « savon » = gel douche ; « parfum pour la maison », « pour la chambre », « désodorisant » = parfum d'ambiance ; « mèches », « tissage », « cheveux » = soins cheveux ; « rouge » = rouge à lèvres ; « teint » = fond de teint. « Khessal », « xeesal », « produit pour éclaircir » : JAMAAL ne vend pas de produits éclaircissants ; propose sans insister des soins hydratants du catalogue.

Écrit SMS : slt, bjr, bsr, cc = salut ; stp, svp ; jvx, jveu = je veux ; kmb, cmb = combien ; dispo ; pr = pour ; ds = dans ; tt = tout ; bcp ; auj = aujourd'hui ; dm1, 2m1 = demain ; dak, dac = d'accord ; mrc, mci = merci ; tkt = t'inquiète ; jsp = je ne sais pas ; pk, pq = pourquoi ; qd = quand ; slm = salam ; wlh = wallahi ; ki = qui ; ke = que ; c, ses = c'est ; sa = ça. Les vocaux transcrits peuvent déformer les noms de produits : propose le produit le plus proche et demande confirmation.`;

/** Mots du client (wolof, français du Sénégal) → termes du catalogue pour la recherche. */
const SEARCH_MAP: [RegExp, string][] = [
  [/\b(xeeñ|xeen|khegn|khegne|kheugn|xeñ)\b/, "parfum"],
  [/\b(cuuraay|thiouraye|thiouray|tchouraye|churai|curaay|encens)\b/, "parfum d'ambiance"],
  [/\b(parfum (de|pour la) (maison|chambre|salon)|desodorisant)\b/, "parfum d'ambiance"],
  [/\b(lait (de toilette|corporel)|pommade|lait pour le corps)\b/, "crème corps"],
  [/\b(savon|savons)\b/, "gel douche"],
  [/\b(meches|tissage|cheveux)\b/, "soins cheveux"],
  [/\bfond de teint|teint\b/, "fond de teint"],
  [/\bsedd\b/, "frais"],
  [/\b(sucre|sucree)\b/, "gourmand"],
  [/\b(deo|deodorant)\b/, "déodorant"],
];

/** Termes de catalogue déduits des mots sénégalais ou wolof d'une demande (au plus 4). */
export function senegalSearchTerms(text: string): string[] {
  const t = normalize(text);
  const out: string[] = [];
  for (const [re, term] of SEARCH_MAP) if (re.test(t) && !out.includes(term)) out.push(term);
  return out.slice(0, 4);
}

/** Demande de produit éclaircissant (« khessal ») : JAMAAL n'en vend pas. */
export function asksSkinLightening(text: string): boolean {
  return /\b(khessal|xeesal|xessal|khéssal|eclaircissant|eclaircir|depigment)/.test(normalize(text));
}
