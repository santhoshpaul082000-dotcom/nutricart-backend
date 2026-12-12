# NutriCart AI Backend

Node.js and Express API for NutriCart AI, including marketplace APIs and the existing RAG/AI functionality.

## Local development

Install Node.js 22, copy `.env.example` to `.env`, fill in the required local values, and run:

```sh
npm ci
npm test
npm run server
```

The backend requires `MONGO_URI`, `GOOGLE_API_KEY`, `LLM_MODEL`, `EMBEDDING_MODEL`, and an `AUTH_JWT_SECRET` of at least 32 bytes. Keep real credentials in the local `.env` or deployment secret manager; never commit them.

## Docker and full-stack local development

The Dockerfile builds the backend independently. To run both repositories with Compose, clone `nutricart-frontend` and `nutricart-backend` into sibling directories, copy `.env.example` to `.env` in this repository, then run `docker compose up --build` from the backend repository root. Compose builds the frontend from `../nutricart-frontend`, serves it on `http://localhost:5173`, and publishes the API on `http://localhost:8000`. The browser API URL remains `http://localhost:8000`; Docker service names are not browser URLs.

## Runtime configuration and security

- Set `CORS_ORIGIN` to the exact deployed frontend origin, including scheme and host. The backend uses exact-origin CORS and same-origin checks; do not configure `*` with credentials.
- Production must use HTTPS. The Docker image sets `NODE_ENV=production`, which enables Secure cookies. `SameSite=Lax` is appropriate when frontend and API are same-site HTTPS subdomains. Avoid unrelated frontend/API sites because browser third-party-cookie restrictions can break session cookies.
- Vercel builds the frontend separately. Set its public `VITE_API_BASE_URL` to this backend's HTTPS URL; do not place secrets in frontend variables.
- `MONGO_URI`, `AUTH_JWT_SECRET`, `GOOGLE_API_KEY`, and any configured payment/storage provider credentials belong in the backend hosting platform's secret manager.

## CI and container publishing

The backend workflow runs `npm ci`, tests against a MongoDB service, and builds the Docker image. On pushes to `main` and manual workflow runs on `main`, it publishes SHA-tagged and `latest` images to GitHub Container Registry using the built-in `GITHUB_TOKEN` permission; no custom registry credential is required. Set the package visibility/access in GitHub as desired.

The workflow publishes an image but does not deploy it to a hosting provider. Configure the chosen Docker host to pull `ghcr.io/santhoshpaul082000-dotcom/nutricart-backend` and provide the runtime variables listed above. Provider-specific deployment credentials are not configured by this repository.

## Architecture documentation

Shared design references are preserved under [`docs/architecture`](docs/architecture/). API and feature documentation remains under [`docs`](docs/).
