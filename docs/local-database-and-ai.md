# Base catalogue et IA en local

## Source catalogue de l'assistant

La boutique et ses assistants utilisent la base PostgreSQL pointée par `DATABASE_URL`. L'assistant
web recherche les produits via l'index alimenté par `Product`, `ProductVariant` et `Category`, puis
relit le produit et le stock actuels avant de préparer un ajout au panier. L'assistant vocal
WhatsApp fait lire le vocal par Gemini, puis envoie sa transcription au même assistant de vente et
aux mêmes outils de recherche de produits et de stock.

En production, les variables `DATABASE_URL` et `GOOGLE_AI_API_KEY` sont fournies par
l'environnement de déploiement. Elles ne sont pas présentes dans ce clone local. Une base locale
peut être démarrée séparément pour les essais ; elle ne se synchronise pas avec la production.

## Démarrer PostgreSQL local

1. Installer Docker Desktop puis démarrer le conteneur local :

   ```bash
   docker compose -f compose.local.yaml up -d
   ```

   PostgreSQL est accessible seulement depuis cet ordinateur sur `127.0.0.1:55432`.

2. Copier `env.local.example` vers `.env`, puis remplacer `AUTH_SECRET` et `SEED_ADMIN_PASSWORD`
   par des secrets de développement uniques.

3. Créer le schéma, appliquer les scripts de mise à jour locaux et charger les données de démo :

   ```bash
   npx prisma migrate deploy
   npm run db:migrate
   npm run db:seed
   ```

4. Démarrer l'application avec `npm run dev`. Les assistants retrouveront les produits de démo
   dans cette base locale.

Les commandes de migration et de seed ci-dessus doivent utiliser l'URL locale de `.env`. Ne
remplacez pas cette URL par une adresse de production pour les tests. Le dépôt signale que Neon
production n'a pas l'historique Prisma ; `prisma migrate deploy` ne doit pas y être lancé.

Arrêter le service en conservant les données locales :

```bash
docker compose -f compose.local.yaml stop
```

Effacer les données de démo locales et recréer une base vide :

```bash
docker compose -f compose.local.yaml down -v
```

## Fournisseur IA

- Gemini utilise `GOOGLE_AI_API_KEY` et `GEMINI_MODEL`.
- Les fournisseurs compatibles OpenAI acceptés sont `deepseek`, `mistral`, `openai`, `openrouter`
  et `groq`, via `AI_PROVIDER` et `AI_API_KEY`. `AI_MODEL` et `AI_BASE_URL` sont facultatifs.
- Si Gemini et un fournisseur compatible OpenAI sont configurés, le fournisseur choisi est essayé
  d'abord et Gemini sert de secours. Le traitement des vocaux et images privilégie Gemini ; tous les
  fournisseurs alternatifs ne prennent pas en charge l'audio.

Gardez ces clés côté serveur : ne les préfixez jamais par `NEXT_PUBLIC_` et ne les commitez pas.
Utilisez des clés de développement distinctes des clés de production.
