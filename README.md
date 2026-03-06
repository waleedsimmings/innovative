# Innovative Backend

A secure, production-grade backend system built with TypeScript, Express, PostgreSQL, and Domain-Driven Design (DDD). Features an AI Chat module with quota management and a Subscription Bundle module with billing simulation.

---

## Architecture Decisions

### Clean Architecture (DDD-Style)

The codebase follows strict layer separation to ensure business logic remains framework-independent:

```
src/
├── config/                          # Environment-based configuration
├── infrastructure/
│   ├── auth/                        # Auth0 OIDC token verification (jose)
│   └── database/
│       ├── connection.ts            # Knex/PostgreSQL connection management
│       ├── migrations/              # Schema migrations
│       └── userSync.ts              # User provisioning from external auth
├── modules/
│   ├── chat/                        # AI Chat module
│   │   ├── controllers/             # HTTP handlers (Express-dependent)
│   │   ├── domain/
│   │   │   ├── entities/            # ChatMessage, MonthlyUsage (pure domain)
│   │   │   ├── policies/            # QuotaPolicy (pure business rules)
│   │   │   └── services/            # ChatService, MockOpenAIService
│   │   └── repositories/            # Data access layer
│   └── subscriptions/               # Subscription Bundle module
│       ├── controllers/
│       ├── domain/
│       │   ├── entities/            # SubscriptionBundle, Payment
│       │   ├── policies/            # SubscriptionPolicy
│       │   └── services/            # SubscriptionService
│       └── repositories/
├── routes/                          # Route wiring
├── shared/
│   ├── errors/                      # Typed error hierarchy
│   ├── logging/                     # Winston structured logging
│   ├── middleware/                   # Auth, signing, validation, rate limiting, security
│   └── types/                       # Shared enums, interfaces, constants
└── server.ts                        # Bootstrap with graceful shutdown
```

**Key principles:**
- **Domain entities and policies have zero framework imports** — they are pure TypeScript classes with validation logic.
- **Repositories** abstract database access and accept optional Knex transactions for atomic operations.
- **Controllers** are thin adapters that delegate to domain services and format HTTP responses.
- **Modules are independent** — `chat/` and `subscriptions/` are self-contained, sharing only through defined interfaces.

### Database Design

PostgreSQL with Knex migrations. Five tables:
- `users` — synced from external auth provider, role-based (user/admin)
- `chat_messages` — stores question, answer, token usage, timestamp
- `monthly_usage` — tracks free quota per user per calendar month (unique on user_id + month)
- `subscription_bundles` — tier, billing cycle, usage counters, status
- `payment_history` — payment records with success/failure tracking

### Quota Management

1. Each user gets **3 free messages per calendar month**, tracked in `monthly_usage` (resets automatically via month-based records).
2. After free quota is exhausted, an **active subscription bundle** is required.
3. The system finds the bundle with remaining quota (enterprise/unlimited preferred, then latest with quota).
4. **Quota deduction is atomic**: uses PostgreSQL serializable transactions with `FOR UPDATE` row locking to prevent race conditions under concurrent requests.

---

## Security Model

### Authentication

- **External provider only** — Auth0 (OIDC/OAuth2). No custom auth implementation.
- Token verification via `jose` library against Auth0's JWKS endpoint.
- **Validates**: issuer, audience, expiry, and subject claim.
- Users are automatically provisioned in the local database on first authentication.

### Beyond Token-Only Access

Possession of an access token alone is **not sufficient** to access APIs. Every authenticated request must also include:

- **`X-Timestamp`** — Unix timestamp (ms) of when the request was made
- **`X-Signature`** — HMAC-SHA256 signature of `method + path + timestamp + body` using a shared secret

This provides:
- **Replay protection** — timestamps older than 5 minutes are rejected
- **Request integrity** — tampered payloads fail signature verification
- **Timing-safe comparison** — prevents timing attacks on signature validation

### Authorization

- **Role-based access control (RBAC)**: `user` and `admin` roles
- Enforced at **two levels**:
  - **Controller/route level** — `authorize(UserRole.ADMIN)` middleware on admin endpoints
  - **Domain policy level** — `SubscriptionPolicy.canCancel()`, `.canModify()` check ownership; `QuotaPolicy` enforces per-user rules

### HTTP Security

| Protection | Implementation |
|---|---|
| Security headers | Helmet (CSP, HSTS, X-Frame-Options, noSniff, XSS filter, referrer policy) |
| CORS | Restricted to single origin, specific methods and headers |
| Request size limits | 10KB max for JSON and URL-encoded bodies |
| Content-type validation | Rejects non-`application/json` on POST/PUT/PATCH |
| Request timeout | 30-second global timeout |

### Rate Limiting

| Endpoint Type | Limit | Window |
|---|---|---|
| Global | 100 requests | 15 minutes |
| Authentication | 20 requests | 15 minutes |
| Chat | 30 requests | 1 minute |
| Subscriptions | 20 requests | 1 minute |

Rate limiting uses per-user keys when authenticated, per-IP otherwise.

### Input Validation & Sanitization

- **Zod schemas** with `.strict()` mode — rejects unknown/extra fields (prevents mass assignment)
- **XSS sanitization** via the `xss` library on all string inputs
- **SQL injection prevention** via Knex parameterized queries
- Structured validation error responses with field-level details

---

## Setup Instructions

### Prerequisites

- **Node.js** >= 18
- **PostgreSQL** >= 14
- **npm** >= 9

### 1. Clone and Install

```bash
git clone <repo-url>
cd innovative
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=innovative
DB_USER=postgres
DB_PASSWORD=your-password

# Auth0 (get from your Auth0 dashboard)
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_AUDIENCE=https://api.innovative.com
AUTH0_CLIENT_ID=your-client-id

# Request Signing
REQUEST_SIGNING_SECRET=generate-a-strong-256-bit-secret

# CORS
CORS_ORIGIN=http://localhost:3001
```

### 3. Create Database

```bash
createdb innovative
createdb innovative_test  # for tests
```

### 4. Run Migrations

```bash
npm run migrate
```

### 5. Start Development Server

```bash
npm run dev
```

The server starts on `http://localhost:3000`.

### 6. Run Tests

```bash
# All tests
npm test

# Unit tests only
npm run test:unit

# Integration tests only
npm run test:integration
```

### 7. Lint and Format

```bash
npm run lint        # Check for lint errors
npm run lint:fix    # Auto-fix lint errors
npm run format      # Format with Prettier
```

### 8. Build for Production

```bash
npm run build
npm start
```

---

## API Endpoints

All endpoints (except `/health`) require authentication and request signing.

### Health & Metrics
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/health` | No | Health check |
| GET | `/api/v1/metrics` | Admin | System metrics |

### Chat Module
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/chat/ask` | User | Send a question |
| GET | `/api/v1/chat/history` | User | Get chat history (paginated) |
| GET | `/api/v1/chat/quota` | User | Get quota status |
| GET | `/api/v1/chat/admin/users/:userId/history` | Admin | Get any user's history |

### Subscription Module
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/subscriptions` | User | Create subscription |
| GET | `/api/v1/subscriptions` | User | List own subscriptions |
| GET | `/api/v1/subscriptions/:id` | User | Get subscription details |
| POST | `/api/v1/subscriptions/:id/cancel` | User | Cancel subscription |
| PATCH | `/api/v1/subscriptions/:id/auto-renew` | User | Toggle auto-renew |
| GET | `/api/v1/subscriptions/:id/payments` | User | Payment history |
| POST | `/api/v1/subscriptions/admin/process-renewals` | Admin | Trigger renewal processing |
| GET | `/api/v1/subscriptions/admin/metrics` | Admin | Subscription analytics |

---

## Testing Strategy

### Unit Tests (6 suites)
- **ChatMessage** — entity validation (empty question/answer, negative tokens, serialization)
- **MonthlyUsage** — free quota tracking, increment, month calculation
- **QuotaPolicy** — free quota, subscription fallback, enterprise preference, exhaustion
- **MockOpenAIService** — response generation, token calculation, latency simulation
- **SubscriptionBundle** — creation, validation, lifecycle (cancel, deactivate), pricing, date calculation
- **SubscriptionPolicy** — creation limits, ownership checks, renewal eligibility, payment simulation

### Integration Tests (3 suites)
- **Authentication** — missing auth, malformed tokens, expired tokens, wrong issuer, valid auth, request signing (missing headers, stale timestamps, tampered signatures)
- **Security Middleware** — HTTP headers, content-type validation, request size limits, input validation, XSS sanitization, mass assignment prevention, structured errors
- **Rate Limiting** — rate limit headers, enforcement thresholds, different limits per endpoint type, structured error responses

Authentication is **mocked but not bypassed** — the mock middleware validates token format, issuer, audience, and expiry against test values.
