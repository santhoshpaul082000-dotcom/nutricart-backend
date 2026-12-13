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

- Set `CORS_ORIGIN` to a comma-separated list of exact frontend origins, including scheme and host. The backend uses exact-origin CORS and same-origin checks; do not configure `*` with credentials. Same-origin proxy calls do not need cross-origin cookies, but the allowlist remains required for origin validation.
- Production uses HTTPS, `SameSite=None`, and `Secure` cookies for cross-origin requests. Cookies are host-only; do not configure a cookie Domain. The frontend Vercel project proxies `/api/*` to the backend, so browser cookies are owned by the frontend origin. Browsers that block third-party cookies can still prevent direct localhost-to-Vercel cookie use; the Vite `/api` proxy avoids that restriction.
- Leave the frontend's public `VITE_API_BASE_URL` empty to use `/api`; Vite development proxies `/api` to `DEV_API_PROXY_TARGET` (default `http://localhost:8000`).
- `MONGO_URI`, `AUTH_JWT_SECRET`, `GOOGLE_API_KEY`, and any configured payment/storage provider credentials belong in the backend hosting platform's secret manager.

## Vercel container deployment

`Dockerfile.vercel` is separate from the local `Dockerfile` and is selected by Vercel's Dockerfile-based Container Runtime. The existing Compose setup continues using the original Dockerfile and starts the reservation worker in the API process by default. In Vercel, set `RUN_RESERVATION_EXPIRY_WORKER=false` for the HTTP container; the `reservation-expiry` Daemon in [`vercel.json`](vercel.json) runs the existing expiry service separately.

Configure the backend Vercel project with this repository as its root and set `PORT=8000`, `CORS_ORIGIN` (the exact frontend Production and required Preview origins; include `http://localhost:5173` only if local cross-origin development is required), `MONGO_URI`, `GOOGLE_API_KEY`, `LLM_MODEL`, `EMBEDDING_MODEL`, and `AUTH_JWT_SECRET` in Project Settings. Do not set `AUTH_COOKIE_DOMAIN`; production forces Secure and SameSite=None. Add Razorpay variables only when payments are enabled. Use a Vercel-supported region near MongoDB Atlas; `iad1` in the daemon config is a valid default and should be changed if another region is closer to the database.

The backend and frontend workflows run tests/build checks and validate their Docker images on `dev`, `main`, and pull requests. Only a successful push to `main` runs the Vercel production deployment. In each repository's GitHub `production` environment, configure `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`. Configure the frontend Vercel project with its own Vercel project ID and leave `VITE_API_BASE_URL` empty. Disable or gate automatic Vercel Git deployments if the Actions workflow is intended to be the production validation gate.

Vercel's Container Runtime and Daemons are currently Beta features. The Daemon has one configured instance and is production-only; Vercel can replace it during deployments, so the existing expiry operation must remain idempotent and safe to retry. The workflow deploys source with the Vercel CLI, which builds the container on Vercel after the local Docker validation succeeds.

Official docs: [Dockerfile on Vercel](https://vercel.com/blog/dockerfile-on-vercel), [Docker guide](https://vercel.com/kb/guide/docker), [Daemon configuration](https://vercel.com/docs/daemons/config-reference), and [Vercel CLI deploy](https://vercel.com/docs/cli/deploy).

## CI

The backend workflow runs `npm ci`, tests against a MongoDB service, and builds both the local and Vercel-specific Docker images. It does not publish to Docker Hub or GHCR; Vercel builds from source.

## Architecture documentation

Shared design references are preserved under [`docs/architecture`](docs/architecture/). API and feature documentation remains under [`docs`](docs/).
