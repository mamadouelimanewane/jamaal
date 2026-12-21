# Orange Money sur le site JAMAAL

Le parcours direct prépare une session OM Pay sur le serveur et redirige le navigateur vers la page HTTPS fournie par Sonatel. La page de paiement est gérée par Sonatel. Le code secret Orange Money du client ne doit jamais être saisi sur JAMAAL.

## Accès nécessaires

Créer une application sur https://developer.orange-sonatel.com et demander à Sonatel l’activation de production. Les procédures fournies décrivent le dépôt des documents et la validation du dossier. Confirmer auprès de Sonatel que le code marchand fourni pour KWINGO 2 est autorisé pour OM Pay.

Dans les variables serveur de Vercel, renseigner les valeurs de production suivantes. Ne pas les ajouter au dépôt.

```dotenv
OM_PAY_CLIENT_ID=
OM_PAY_CLIENT_SECRET=
OM_PAY_MERCHANT_CODE=
OM_PAY_MANUAL_RECONCILIATION=false
NEXT_PUBLIC_SITE_URL=https://www.jamaal.sn
```

Les identifiants OAuth sont disponibles dans les identifiants de l’application de production. Le numéro de téléphone et le code secret marchand reçus par courriel ne remplacent pas ces identifiants. Modifier le code secret initial auprès de Sonatel.

## Rapprochement

La documentation publique consultée décrit la préparation du paiement, sans fournir ici le contrat de recherche des transactions ni la vérification des notifications. Le retour du navigateur et la notification ne marquent donc jamais la commande comme payée.

Pour ouvrir le parcours avec rapprochement manuel, obtenir l’accord de l’exploitation, puis définir `OM_PAY_MANUAL_RECONCILIATION=true` et redéployer. Vérifier chaque encaissement dans le portail Sonatel en comparant la référence et le montant avant de confirmer dans l’administration JAMAAL. Pour une réservation, confirmer l’acompte dans sa fiche. Pour un dépôt de wallet ou une carte cadeau, utiliser les actions de validation correspondantes. Une référence de paiement commence par `ompay:` dans JAMAAL.

Pour automatiser le rapprochement, demander à Sonatel la documentation de recherche de transaction, ses statuts, les champs de référence et de montant, ainsi que le contrat de notification. Valider ces éléments en environnement de test avant d’automatiser la confirmation.

Le lien Max it éventuel est fourni par le parcours Sonatel. Un deeplink personnalisé nécessite sa spécification et ses conditions d’utilisation.

## Sources

- https://developer.orange-sonatel.com/dev/docs/solutions
- https://developer.orange-sonatel.com/dev/docs/orange-money
