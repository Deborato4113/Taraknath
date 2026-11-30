# Running Taraknath with Docker, Kubernetes and MQTT

Everything below runs on your own machine. Your Vercel / Render / Neon deployment is **not touched** — this is an additional way to run the same code.

## What's in the stack

| Service | What it is | Port |
|---|---|---|
| `frontend` | Next.js site (standalone build) | 3000 |
| `backend` | Express + Prisma API | 4000 |
| `postgres` | PostgreSQL 16 (its own database, separate from Neon) | – |
| `mosquitto` | MQTT broker (password protected) | 1883 |
| `worker` | Listens to MQTT events (`backend/src/worker.js`) | – |
| `migrate` | One-shot job: `prisma db push`, then exits | – |

## What MQTT does here

The API **publishes** an event whenever something happens; anything can **subscribe** without the API knowing. Messages carry ids, statuses and amounts only — never names, emails, phones or addresses.

| Topic | Published when | Payload |
|---|---|---|
| `taraknath/orders/paid` | payment verified | `orderId, status, total, itemCount` |
| `taraknath/orders/status` | admin changes order status | `orderId, status` |
| `taraknath/orders/cancelled` | customer cancels | `orderId, previousStatus, refunded` |
| `taraknath/stock/low` | stock ≤ `LOW_STOCK_THRESHOLD` after a sale | `productId, sku, name, stock, threshold` |

Publishing is **optional and best-effort**: if `MQTT_URL` isn't set (Vercel/Render, local dev) it silently does nothing, and a broker outage never fails an order or payment. To add a real consumer (Slack/WhatsApp alert, warehouse display), add a handler in `backend/src/worker.js`.

---

## A. Docker Compose (start here)

Needs Docker Desktop running. From the project root (the folder containing `frontend` and `backend`):

```powershell
Copy-Item .env.example .env        # then open .env and fill it in
docker compose up --build
```

First build takes a few minutes. When it settles:

- Site: http://localhost:3000  ·  API: http://localhost:4000/api/health
- Load the product catalogue **once**, on this fresh database: `docker compose exec backend node prisma/seed.js`
  (it upserts by slug — don't run it on a database where you've edited products in the admin panel)
- Watch events arrive: `docker compose logs -f worker`, then place a test order
- Or use MQTT Explorer → `localhost:1883`, user/password from `.env`, subscribe to `taraknath/#`

Handy: `docker compose down` (stop, keep data) · `docker compose down -v` (stop **and delete** the local database).

**Important — `.env` holds secrets.** Make sure git ignores it:

```powershell
Add-Content .gitignore "`n.env`nk8s/secrets.env"
```

Changing any `NEXT_PUBLIC_*` value (API URL, Firebase keys…) needs `docker compose build frontend` — those are baked into the browser code at build time.

## B. Kubernetes (local, with kind)

Needs [kind](https://kind.sigs.k8s.io/) and `kubectl`. Reuses the images Compose builds.

```powershell
docker compose build                                   # builds the 3 images (uses .env)
kind create cluster --name taraknath
kind load docker-image taraknath-backend:local taraknath-frontend:local taraknath-migrate:local --name taraknath

Copy-Item k8s\secrets.env.example k8s\secrets.env      # edit: passwords, keys (no quotes)
kubectl delete job db-push -n taraknath --ignore-not-found
kubectl apply -k k8s
kubectl get pods -n taraknath -w                       # wait until Running / db-push Completed
```

Then, in two separate terminals (the browser talks to the API directly, so both are needed):

```powershell
kubectl port-forward -n taraknath svc/frontend 3000:3000
kubectl port-forward -n taraknath svc/backend 4000:4000
```

Open http://localhost:3000. Seed once: `kubectl exec -n taraknath deploy/backend -- node prisma/seed.js`. Events: `kubectl logs -n taraknath deploy/worker -f`.

After a code change: rebuild → `kind load docker-image …` again → `kubectl rollout restart deploy/backend deploy/frontend deploy/worker -n taraknath`.

Using Neon instead of the in-cluster PostgreSQL: delete `postgres.yaml` from `k8s/kustomization.yaml` and put your Neon URL in `DATABASE_URL` in `secrets.env`.

## Things to know

- **Not built here.** The sandbox I work in has no Docker daemon, so I could not build the images or start the stack. What I did verify: all 168 backend tests pass (including real MQTT round-trips against an in-process broker); the frontend builds in the exact Docker mode with **no backend reachable** and the resulting standalone server boots and serves pages; `docker compose config` parses; all 16 Kubernetes objects pass strict Kubernetes 1.30 schema validation. If a build step fails on your machine, send me the output.
- **Two API addresses.** The browser uses `NEXT_PUBLIC_API_URL` (`localhost:4000`); the Next server inside Docker uses the new `INTERNAL_API_URL` (`http://backend:4000`). Unset (Vercel) it behaves as before.
- **Keep the backend at 1 replica.** The login and order-tracking rate limiters count in memory per process; N replicas would allow N× the attempts. The worker must also stay at 1 (fixed MQTT client id).
- **Local database ≠ Neon.** The Docker PostgreSQL starts empty; your live data stays where it is.
- **`prisma db push`** only creates/alters; it stops rather than drop data. The scripts never use `--force-reset` or `--accept-data-loss`.
- **Not production-grade yet:** no TLS on MQTT or the site, the broker has one shared login, no Razorpay webhook, no backups for the in-cluster PostgreSQL. Fine for learning and demos; tell me if you want a real deployment (managed DB, TLS ingress, CI/CD pipeline).
