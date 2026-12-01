# SHIELD — Complete Interview & System Architecture Guide

> **Secure Hub for Intelligence, Encryption, Logistics & Defense**
> *An anonymous-first, privacy-preserving B2B cybersecurity procurement marketplace with end-to-end encrypted deal rooms, AI semantic vendor matching, and verifiable trust scoring.*

---

## Table of Contents

1. [Elevator Pitch & Project Overview](#1-elevator-pitch--project-overview)
2. [Problem Statement & Why SHIELD?](#2-problem-statement--why-shield)
3. [Existing Systems vs. SHIELD](#3-existing-systems-vs-shield)
4. [Tech Stack Overview](#4-tech-stack-overview)
5. [Architectural Trade-offs: Why This Tech Stack?](#5-architectural-trade-offs-why-this-tech-stack)
6. [High-Level System Architecture](#6-high-level-system-architecture)
7. [Polyglot Persistence: Why Two Databases?](#7-polyglot-persistence-why-two-databases)
8. [Database Design & Data Modeling](#8-database-design--data-modeling)
   - [PostgreSQL Schema (12 Tables)](#postgresql-schema-12-tables)
   - [MongoDB Schema (4 Collections)](#mongodb-schema-4-collections)
9. [AI Semantic Matching Engine (Explained from First Principles)](#9-ai-semantic-matching-engine-explained-from-first-principles)
   - [Core Concepts from Scratch](#core-concepts-from-scratch)
   - [Two-Stage Matching Pipeline & Scoring Formula](#two-stage-matching-pipeline--scoring-formula)
   - [Why Local Embeddings Instead of External LLM API Calls?](#why-local-embeddings-instead-of-external-llm-api-calls)
10. [Authentication, Authorization & Zero-Knowledge E2EE](#10-authentication-authorization--zero-knowledge-e2ee)
11. [Access Roles & Permission Matrix](#11-access-roles--permission-matrix)
12. [Email & Real-Time Notification Service](#12-email--real-time-notification-service)
13. [Testing & Verification Strategy](#13-testing--verification-strategy)
14. [Engineering Challenges & How They Were Solved](#14-engineering-challenges--how-they-were-solved)
15. [Future Optimizations & Production Roadmap](#15-future-optimizations--production-roadmap)

---

## 1. Elevator Pitch & Project Overview

**30-Second Interview Summary:**

> *"SHIELD is a B2B cybersecurity procurement marketplace where enterprises (Buyers) and security firms or penetration testers (Vendors) discover each other, negotiate scope, and collaborate under **pseudonymous aliases** like `Buyer-7421` and `Vendor-9034` until both sides explicitly consent to reveal their real identities. Under the hood, it combines **FastAPI** and **React + TypeScript**, uses **polyglot persistence** (**PostgreSQL** for ACID deals, trust scores, and audit trails + **MongoDB** for variable-schema security requirements and proposals), runs a **local two-stage AI semantic matching engine** (`all-MiniLM-L6-v2` + `scikit-learn`) so confidential RFPs never leave our server, and secures deal negotiations with **client-side TweetNaCl (Curve25519 + XSalsa20-Poly1305) end-to-end encryption** over **Socket.IO**."*

### Key Capabilities Implemented

- **Pseudonymous Identity Lifecycle**: Strictly validated aliases (`Buyer-*`, `Vendor-*`) used across requirements, matching, proposals, reviews, and public directory profiles—backed by **dual-consent identity reveal** only after deal engagement.
- **Two-Stage Hybrid AI Matching**: Combines deterministic **Jaccard skill/compliance overlap**, **budget overlap**, **trust score**, and **dense 384-dimensional neural semantic similarity** via `all-MiniLM-L6-v2`.
- **Full Deal State Machine**: End-to-end workflow from `POSTED` / `MATCHED` → `NEGOTIATING` → `CONTRACTED` → `IN_PROGRESS` → `REVIEW` → `CLOSED` (with `CANCELLED`, `DISPUTED`, and moderator `RESOLVED` paths) plus immutable `deal_events` audit history.
- **Zero-Knowledge Deal Room Chat**: Browser-generated **Curve25519** keypairs; messages are encrypted on the client with **TweetNaCl** (`nacl.box`) before hitting FastAPI or Socket.IO, so the server only stores ciphertext.
- **Dual-Signal Trust & Certification Scoring**: Displays both the **`0–100` Platform Trust Score** (in-app deals, reviews, cert approvals, dispute history) and **`0–100` Certification Verification Score** (averaged across moderator-reviewed credentials like SOC 2, ISO 27001, CREST, OSCP, HIPAA, PCI-DSS) **side by side** to buyers—helping brand-new vendors with zero prior deals stand out via verified credentials.
- **Three-Role Governance**: Dedicated dashboards and API isolation for `buyer`, `vendor`, and `moderator` users.

---

## 2. Problem Statement & Why SHIELD?

### The Real-World Problem

When an organization needs penetration testing, red-teaming, SOC 2 readiness, or ransomware incident response, posting a public Request for Proposal (RFP) creates an immediate **information-leakage paradox**:

1. **Disclosing vulnerabilities publicly invites attacks**: Saying *"Acme FinTech needs Kubernetes + AWS IAM penetration testing before our Series B audit"* signals specific target infrastructure and security gaps to adversaries and competitors.
2. **Pricing & bias distortion**: Known enterprise brand names inflate vendor quotes, while smaller boutique firms suffer brand-name bias despite holding strong technical certifications.
3. **Unvetted security claims**: On generic freelance sites, anyone can type *"ISO 27001 / OSCP expert"* into a bio with zero certification verification or immutable deal-history accountability.
4. **Plaintext RFP leaks to third-party APIs**: Sending sensitive architecture descriptions and compliance gaps to external SaaS/LLM APIs introduces third-party data-residency and NDA risks.

### Why This Problem Statement?

Cybersecurity procurement sits at the intersection of **distributed systems**, **applied cryptography**, **NLP/vector retrieval**, and **complex workflow state machines**. It naturally requires solving real architectural problems—not just CRUD forms:
- Dual-database data modeling (strict financial/relational invariants vs. evolving technical schemas)
- Client-side E2EE key exchange inside an ephemeral/browser web app
- Privacy-preserving local ML ranking instead of naive keyword SQL `LIKE` queries
- Multi-party trust scoring, audit logging, and moderator dispute resolution

---

## 3. Existing Systems vs. SHIELD

| Platform Category | Examples | How They Work | What They Miss (Solved by SHIELD) |
| :--- | :--- | :--- | :--- |
| **Generic Freelance Marketplaces** | Upwork, Fiverr | Public profiles, company names exposed early, generic keyword search, plaintext server-side chat | No structural anonymity before engagement, no compliance/cert verification gate, no E2EE deal rooms |
| **Crowdsourced Bug Bounty** | HackerOne, Bugcrowd | Continuous per-vulnerability payouts for public/private bug programs | Built for per-bug triage—not scoped B2B SOW procurement (audits, SOC 2 prep, architecture reviews) |
| **B2B Directories & RFPs** | Clutch, Gartner, G2 | Static marketing directories + email/PDF back-and-forth outside the platform | Zero automated semantic RFP matching, unverified claims, slow offline negotiation |
| **SHIELD** | *This System* | Pseudonymous alias marketplace + local ML matching + verified cert trust score + TweetNaCl E2EE chat + dual-consent reveal | **Enterprise identity stays hidden until mutual consent, RFPs stay off third-party LLM APIs, and every trust delta & state change is audited** |

---

## 4. Tech Stack Overview

### Backend (`apps/api`)

| Layer | Technology | Exact Package / Version | Role in SHIELD |
| :--- | :--- | :--- | :--- |
| **Web Framework** | FastAPI | `fastapi==0.115.0` | High-performance async REST API, OpenAPI docs, Pydantic validation, DI & background tasks |
| **ASGI Server** | Uvicorn (Standard) | `uvicorn[standard]==0.32.0` | Runs combined FastAPI + Socket.IO ASGI application |
| **Relational ORM & Migrations** | SQLAlchemy + Alembic | `sqlalchemy==2.0.36`, `alembic==1.14.0` | Models & queries for 12 PostgreSQL tables (users, deals, messages, trust, certs, audit logs) |
| **PostgreSQL Drivers** | psycopg2 + asyncpg | `psycopg2-binary==2.9.10`, `asyncpg==0.30.0` | Sync & async database connectivity to PostgreSQL |
| **Document DB Driver** | Motor (+ PyMongo / Mongomock fallback) | `motor==3.6.0`, `mongomock==4.3.0` | Async MongoDB driver for requirements, vendor profiles, proposals, and TTL match cache |
| **Validation & Config** | Pydantic v2 + Settings | `pydantic==2.10.0`, `pydantic-settings==2.6.0` | Strict request/response schemas and typed `.env` configuration |
| **Auth & Security** | Python-JOSE + bcrypt | `python-jose[cryptography]==3.3.0`, `bcrypt==4.2.1` | HS256 JWT tokens in `HttpOnly` cookies + salted bcrypt (12 rounds) password hashing |
| **Real-Time Transport** | Python-SocketIO + EngineIO | `python-socketio==5.11.4`, `python-engineio==4.10.1` | WebSocket rooms for real-time E2EE chat (`deal-{id}`) and alerts (`notifications-{alias}`) |
| **AI / ML Engine** | Sentence-Transformers + scikit-learn | `sentence-transformers==3.3.0`, `scikit-learn==1.5.2` | Local 384-dim `all-MiniLM-L6-v2` embeddings + cosine similarity vendor ranking |
| **Email Delivery** | Python `smtplib` + MIME | Stdlib (`smtp.gmail.com:587` TLS) | Transactional emails via FastAPI `BackgroundTasks` with dev console fallback |
| **Background Scheduling** | APScheduler | `apscheduler==3.10.4` | Available for scheduled maintenance / periodic background jobs |

### Frontend (`apps/web-vite`)

| Layer | Technology | Exact Package / Version | Role in SHIELD |
| :--- | :--- | :--- | :--- |
| **UI Library** | React | `react@^19.2.7`, `react-dom@^19.2.7` | Component-based SPA across Buyer, Vendor, Moderator, and Public views |
| **Build Tool** | Vite | `vite@^8.1.1` | Sub-second HMR dev server, `/api` & `/socket.io` proxy, production bundling |
| **Language** | TypeScript | `typescript@~6.0.2` | Compile-time type safety across API contracts, forms, and crypto payloads |
| **Routing** | React Router DOM | `react-router-dom@^7.18.1` | Role-guarded client routing (`/buyer/*`, `/vendor/*`, `/moderator/*`, `/deals/:id`) |
| **Server State & Caching** | TanStack React Query | `@tanstack/react-query@^5.101.2` | Query caching, automatic refetching, and mutations (`use-api.ts`) |
| **HTTP Client** | Axios | `axios@^1.18.1` | Cookie-authenticated API client (`withCredentials: true`) |
| **Client-Side E2EE** | TweetNaCl + Base64 Util | `tweetnacl@^1.0.3`, `tweetnacl-util@^0.15.1` | Browser-side Curve25519 keygen & XSalsa20-Poly1305 encryption (`nacl.box`) |
| **Real-Time Client** | Socket.IO Client | `socket.io-client@^4.8.3` | Live chat message delivery, typing indicators, and notification bell updates |
| **Forms & Validation** | React Hook Form + Zod | `react-hook-form@^7.72.1`, `zod@^4.3.6` | Schema-validated signup, requirement, proposal, and cert submission forms |
| **Styling & Primitives** | Tailwind CSS + Base UI + Lucide | `tailwindcss@^3.4.19`, `@base-ui/react@^1.3.0`, `lucide-react@^1.7.0` | Dark/light themed responsive UI components and icons |
| **Linter** | Oxlint | `oxlint@^1.71.0` | Ultra-fast Rust-based static analysis and lint verification |

---

## 5. Architectural Trade-offs: Why This Tech Stack?

> [!TIP]
> Interviewers love **"Why X instead of Y?"** questions. Here are concise, defensible answers grounded directly in how SHIELD is built.

### 1. Why FastAPI instead of Express.js / Django?

| Dimension | FastAPI (Chosen) | Express.js | Django / DRF |
| :--- | :--- | :--- | :--- |
| **ML Ecosystem Integration** | Native Python — runs `sentence-transformers`, `PyTorch`, `numpy`, and `scikit-learn` directly **in-process** with zero IPC/microservice overhead | Would require spawning a separate Python sidecar/HTTP service for `all-MiniLM-L6-v2` | Runs in Python, but heavy sync-first ORM & boilerplate for lightweight microservice-style APIs |
| **Async + Background Tasks** | Native `async/await` for non-blocking Motor MongoDB queries & Socket.IO + built-in `BackgroundTasks` for emails | Async via callbacks/Promises, no built-in DI/Pydantic schema layer | Async support is newer and historically awkward with DRF |
| **Contract Safety** | Pydantic v2 enforces runtime validation & generates `/docs` OpenAPI schema automatically | Requires manual Zod/Joi wiring on every route | DRF serializers are verbose compared to Pydantic |

### 2. Why React + Vite + TypeScript instead of Next.js or Plain JS?

- **Why React + Vite over Next.js**: SHIELD is a **highly interactive, authenticated, WebSocket-driven dashboard application** with client-side TweetNaCl cryptography (`localStorage` keypairs, live Socket.IO subscriptions, role-based workspaces). Next.js SSR adds hydration mismatches around browser-only crypto (`window.crypto` / `localStorage`) and extra BFF complexity when FastAPI already owns auth, cookies, and business logic. Vite builds static assets cleanly and proxies `/api` + `/socket.io` directly to FastAPI in dev.
- **Why TypeScript over Plain JavaScript**: SHIELD passes complex nested payloads across 3 roles, 9+ deal states, encrypted message envelopes (`c`, `n` base64 JSON), and MongoDB requirement objects. TypeScript catches contract drift before runtime.

### 3. Why Client-Side TweetNaCl (`nacl.box`) instead of Server-Side AES / TLS-only?

- **TLS-only / Server-Side Encryption** protects data *in transit* or *at rest on disk*, but the **application server and database admins still read plaintext messages**.
- **TweetNaCl (`Curve25519` + `XSalsa20-Poly1305`)** is small, audited, zero-dependency, and computes a shared secret from `(mySecretKey, peerPublicKey)` purely inside the browser. Even if the PostgreSQL `messages` table or FastAPI memory is compromised, chat content remains ciphertext (`{"c": "...", "n": "..."}`).

### 4. Why Socket.IO instead of HTTP Polling or Raw WebSockets?

- **HTTP Polling** adds database load and noticeable chat latency.
- **Raw WebSockets** lack automatic reconnection, fallback transports, and logical **room multiplexing**.
- **Socket.IO** (`python-socketio` mounted as ASGI alongside FastAPI) gives out-of-the-box named rooms—specifically `deal-{deal_id}` for chat/typing and `notifications-{alias}` for live bell updates—with clean automatic reconnects.

### 5. Why TanStack Query + Tailwind CSS?

- **TanStack Query** prevents duplicate fetches across buyer/vendor/moderator tabs, manages loading/error states consistently, and invalidates cached queries cleanly after mutations (like accepting a proposal or advancing a deal).
- **Tailwind CSS** accelerates consistent UI styling across 20+ dashboard pages with CSS variable theming for light/dark modes.

---

## 6. High-Level System Architecture

### Component Architecture Diagram

```mermaid
flowchart LR
    subgraph Client["Browser Client (React 19 + Vite + TypeScript)"]
        UI["Role Dashboards (Buyer / Vendor / Moderator)"]
        RQ["TanStack Query + Axios (shield_token HttpOnly Cookie)"]
        SIO_C["Socket.IO Client"]
        NACL["TweetNaCl E2EE (Curve25519 + XSalsa20-Poly1305)"]
        UI --> RQ
        UI --> NACL
        NACL --> RQ
        SIO_C --> UI
    end

    subgraph Backend["FastAPI + Python-SocketIO ASGI Server (Port 8000)"]
        AUTH["Auth & RBAC Middleware (JWT HS256 + bcrypt)"]
        ROUTERS["REST Routers (/api/auth, /buyer, /vendor, /matching, /deals, /moderator, /marketplace, /notifications)"]
        SIO_S["Socket.IO Server (Rooms: deal-ID, notifications-ALIAS)"]
        ML["AI Semantic Matching Engine (all-MiniLM-L6-v2 + scikit-learn)"]
        TRUST["Trust & Reputation Engine"]
        BG["FastAPI BackgroundTasks (SMTP Mailer)"]

        AUTH --> ROUTERS
        ROUTERS --> ML
        ROUTERS --> TRUST
        ROUTERS --> BG
        ROUTERS --> SIO_S
    end

    subgraph Data["Polyglot Data & External Services"]
        PG[("PostgreSQL (12 ACID Tables: users, deals, messages, chat_keys, certs, reviews, audit)")]
        MG[("MongoDB / Motor (4 Collections: buyer_requirements, vendor_profiles, proposals, match_cache)")]
        SMTP["Gmail SMTP (smtp.gmail.com:587 TLS) / Dev Console Fallback"]
    end

    RQ -->|"REST JSON + Cookies (/api/*)"| AUTH
    SIO_C <-->|"WebSocket Events (/socket.io)"| SIO_S
    ROUTERS --> PG
    TRUST --> PG
    ML --> MG
    ROUTERS --> MG
    BG -->|"Async Email Dispatch"| SMTP
```

### End-to-End Flow: Anonymous Discovery → E2EE Deal → Dual-Consent Reveal

```mermaid
sequenceDiagram
    actor B as Buyer (Buyer-XXXX)
    participant API as FastAPI + Matching Engine
    participant MG as MongoDB
    participant PG as PostgreSQL
    actor V as Vendor (Vendor-YYYY)

    B->>API: 1. Post requirement (scope, compliance, budget)
    API->>MG: Save to buyer_requirements
    B->>API: 2. Request AI matches (/api/matching/req_id)
    API->>MG: Fetch active vendor_profiles or match_cache
    API->>API: Stage 1 (Jaccard + Budget + Trust) then Stage 2 (MiniLM Cosine)
    API-->>B: Top 10 ranked pseudonymous vendors
    V->>API: 3. Submit proposal for requirement
    API->>MG: Insert into proposals (status=pending)
    API->>PG: Create notification + SMTP email to Buyer
    B->>API: 4. Accept proposal
    API->>PG: Create deal (status=MATCHED) + deal_event
    B->>PG: 5. Upload Curve25519 public_key to chat_keys
    V->>PG: Upload Curve25519 public_key to chat_keys
    B->>API: 6. Send TweetNaCl ciphertext (REST + Socket.IO deal-ID room)
    API->>PG: Store encrypted_content in messages
    V->>V: Decrypt locally with Vendor private key + Buyer public key
    Note over B,V: Negotiation & delivery move deal from CONTRACTED to CLOSED
    B->>API: 7. Consent to identity reveal
    V->>API: 8. Consent to identity reveal
    API->>PG: Set identity_revealed=true + email real identities to both parties
```

### Deal Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> POSTED: Buyer creates RFP
    POSTED --> MATCHED: AI match / proposal accepted
    MATCHED --> NEGOTIATING: Price & scope discussion in E2EE room
    NEGOTIATING --> CONTRACTED: Terms & price agreed
    CONTRACTED --> IN_PROGRESS: Vendor starts engagement
    IN_PROGRESS --> REVIEW: Vendor submits deliverables
    REVIEW --> CLOSED: Buyer accepts & closes deal
    NEGOTIATING --> CANCELLED: Mutually cancelled
    IN_PROGRESS --> DISPUTED: Escalated to Moderator
    REVIEW --> DISPUTED: Escalated to Moderator
    DISPUTED --> RESOLVED: Moderator adjudicates + trust delta
```

---

## 7. Polyglot Persistence: Why Two Databases?

A common interview question is: *"Why use **both** PostgreSQL and MongoDB instead of putting everything in one database?"*

### Comparison & Boundary Decisions

| Data Characteristic | Why **PostgreSQL** Fits Better | Why **MongoDB** Fits Better |
| :--- | :--- | :--- |
| **Schema Volatility** | Deals, users, trust deltas, reviews, and public chat keys have **fixed, rigid schemas** that rarely change | Security RFPs and vendor capabilities vary wildly (`compliance_needs[]`, `tech_stack[]`, `tools_used[]`, `sample_work[]`, custom methodologies) |
| **Integrity & Transactions** | Needs **ACID transactions**, **Foreign Keys** (`deals.buyer_alias -> users.alias`), **Composite Keys** (`chat_keys(deal_id, alias)`), and **Unique Constraints** (`(deal_id, reviewer_role)`) | Stores self-contained, rich JSON documents fetched in a single document read without 5-table joins |
| **Immutability & Auditing** | Financial pricing history, `deal_events`, `trust_events`, `moderator_actions`, and `audit_logs` require strict relational lineage | `match_cache` benefits from native **MongoDB TTL indexes** (`expireAfterSeconds=86400`) for zero-cron automatic cache expiry |

> [!IMPORTANT]
> **Why not put everything in PostgreSQL JSONB?**
> You *could* store requirements in PostgreSQL `JSONB`, and in a single-DB constraint that's a valid alternative. However, keeping marketplace discovery documents in MongoDB allows frictionless schema evolution for cybersecurity domains (cloud vs. hardware vs. compliance audits), native nested-object querying/arrays, and built-in **TTL index expiration** on `match_cache`—while keeping PostgreSQL completely clean, normalized, and strictly relational for identity, deals, E2EE keys, and audit compliance.
>
> **Why not put everything in MongoDB?**
> Because deals, dual-consent state transitions, 1-review-per-role-per-deal guarantees, trust-score arithmetic, and immutable compliance audit trails rely heavily on relational joins, foreign-key referential integrity, and atomic multi-table updates.

---

## 8. Database Design & Data Modeling

### Entity-Relationship Overview (PostgreSQL + Logical Cross-DB Links)

```mermaid
erDiagram
    USERS ||--o{ DEALS : "buyer_alias / vendor_alias"
    USERS ||--o| ALIAS_DIRECTORY : "public directory projection"
    USERS ||--o{ CERTIFICATIONS : "vendor_alias / reviewed_by"
    USERS ||--o{ TRUST_EVENTS : "alias"
    USERS ||--o{ NOTIFICATIONS : "recipient_alias"
    USERS ||--o{ AUDIT_LOGS : "actor_alias"
    USERS ||--o{ MODERATOR_ACTIONS : "moderator_alias"
    DEALS ||--o{ DEAL_EVENTS : "deal_id"
    DEALS ||--o{ MESSAGES : "deal_id"
    DEALS ||--o{ CHAT_KEYS : "deal_id (composite PK)"
    DEALS ||--o{ REVIEWS : "deal_id (unique per role)"
    USERS ||--o{ MESSAGES : "sender_alias"
    USERS ||--o{ REVIEWS : "reviewer_alias / reviewee_alias"

    USERS {
        string id PK
        string email UK
        string alias UK
        string role
        float trust_score
    }
    DEALS {
        string id PK
        string buyer_alias FK
        string vendor_alias FK
        string requirement_id "MongoDB ObjectId ref"
        string status
        float agreed_price
        boolean identity_revealed
    }
    CHAT_KEYS {
        string deal_id PK,FK
        string alias PK,FK
        text public_key
    }
    REVIEWS {
        string id PK
        string deal_id FK
        string reviewer_alias FK
        string reviewee_alias FK
        string reviewer_role
        int rating
    }
```

---

### PostgreSQL Schema (12 Tables)

Defined in [`apps/api/app/models/models.py`](apps/api/app/models/models.py).

| # | Table Name | Primary Key (PK) | Foreign Keys (FK) & Indexes | Purpose in SHIELD |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **`users`** | `id` (UUID String) | Unique Indexes on `email`, `alias`; `email_verified`, `role` | Core account credentials (`password_hash`), role (`buyer`\|`vendor`\|`moderator`), verification tokens, trust score, and directional buyer/vendor rating averages |
| 2 | **`alias_directory`** | `alias` (String) | — | Fast public-directory projection storing pseudonymous reputation (`trust_score`, `cert_badges[]`, `skills[]`, `completed_deals`, `response_rate`, ratings) without exposing PII from `users` |
| 3 | **`deals`** | `id` (UUID String) | `buyer_alias -> users.alias`, `vendor_alias -> users.alias`; `requirement_id` (refs MongoDB `buyer_requirements._id`) | Tracks contract lifecycle (`POSTED`, `MATCHED`, `NEGOTIATING`, `CONTRACTED`, `IN_PROGRESS`, `REVIEW`, `CLOSED`, `CANCELLED`, `DISPUTED`, `RESOLVED`), negotiated price history, and dual-consent reveal flags |
| 4 | **`deal_events`** | `id` (UUID String) | `deal_id -> deals.id` | Append-only timeline of every deal action (`event_type`, `from_status`, `to_status`, `actor_alias`, `note`, JSON `metadata`) |
| 5 | **`messages`** | `id` (UUID String) | `deal_id -> deals.id`, `sender_alias -> users.alias` | Stores client-encrypted E2EE payloads (`encrypted_content` JSON `{c, n}`), `message_type` (`text`\|`system`), `file_url`, and `read_at` |
| 6 | **`chat_keys`** | **Composite PK:** `(deal_id, alias)` | `deal_id -> deals.id`, `alias -> users.alias` | Public Curve25519 key registry per participant per deal so peers can compute TweetNaCl shared keys locally |
| 7 | **`certifications`** | `id` (UUID String) | `vendor_alias -> users.alias`, `reviewed_by -> users.alias` | Vendor security credential uploads (`SOC2`, `ISO27001`, `CREST`, `OSCP`, `HIPAA`, `PCIDSS`, `OTHER`) and moderator approval workflow (`PENDING`\|`APPROVED`\|`REJECTED`) |
| 8 | **`trust_events`** | `id` (UUID String) | `alias -> users.alias` | Ledger of every reputation change (`cert_approved`, `cert_rejected`, `deal_completed`, `deal_cancelled`, `moderator_adjustment`, `review_received`, `dispute_resolution`) and its `score_delta` |
| 9 | **`notifications`** | `id` (UUID String) | `recipient_alias -> users.alias` | Persistent in-app alert inbox (`type`, `content`, `ref_id`, `read`) synchronized with live Socket.IO notifications |
| 10 | **`reviews`** | `id` (UUID String) | `deal_id -> deals.id`, `reviewer_alias -> users.alias`, `reviewee_alias -> users.alias`; **Unique Index** `ix_reviews_deal_role` on `(deal_id, reviewer_role)` | Enforces at most one Buyer review and one Vendor review per closed deal (`rating` 1–5 + `comment`) |
| 11 | **`audit_logs`** | `id` (UUID String) | `actor_alias -> users.alias` | Security & compliance audit log recording sensitive mutations (`action_type`, `target_alias`, `deal_id`, `metadata`, `ip_hash`) |
| 12 | **`moderator_actions`** | `id` (UUID String) | `moderator_alias -> users.alias`; Indexes on `moderator_alias`, `target_id`, `action_type` | Immutable governance accountability trail (`CERT_APPROVED`, `CERT_REJECTED`, `USER_TRUST_ADJUSTED`, `DISPUTE_RESOLVED`) with reason & JSON metadata |

> [!NOTE]
> **Why key foreign relationships by `alias` instead of `users.id`?**
> Using `alias` as the join key across `deals`, `messages`, `reviews`, and `certifications` enforces **pseudonymity by architecture**: backend queries and API DTOs naturally never touch `email` or `id` when rendering dashboards, deal rooms, or public profiles.

---

### MongoDB Schema (4 Collections)

Accessed asynchronously via Motor in [`apps/api/app/mongodb/client.py`](apps/api/app/mongodb/client.py) (with a persistent local `mongomock` fallback when `MONGODB_URI` is empty for zero-friction local/dev runs).

| # | Collection Name | Identifier & Cross-Refs | Document Shape (Key Fields) | Purpose & Indexes |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **`buyer_requirements`** | `_id` (`ObjectId`), `alias` (ref `users.alias`) | `title`, `description`, `service_type[]`, `budget_range {min, max}`, `timeline_weeks`, `compliance_needs[]`, `tech_stack[]`, `engagement_type`, `urgency`, `status` (`open`\|`matched`), `matched_vendor_aliases[]`, `proposal_count`, timestamps | Rich variable-schema buyer RFPs fed into the AI matching engine and public opportunity marketplace |
| 2 | **`vendor_profiles`** | `_id` (`ObjectId`), `alias` (ref `users.alias`) | `service_description`, `categories[]`, `skills[]`, `experience_years`, `compliance_expertise[]`, `tools_used[]`, `rate_range {min, max}`, `sample_work[]`, `is_active`, timestamps | Unstructured vendor capability catalogs indexed by Stage-1 tag sets and Stage-2 neural embeddings |
| 3 | **`proposals`** | `_id` (`ObjectId`), `requirement_id` (ref `buyer_requirements._id`), `buyer_alias`, `vendor_alias` | `cover_note`, `proposed_price`, `proposed_timeline_weeks`, `methodology`, `relevant_experience`, `status` (`pending`\|`accepted`\|`rejected`\|`withdrawn`), timestamps | Detailed vendor bids attached to requirements; accepting one transitions the workflow into PostgreSQL `deals` |
| 4 | **`match_cache`** | `_id` (`ObjectId`), `requirement_id`, `vendor_alias` | `scores {jaccard, semantic, budget, trust_boost, final}`, `computed_at` | Stores expensive neural similarity rankings; indexed with **TTL index** (`expireAfterSeconds=86400`, i.e., 24 hours) for automatic cleanup |

---

## 9. AI Semantic Matching Engine (Explained from First Principles)

Implemented in [`apps/api/app/utils/matching_engine.py`](apps/api/app/utils/matching_engine.py) and [`apps/api/app/routers/matching.py`](apps/api/app/routers/matching.py).

### Core Concepts from Scratch

If an interviewer asks *"Explain how your AI matching engine actually works under the hood"*, walk through these building blocks clearly:

1. **Why Keyword Search Fails**:
   If a buyer writes *"Need cloud red-teaming on AWS IAM and EKS clusters before SOC 2 Type II"*, and a vendor writes *"Offensive adversary simulation for Kubernetes & Amazon Web Services identity governance"*, exact SQL keyword matching scores **0% overlap**, even though they mean nearly the same thing.

2. **What is an Embedding (Vector)?**
   An embedding turns a sentence or paragraph into a fixed-length list of numbers (e.g., `[0.021, -0.148, 0.391, ...]`) where **texts with similar meanings land near each other in geometric space**.

3. **What is `all-MiniLM-L6-v2`?**
   - It is a compact, open-source pretrained Transformer language model (~80 MB, 6 Transformer layers, **Mini** **L**anguage **M**odel) distilled for semantic similarity tasks.
   - It encodes any variable-length requirement or vendor bio into a **384-dimensional dense vector** (`ℝ^384`).
   - It runs locally in **~10–30 ms per encoding on CPU**, with zero GPU requirement.

4. **What is `sentence-transformers`?**
   A Python library built on Hugging Face Transformers + PyTorch that wraps models like `all-MiniLM-L6-v2` so calling `model.encode([text1, text2])` applies tokenization, Transformer attention, mean-pooling, and vector extraction in one clean call.

5. **What is `scikit-learn` doing here?**
   `sklearn.metrics.pairwise.cosine_similarity` computes fast vectorized cosine similarity matrices across NumPy arrays between the 1 requirement vector (`1 × 384`) and all Stage-1 candidate vendor vectors (`N × 384`).

6. **What is Cosine Similarity?**
   Cosine similarity measures the **angle** between two embedding vectors $\mathbf{A}$ and $\mathbf{B}$ rather than their raw length:
   $$\text{cosine\_similarity}(\mathbf{A}, \mathbf{B}) = \frac{\mathbf{A} \cdot \mathbf{B}}{\|\mathbf{A}\| \, \|\mathbf{B}\|}$$
   - `1.0` → pointing in the same semantic direction (very high conceptual match)
   - `0.0` → orthogonal / unrelated
   - Code clamps negative values with `max(0.0, score)` so semantic scores stay in `[0.0, 1.0]`.

7. **What is Jaccard Similarity?**
   Jaccard measures **exact set overlap** on normalized lowercase tags/skills (`skills`, `categories`, `compliance_expertise`, `tools_used` vs. `service_type`, `compliance_needs`, `tech_stack`):
   $$\text{Jaccard}(A, B) = \frac{|A \cap B|}{|A \cup B|}$$
   It anchors the ranking with hard technical & compliance constraints (like `ISO 27001` or `Terraform`) so pure prose similarity cannot override missing mandatory skills.

---

### Two-Stage Matching Pipeline & Scoring Formula

```mermaid
flowchart TD
    REQ["Buyer Requirement (tags + budget + free-text description)"] --> S1
    VP["Active MongoDB vendor_profiles + Postgres trust_score"] --> S1

    subgraph S1["Stage 1: Fast Deterministic Pre-Filter (All Active Vendors)"]
        J["Jaccard Overlap: vendor(skills + categories + compliance + tools) vs req(service_type + compliance + tech_stack)"]
        B["Budget Overlap: 1.0 if min(v_max, r_max) - max(v_min, r_min) > 0 else 0.0"]
        T["Trust Boost: trust_score / 100.0"]
        R1["Preliminary Score = 0.50*Jaccard + 0.25*Budget + 0.25*Trust -> Keep Top 20"]
        J --> R1
        B --> R1
        T --> R1
    end

    S1 -->|"Top 20 Candidates"| S2

    subgraph S2["Stage 2: Neural Semantic Re-Ranking (Top 20 Only)"]
        ENC["Lazy-loaded SentenceTransformer all-MiniLM-L6-v2 (384-dim vectors)"]
        COS["scikit-learn cosine_similarity(req.description, vendor.service_description)"]
        FINAL["Final Score = 0.35*Jaccard + 0.45*Semantic + 0.10*Budget + 0.10*Trust"]
        ENC --> COS --> FINAL
    end

    S2 -->|"Top 10 Ranked Vendors"| OUT["Return MatchBreakdown + Cache in MongoDB match_cache (TTL 24h)"]
```

| Score Component | Weight | Why This Weight? |
| :--- | :---: | :--- |
| **Semantic Similarity (`all-MiniLM-L6-v2`)** | **45%** | Largest weight—captures nuanced domain intent and phrasing differences across descriptions |
| **Jaccard Tag Overlap** | **35%** | Strong deterministic anchor for concrete frameworks, tools, and compliance certifications |
| **Budget Range Overlap** | **10%** | Soft compatibility signal (`1.0` if vendor & buyer bands intersect, else `0.0`) |
| **Normalized Trust Score** | **10%** | Breaks ties in favor of verified, highly-rated vendors without starving qualified newcomers |

> [!TIP]
> **Performance Engineering Detail**: The `SentenceTransformer` model is **lazy-loaded via a thread-safe singleton (`_get_model()`)** on first matching request rather than during FastAPI startup—keeping cold boot fast while still failing gracefully (falling back to Stage-1 scores if ML runtime fails in a constrained environment). Results are cached in MongoDB `match_cache` with a 24-hour TTL unless `?refresh=true` is passed.

---

### Why Local Embeddings Instead of External LLM API Calls?

| Criterion | Local `all-MiniLM-L6-v2` (SHIELD's Choice) | Calling External LLM API (GPT / Claude / Gemini) |
| :--- | :--- | :--- |
| **Privacy & Confidentiality** | **100% on-premise**: confidential cybersecurity weaknesses and compliance gaps never leave SHIELD's server | Every RFP description would be transmitted to a third-party AI vendor |
| **Cost at Scale** | **$0 per match**: zero API keys, zero per-token billing | Token cost scales linearly with `#requirements × #vendors` |
| **Latency & Concurrency** | Fast batch matrix cosine similarity (**tens of milliseconds**) | Network round-trips + rate limits + prompt overhead |
| **Auditability & Determinism** | Exact reproducible numeric breakdown (`jaccard`, `semantic`, `budget`, `trust_boost`, `final`) | LLM scores can drift non-deterministically between runs |

*Note: An LLM API would only be complementary **optional UX sugar** (e.g., generating a human-readable "Why this vendor matched" paragraph), whereas embeddings + structured scoring are fundamentally better for ranking.*

---

## 10. Authentication, Authorization & Zero-Knowledge E2EE

### Authentication & Session Flow

Defined in [`apps/api/app/auth/`](apps/api/app/auth/jwt_handler.py) and [`apps/api/app/routers/auth.py`](apps/api/app/routers/auth.py):

1. **Strict Pseudonymous Alias Enforcement**:
   - Regex: `^(Vendor|Buyer)-[a-zA-Z0-9]{3,16}$`
   - Case-insensitive **15-word blocklist** (`admin`, `root`, `system`, `shield`, `mod`, `moderator`, `staff`, `official`, `support`, `help`, `security`, `verify`, `verified`, `bot`, `api`) prevents impersonation.
2. **Password Hashing**:
   - `bcrypt` directly (`rounds=12`, salted per user).
3. **JWT in `HttpOnly` Cookie (`shield_token`)**:
   - Signed with `HS256` (`7-day` expiration) containing `{userId, alias, role, iat, exp}`.
   - Stored in an **`HttpOnly`, `SameSite=Lax`** cookie rather than `localStorage`—preventing XSS scripts from exfiltrating auth tokens.
4. **Email Verification Gate**:
   - Signup generates a cryptographic `secrets.token_urlsafe(32)` token (`24-hour` expiry) saved on `users` and triggers verification email via `BackgroundTasks` (also logged as `[DEV VERIFY]` when SMTP isn't configured).
5. **FastAPI Dependency Injection RBAC**:
   - `get_current_user` extracts and validates the `shield_token` cookie, queries `users`, and fails with `401` if invalid/missing.
   - `require_role(*roles)` factory yields `require_buyer`, `require_vendor`, `require_moderator`, and `require_buyer_or_vendor`, returning `403 Forbidden` on role mismatch.

### End-to-End Encrypted Deal Room (`TweetNaCl`)

Implemented in [`apps/web-vite/src/lib/crypto/encryption.ts`](apps/web-vite/src/lib/crypto/encryption.ts) and [`apps/web-vite/src/pages/deal/DealChat.tsx`](apps/web-vite/src/pages/deal/DealChat.tsx):

1. When a buyer or vendor opens a deal chat room, the browser checks `localStorage` (`shield_keypair_{dealId}_{alias}`). If missing, it generates a fresh **Curve25519 keypair** (`nacl.box.keyPair()`).
2. Only the **Base64 public key** is uploaded to `POST /api/deals/{dealId}/keys` and persisted in PostgreSQL `chat_keys(deal_id, alias)`. The **secret key never leaves the browser**.
3. When sending a message, the client computes a random 24-byte nonce (`nacl.randomBytes(24)`), encrypts UTF-8 text using `nacl.box(msgBytes, nonce, peerPublicKey, mySecretKey)` (**XSalsa20 stream cipher + Poly1305 MAC**), and sends `JSON.stringify({ c: base64Ciphertext, n: base64Nonce })`.
4. FastAPI persists only that ciphertext JSON string in `messages.encrypted_content` and broadcasts it via Socket.IO room `deal-{dealId}`.
5. The recipient's browser decrypts using `nacl.box.open(ciphertext, nonce, senderPublicKey, recipientSecretKey)`.

> [!NOTE]
> **Smart UX Detail**: Because the authenticated sender might revisit the deal and read their *own* sent messages in history, `nacl.box` is **symmetric in shared secret**: `ECDH(SenderPriv, PeerPub) == ECDH(PeerPriv, SenderPub)`. So the sender can always decrypt their own historical messages using `(peerPublicKey, mySecretKey)` too!

---

## 11. Access Roles & Permission Matrix

SHIELD strictly enforces **3 system roles** (`buyer`, `vendor`, `moderator`), plus **Public / Unauthenticated** read-only transparency views. Moderator accounts cannot be created via public `/api/auth/signup`—they are pre-seeded (`mod@shield.local` / `Moderator-SHIELD`).

| Capability / Route Area | Public (Guest) | `buyer` | `vendor` | `moderator` |
| :--- | :---: | :---: | :---: | :---: |
| View verified alias profiles & platform transparency feed (`/marketplace/*`) | ✅ | ✅ | ✅ | ✅ |
| Post security RFPs & manage own requirements (`/api/buyer/*`) | ❌ | ✅ | ❌ | ❌ |
| Run AI semantic vendor matching (`/api/matching/{req_id}`) | ❌ | ✅ *(own reqs)* | ❌ | ❌ |
| Browse open anonymized RFPs & submit/withdraw proposals (`/api/vendor/*`) | ❌ | ❌ | ✅ | ❌ |
| Accept/reject proposals (spawns a PostgreSQL `Deal`) | ❌ | ✅ *(own reqs)* | ❌ | ❌ |
| Negotiate pricing, advance deal states, E2EE chat, rate counterparty (`/api/deals/*`) | ❌ | ✅ *(party to deal)* | ✅ *(party to deal)* | ❌ |
| Dual-consent identity reveal (`/api/deals/{id}/reveal-identity`) | ❌ | ✅ *(consent 1/2)* | ✅ *(consent 2/2)* | ❌ |
| Upload security certifications (`SOC2`, `OSCP`, etc.) | ❌ | ❌ | ✅ | ❌ |
| Approve/reject certifications, adjust user trust, resolve disputes (`/api/moderator/*`) | ❌ | ❌ | ❌ | ✅ |

---

## 12. Email & Real-Time Notification Service

Implemented across [`apps/api/app/email/mailer.py`](apps/api/app/email/mailer.py), [`templates.py`](apps/api/app/email/templates.py), [`sockets/manager.py`](apps/api/app/sockets/manager.py), and [`routers/notifications.py`](apps/api/app/routers/notifications.py).

### 1. Transactional Email Pipeline

- **Transport**: Python standard library `smtplib.SMTP("smtp.gmail.com", 587)` with `ehlo()` → `starttls()` → `login(gmail_user, gmail_app_password)` → `sendmail()` using `MIMEMultipart("alternative")` (HTML + plain-text fallback).
- **Non-Blocking Dispatch**: Every route triggers email functions via **FastAPI `BackgroundTasks`** (`background_tasks.add_task(...)`) so SMTP network latency never blocks REST API responses.
- **Zero-Crash Local Dev Fallback**: If `GMAIL_USER` or `GMAIL_APP_PASSWORD` is blank in `.env`, the mailer gracefully logs `[DEV EMAIL] To: ... | Subject: ...` instead of throwing exceptions—keeping local testing smooth.
- **Implemented HTML Templates**:
  1. Email Verification (`build_verification_email`)
  2. New Proposal Received (`build_proposal_received_email`)
  3. Proposal Accepted (`build_proposal_accepted_email`)
  4. Deal Status Updated (`build_deal_status_email`)
  5. Mutual Identity Reveal (`build_identity_reveal_email`) — emails both real contact emails once dual consent completes
  6. Password Reset (`build_password_reset_email` — template built and ready for future password-reset endpoint)

### 2. Real-Time In-App Notifications

- **Persistence**: Inserted into PostgreSQL `notifications` table (`type`, `content`, `ref_id`, `read`).
- **Live Push**: Socket.IO server maintains per-user rooms (`notifications-{alias}`) and emits `new-notification` immediately when a proposal arrives, deal status changes, chat message posts, or cert/dispute review completes.
- **Frontend Sync**: `NotificationBell.tsx` listens on `notifications-{alias}` and invalidates the TanStack Query cache so unread badge counts update in real time without page reload.

---

## 13. Testing & Verification Strategy

### Automated E2E API Integration Suite (`apps/api/test_integration.py`)

Verified via **10 end-to-end integration test scenarios** running against the live FastAPI + PostgreSQL + MongoDB/mongomock stack:

| Test # | Scenario Name | What It Verifies |
| :---: | :--- | :--- |
| **1** | `test_1_signup_and_verification` | Buyer & vendor signup, alias validation, verification token creation, email verification & login cookie |
| **2** | `test_2_role_isolation` | RBAC enforcement: vendor blocked from buyer routes (`403`), buyer blocked from vendor/moderator routes (`403`) |
| **3** | `test_3_requirement_and_matching` | Creating vendor profile + buyer requirement, invoking AI semantic matching engine, verifying ranked score breakdown |
| **4** | `test_4_proposal_and_deal_creation` | Vendor submitting proposal → Buyer accepting proposal → PostgreSQL `Deal` (`MATCHED`) & `deal_events` creation |
| **5** | `test_5_encrypted_chat` | Exchanging Curve25519 `chat_keys` + sending/fetching encrypted message payloads (`encrypted_content`) |
| **6** | `test_6_certification_review` | Vendor cert upload → Moderator login → Cert approval → Trust score increment & `moderator_actions` audit record |
| **7** | `test_7_deal_closure_and_rating` | Advancing deal (`NEGOTIATING → CONTRACTED → IN_PROGRESS → REVIEW → CLOSED`) + bidirectional reviews + `UNIQUE(deal_id, reviewer_role)` |
| **8** | `test_8_identity_reveal` | Single-party consent keeps `identity_revealed=false`; second party's consent triggers reveal (`identity_revealed=true`) + audit log |
| **9** | `test_9_public_pages` | Public marketplace endpoints (`/marketplace/directory`, `/marketplace/activity`, `/marketplace/opportunities`) expose aliases with zero PII |
| **10** | `test_10_moderator_dispute_resolution` | Opening a `DISPUTED` deal → Moderator resolving dispute (`RESOLVED`) + applying trust penalty (`trust_events`) + audit trail |

### Frontend Static Analysis & Build Verification

- **`oxlint` (`npm run lint`)**: Static lint verification across `apps/web-vite` (**0 errors**).
- **`tsc -b` (`npm run typecheck`)**: Strict TypeScript project compilation across React components, hooks, and crypto modules.
- **`vite build` (`npm run build`)**: Production bundle compilation verifying tree-shaking, asset emission, and zero broken imports.

---

## 14. Engineering Challenges & How They Were Solved

> [!TIP]
> Frame interview answers around **real engineering problems, why naive approaches broke, and how you fixed them**. Every challenge below comes directly from this codebase's architecture.

### Challenge 1: Cross-Database Consistency Between MongoDB and PostgreSQL
- **Problem**: A single marketplace workflow spans both databases—for example, accepting a vendor `proposal` in MongoDB must mark the `buyer_requirement` as `matched`, reject competing `proposals`, *and* insert a `Deal`, `DealEvent`, and `Notification` in PostgreSQL. MongoDB and PostgreSQL do **not** share a distributed 2-phase commit transaction.
- **Solution**: Ordered operations cleanly so authoritative PostgreSQL state commits deterministically alongside idempotent MongoDB status updates, using consistent string references (`requirement_id`) and audit events (`deal_events`) so no orphaned partial deals occur.

### Challenge 2: Cold-Start Latency & Memory Pressure from `all-MiniLM-L6-v2`
- **Problem**: Importing and initializing PyTorch + `SentenceTransformer("all-MiniLM-L6-v2")` eagerly on server boot slows down Uvicorn startup and blocks readiness checks—plus scoring every vendor in the database with a neural Transformer doesn't scale linearly.
- **Solution**: Implemented a **two-stage retrieval architecture** (O(N) set-based Jaccard pre-filter down to Top 20 → neural cosine re-rank on only 20 profiles), **lazy singleton model loading** (`_get_model()`), graceful fallback scoring if ML initialization fails, and **24-hour TTL caching** in MongoDB `match_cache`.

### Challenge 3: Client-Side E2EE Key Lifecycle vs. Plaintext-Free Persistence
- **Problem**: In a browser-only E2EE system, if the server generates keys, it isn't truly E2EE. Conversely, if a user opens a deal chat before their counterparty has visited the chat page, the peer's public key doesn't exist yet—or encrypted messages stored as JSON envelopes fail naive string rendering.
- **Solution**: Generated **Curve25519** keypairs lazily per `(dealId, alias)` on the client in `localStorage`, uploaded only public keys to PostgreSQL `chat_keys(deal_id, alias)`, disabled encryption until peer public keys are present with clear UI state, and wrapped payloads in `{ c, n }` ciphertext+nonce JSON envelopes decrypted symmetrically via `nacl.box.open`.

### Challenge 4: FastAPI `BackgroundTasks` & Database Session / Event-Loop Safety
- **Problem**: Passing a request-scoped SQLAlchemy session or calling synchronous SMTP code directly inside async endpoints either blocks the ASGI event loop or fails with closed-session errors after the HTTP response returns.
- **Solution**: Extracted primitive scalar values (emails, aliases, deal IDs) *before* returning the response and offloaded `smtplib` work cleanly to FastAPI `BackgroundTasks`, while protecting the ML model loader and SMTP transport from crashing local dev via clean fallbacks.

### Challenge 5: Enforcing Pseudonymity Across Public Directories & Notifications
- **Problem**: A single slipped field (`email`, `user.id`, or raw Mongo `_id` leakage) in a public marketplace response, WebSocket broadcast, or error message breaks the entire anonymous marketplace guarantee.
- **Solution**: Enforced explicit Pydantic response DTOs (`schemas/`), separated public `alias_directory` projections from private `users` credentials, blocked privileged words in aliases via regex + blocklist, and restricted real email disclosure strictly to the **dual-consent reveal trigger**.

### Challenge 6: Dual-Role Deal State Machine & Single-Review Invariants
- **Problem**: Allowing buyers and vendors to jump arbitrarily between deal statuses or spam multiple 5-star reviews on the same deal would corrupt `trust_score` calculations.
- **Solution**: Enforced strict role-gated state transition validation in `deals.py`, logged every transition to `deal_events`, and enforced a PostgreSQL composite unique index (`ix_reviews_deal_role` on `(deal_id, reviewer_role)`) alongside dynamic weighted trust score recalculation.

---

## 15. Future Optimizations & Production Roadmap

| Priority | Area | Current State | Production Optimization |
| :---: | :--- | :--- | :--- |
| **P0** | **Multi-Device E2EE & Key Verification** | Curve25519 keys live in browser `localStorage`; clearing storage loses old message decryption | Add passphrase-encrypted key backup (`PBKDF2`/`Argon2` + AES-GCM sync blob) and **Safety Number / key-fingerprint verification** to prevent server MITM key substitution |
| **P0** | **Socket.IO Room Auth & Rate Limiting** | Socket rooms join by `deal-{id}` / `notifications-{alias}` event payload | Authenticate Socket.IO `connect` handshake using the signed `shield_token` JWT cookie and verify deal membership before allowing `join-deal`; add Redis-backed rate limiting on auth & chat |
| **P1** | **Pre-Computed Vector Index (`pgvector` / Qdrant)** | `all-MiniLM-L6-v2` encodes top-20 vendor bios on demand with 24h `match_cache` | Persist vendor 384-dim embeddings on profile update and use HNSW vector indexing (`pgvector` or MongoDB Atlas Vector Search) to scale cleanly to 100k+ vendors |
| **P1** | **Escrow & Milestone Payments** | Negotiated `agreed_price` tracked relationally without payment capture | Integrate **Stripe Connect Escrow / Hold & Release** tied to `CONTRACTED → IN_PROGRESS → REVIEW → CLOSED` milestones |
| **P1** | **Object Storage (S3) & Encrypted Attachments** | Vendor certs stored on local disk (`apps/api/app/uploads/certifications/`) via `/api/files/*`; `messages.file_url` column ready | Migrate vendor certifications and client-encrypted (`nacl.secretbox`) deal deliverables to a private **AWS S3 / R2** bucket served via short-lived presigned URLs |
| **P2** | **Rules of Engagement (RoE) & Legal Audit** | Identity reveal & deal events logged in PostgreSQL | Add clickwrap/DocuSign RoE authorization letters & cryptographic hash timestamping before penetration tests enter `IN_PROGRESS` |
| **P2** | **Password Reset & Managed DBs** | `build_password_reset_email` template exists; `mongomock` fallback supports local dev | Wire `/api/auth/forgot-password` + `/reset-password` endpoints and deploy managed PostgreSQL + MongoDB Atlas replicas with Alembic CI migrations |
