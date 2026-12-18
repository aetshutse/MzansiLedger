# MzansiLedger — Living Architecture & Engineering Guide

> **Document Purpose:** This is the living technical manual and learning reference for **MzansiLedger**. Unlike a brief `README.md`, this guide explains the **system at large**, the **engineering reasoning ("the why")** behind every architectural decision, and a **layer-by-layer, file-by-file breakdown** of everything built so far. It is updated continuously as each week of the 4-week roadmap is completed.

- **Current Milestone:** Week 1 Complete (Database, Core Backend Vertical Slice, REST API & Swagger UI, React + TypeScript + Tailwind UI)
- **Last Updated:** December 2026

---

## Table of Contents

1. [Project Overview at Large](#1-project-overview-at-large)
   - [1.1 Product Vision & Domain Problem](#11-product-vision--domain-problem)
   - [1.2 4-Week Capstone Roadmap](#12-4-week-capstone-roadmap)
   - [1.3 Non-Negotiable Engineering Rules](#13-non-negotiable-engineering-rules)
   - [1.4 System Architecture & Request Lifecycle](#14-system-architecture--request-lifecycle)
2. [Week 1 Deep Dive — Infrastructure & Database Layer](#2-week-1-deep-dive--infrastructure--database-layer)
   - [2.1 Dockerized PostgreSQL 16 (`docker-compose.yml`)](#21-dockerized-postgresql-16-docker-composeyml)
   - [2.2 Flyway Schema Migrations & Hibernate `validate`](#22-flyway-schema-migrations--hibernate-validate)
   - [2.3 Core 4-Table Database Schema (`V1__init_schema.sql`)](#23-core-4-table-database-schema-v1__init_schemasql)
3. [Week 1 Deep Dive — Spring Boot Backend (Layer by Layer)](#3-week-1-deep-dive--spring-boot-backend-layer-by-layer)
   - [3.1 Build, Dependencies & Runtime Config (`pom.xml`, `application.yml`)](#31-build-dependencies--runtime-config-pomxml-applicationyml)
   - [3.2 Component Scanning & Entry Point (`BackendApplication.java`)](#32-component-scanning--entry-point-backendapplicationjava)
   - [3.3 The `entity` Layer — JPA Domain Mapping](#33-the-entity-layer--jpa-domain-mapping)
   - [3.4 The `repository` Layer — Multi-Tenant Queries & N+1 Prevention](#34-the-repository-layer--multi-tenant-queries--n1-prevention)
   - [3.5 The `dto` Layer — Java `record`s & Bean Validation Boundary](#35-the-dto-layer--java-records--bean-validation-boundary)
   - [3.6 The `service` Layer — Transactions & 15% `BigDecimal` VAT Engine](#36-the-service-layer--transactions--15-bigdecimal-vat-engine)
   - [3.7 The `exception` Layer — Global `@RestControllerAdvice` Error Contract](#37-the-exception-layer--global-restcontrolleradvice-error-contract)
   - [3.8 The `controller` Layer — REST Endpoints & CORS Configuration](#38-the-controller-layer--rest-endpoints--cors-configuration)
4. [Week 1 Deep Dive — React + TypeScript Frontend](#4-week-1-deep-dive--react--typescript-frontend)
   - [4.1 Frontend Tooling, Strict TypeScript & Vite/Rollup Setup](#41-frontend-tooling-strict-typescript--viterollup-setup)
   - [4.2 Typed API Layer (`api.ts` & `client.ts`)](#42-typed-api-layer-apits--clientts)
   - [4.3 UI Components & UX Engineering (`App.tsx`, `ClientManager.tsx`, `InvoiceBuilder.tsx`)](#43-ui-components--ux-engineering-apptsx-clientmanagertsx-invoicebuildertsx)
5. [Current Repository Structure & Developer Runbook](#5-current-repository-structure--developer-runbook)
6. [Upcoming Roadmap Sections (Weeks 2–4)](#6-upcoming-roadmap-sections-weeks-24)

---

## 1. Project Overview at Large

### 1.1 Product Vision & Domain Problem

**MzansiLedger** is a full-stack **Invoice, 15% SARS Value-Added Tax (VAT), and Cash-Flow Tracker** built specifically for South African Small and Medium Enterprises (SMEs), consultants, and freelancers.

Many small businesses outgrow spreadsheets when tracking:
- **Which clients owe money** (`DRAFT`, `SENT`, `PAID`, `OVERDUE`).
- **Mixed VAT supplies:** In South Africa, standard-rated supplies carry **15% VAT** (`0.15`), while disbursements, exempt items, or zero-rated items on the same invoice carry **0% VAT** (`vat_applicable = false`).
- **Exact Rand & Cent financial accuracy (ZAR / `R`):** Financial software cannot tolerate floating-point rounding drift (`R 149.99999999998`). Every calculation must reconcile to the exact cent (`scale = 2`, `RoundingMode.HALF_UP`).

### 1.2 4-Week Capstone Roadmap

| Phase | Status | Core Deliverables |
| :--- | :--- | :--- |
| **Week 1: Core Vertical Slice** | **Completed** | Docker PostgreSQL 16, Flyway `V1__init_schema.sql`, JPA Entities, Multi-Tenant Repositories, `BigDecimal` 15% VAT Service Engine, Java `record` DTOs + Bean Validation, REST Controllers + Swagger UI, `@RestControllerAdvice`, React + TypeScript + Tailwind Client & Invoice UI. |
| **Week 2: Auth & Filtering** | Planned | Spring Security + stateless JWT (`register`, `login`, `refresh`), BCrypt password hashing, replacing the seeded Week 1 dev UUID with the authenticated principal, React Auth screens & invoice status filters. |
| **Week 3: PDF, VAT Analytics & Automation** | Planned | Server-side OpenPDF ZAR tax invoice PDF generation, SQL VAT summary & cash-flow aggregations, `@Scheduled` daily overdue invoice job, React dashboard analytics charts. |
| **Week 4: Testing, Docker & Deployment** | Planned | JUnit 5 unit tests, MockMvc + Testcontainers PostgreSQL integration tests, multi-stage Dockerfiles, GitHub Actions CI pipeline, production deployment & demo. |

### 1.3 Non-Negotiable Engineering Rules

1. **Exact Money Math (`BigDecimal` Only):** Never use `double` or `float` for money, quantities, prices, or VAT on the backend. Always construct `BigDecimal` rates from `String` literals (`new BigDecimal("0.15")`) and round to `2` decimal places using `RoundingMode.HALF_UP`.
2. **Flyway Owns the Schema (`ddl-auto: validate`):** Hibernate is strictly forbidden from creating or mutating database tables. Every schema change lives in versioned SQL files under `backend/src/main/resources/db/migration/V{N}__{description}.sql`, while Hibernate runs `validate` on startup to guarantee Java entities match PostgreSQL.
3. **Strict DTO Boundary (Never Expose JPA Entities):** Controllers accept and return immutable Java `record` DTOs only. Entities never cross the HTTP boundary.
4. **Uniform JSON Error Contract:** `@RestControllerAdvice` intercepts validation, not-found, conflict, and unexpected errors, returning a predictable JSON shape (`status`, `message`, `timestamp`, `errors`).
5. **Multi-Tenant Scoping from Day 1:** Even before Week 2 JWT authentication is added, every client and invoice belongs to a `user_id` (`00000000-0000-0000-0000-000000000001` in Week 1), and every repository lookup filters by `userId`. Swapping in real JWT users in Week 2 requires changing how `userId` is obtained—never rewriting SQL queries.

### 1.4 System Architecture & Request Lifecycle

```mermaid
flowchart LR
    subgraph Frontend ["Frontend — React 19 + TypeScript + Vite (Port 5173)"]
        UI["ClientManager & InvoiceBuilder"]
        API["Axios Client (src/api/client.ts)"]
        UI --> API
    end

    subgraph Backend ["Backend — Spring Boot 4.2 + Java 21 (Port 8080)"]
        CTRL["REST Controllers + @Valid\n(/api/v1/clients, /api/v1/invoices)"]
        ERR["@RestControllerAdvice\n(GlobalExceptionHandler)"]
        SVC["@Transactional Services\n(15% BigDecimal VAT Engine)"]
        REPO["Spring Data JPA Repositories\n(@EntityGraph + userId scoping)"]
        FLY["Flyway Migrator\n(V1__init_schema.sql)"]

        CTRL --> SVC
        SVC --> REPO
        CTRL -. "Exceptions (400/404/409)" .-> ERR
    end

    subgraph Database ["Database — Docker (Port 5432)"]
        PG[("PostgreSQL 16\nmzansiledger")]
    end

    API -- "JSON DTOs over HTTP + CORS" --> CTRL
    REPO -- "Hibernate 7.4 (ddl-auto: validate)" --> PG
    FLY -- "Applies & checksums SQL on boot" --> PG
```

---

## 2. Week 1 Deep Dive — Infrastructure & Database Layer

### 2.1 Dockerized PostgreSQL 16 (`docker-compose.yml`)

- **File:** `docker-compose.yml` (at repository root)
- **What it does:** Runs `postgres:16-alpine` inside a named container (`mzansiledger-db`), initializes database `mzansiledger` with credentials `postgres` / `postgres`, exposes port `5432:5432`, and mounts a persistent Docker volume (`pgdata:/var/lib/postgresql/data`).
- **Why it matters:**
  - **Environment parity:** Every developer, CI runner, and Week 4 Testcontainers test runs against the exact same PostgreSQL 16 engine rather than "it worked on my local DB version."
  - **Data persistence:** The `pgdata` named volume preserves rows across `docker compose down` / `docker compose up -d` restarts.
  - **Operational lesson learned:** On Windows machines where native PostgreSQL was installed alongside pgAdmin 4, both native `postgres.exe` and Docker can bind port `5432`, causing local Windows Postgres to hijack connections to `localhost:5432`. Stopping the Windows `postgresql-x64-*` service in `services.msc` ensures Docker owns port `5432` cleanly, while pgAdmin 4 can still connect to `localhost:5432` as a visual GUI client.

### 2.2 Flyway Schema Migrations & Hibernate `validate`

- **How startup order works in Spring Boot:**
  1. **HikariCP** opens a JDBC connection pool to `jdbc:postgresql://localhost:5432/mzansiledger`.
  2. **Flyway** runs *before* Hibernate initializes. It checks (or creates) `public.flyway_schema_history`, verifies cryptographic checksums of previously applied migrations, and executes any new `V{N}__*.sql` scripts inside a database transaction.
  3. **Hibernate ORM (`7.4`)** starts with `spring.jpa.hibernate.ddl-auto: validate` and compares every `@Entity` class against PostgreSQL's live catalog (`information_schema`). If even a single column name, nullability rule, or data type mismatches, the app refuses to start with a `SchemaManagementException`.
- **Why `ddl-auto: update` or `create-drop` is dangerous in real backends:** Auto-generated DDL cannot safely rename columns, migrate existing customer data, define custom `CHECK` constraints, or be code-reviewed in Git pull requests. Flyway treats database schema as version-controlled source code.
- **Flyway naming convention:** `V1__init_schema.sql` uses a capital `V`, version number `1`, **two underscores (`__`)**, and a snake_case description. Flyway ignores files with only a single underscore.

### 2.3 Core 4-Table Database Schema (`V1__init_schema.sql`)

- **File:** `backend/src/main/resources/db/migration/V1__init_schema.sql`

```mermaid
erDiagram
    USERS ||--o{ CLIENTS : "owns (ON DELETE CASCADE)"
    USERS ||--o{ INVOICES : "owns (ON DELETE CASCADE)"
    CLIENTS ||--o{ INVOICES : "billed to (ON DELETE RESTRICT)"
    INVOICES ||--|{ LINE_ITEMS : "contains (ON DELETE CASCADE)"

    USERS {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar business_name
        varchar vat_number
        timestamptz created_at
    }
    CLIENTS {
        uuid id PK
        uuid user_id FK
        varchar name
        varchar email
        varchar phone
        text address
        varchar vat_number
        timestamptz created_at
    }
    INVOICES {
        uuid id PK
        uuid user_id FK
        uuid client_id FK
        varchar invoice_number
        varchar status
        date issue_date
        date due_date
        numeric_12_2 subtotal
        numeric_12_2 vat_amount
        numeric_12_2 total_amount
        text notes
        timestamptz created_at
        timestamptz updated_at
    }
    LINE_ITEMS {
        uuid id PK
        uuid invoice_id FK
        varchar description
        numeric_10_2 quantity
        numeric_12_2 unit_price
        boolean vat_applicable
        numeric_12_2 line_total
    }
```

#### Key Database Design Decisions & *Why* They Are There

1. **`UUID` Primary Keys Everywhere:**
   - Sequential integer IDs (`1, 2, 3`) leak business volume and invite ID-enumeration attacks (`/api/v1/invoices/42`). `UUID`s are globally unique, safe across distributed systems, and non-guessable.
2. **Intentional Foreign Key Delete Rules (`CASCADE` vs `RESTRICT`):**
   - `line_items.invoice_id -> invoices(id) ON DELETE CASCADE`: Line items have no life outside their parent invoice; deleting an invoice automatically cleans up its child items.
   - `invoices.client_id -> clients(id) ON DELETE RESTRICT`: **Crucial accounting rule.** You must never silently wipe historical tax invoices just because someone clicked "Delete" on a client! `RESTRICT` makes PostgreSQL block deleting any client that has invoices attached.
3. **Database-Level Invariants (`CHECK` & `UNIQUE` Constraints):**
   - `status VARCHAR(20) NOT NULL CHECK (status IN ('DRAFT', 'SENT', 'PAID', 'OVERDUE'))`: Even if someone runs raw SQL bypassing Java, invalid status strings cannot enter the database.
   - `CHECK (quantity > 0)` and `CHECK (unit_price >= 0)` on `line_items`: Guarantees negative prices or zero quantities can never corrupt financial totals.
   - `CONSTRAINT uq_user_invoice_number UNIQUE (user_id, invoice_number)`: Two *different* businesses can each have their own `INV-0001`, while a *single* business cannot accidentally create two `INV-0001` invoices.
4. **Exact Fixed-Point `NUMERIC(12, 2)` Columns:**
   - PostgreSQL `NUMERIC(12, 2)` stores up to `R 9,999,999,999.99` in exact base-10 arithmetic, pairing 1:1 with Java `BigDecimal`.
5. **Targeted Indexes:**
   - `idx_clients_user_id ON clients(user_id)`
   - `idx_invoices_user_status ON invoices(user_id, status)` *(composite index already prepared for Week 2 status filtering and Week 3 overdue queries!)*
   - `idx_line_items_invoice_id ON line_items(invoice_id)` *(speeds up joins and cascade deletes — PostgreSQL does not auto-index foreign key columns!)*
6. **Seeded Week 1 Dev User:**
   - Inserts user `00000000-0000-0000-0000-000000000001` (`dev@mzansiledger.co.za`, `Mzansi Dev Studio`, VAT `4000123456`) so foreign keys on `clients.user_id` and `invoices.user_id` are genuinely enforced in Week 1.

---

## 3. Week 1 Deep Dive — Spring Boot Backend (Layer by Layer)

The backend follows a clean **layered vertical-slice architecture** where dependencies strictly point inward/downward:
`Controller -> DTO -> Service -> Repository -> Entity -> PostgreSQL` (with `Exception` acting as a cross-cutting advice layer).

### 3.1 Build, Dependencies & Runtime Config (`pom.xml`, `application.yml`)

- **`backend/pom.xml`:**
  - **Spring Boot `4.2.0`** targeting **Java `21`** (`<java.version>21</java.version>`, compiled cleanly on JDK 25).
  - `spring-boot-starter-webmvc`: Embedded Apache Tomcat 11 + Spring MVC REST controllers + Jackson JSON serialization.
  - `spring-boot-starter-data-jpa`: Hibernate ORM `7.4`, HikariCP connection pool, and Spring Data JPA repositories.
  - `spring-boot-starter-flyway` + `flyway-database-postgresql`: Modular Spring Boot 4 Flyway auto-configuration plus the PostgreSQL 16 database engine module.
  - `spring-boot-starter-validation`: Hibernate Validator implementation of Jakarta Bean Validation (`@Valid`, `@NotBlank`, `@DecimalMin`, etc.).
  - `postgresql` (`runtime` scope): Official PostgreSQL JDBC driver.
  - `springdoc-openapi-starter-webmvc-ui` (`3.3.0`): Spring Boot 4-compatible OpenAPI 3 generator exposing interactive Swagger UI at `/swagger-ui.html` and contract JSON at `/v3/api-docs`.
- **`backend/src/main/resources/application.yml`:**
  - `spring.jpa.hibernate.ddl-auto: validate` — Enforces Flyway-only schema ownership.
  - `spring.jpa.open-in-view: false` — **Critical production best practice.** By default, Spring Boot leaves the Hibernate DB session open all the way through controller JSON rendering (`Open-Session-In-View`), which masks N+1 query bugs and holds DB connections open during slow network writes. Setting `open-in-view: false` forces all data fetching to happen cleanly inside `@Transactional` service methods.

### 3.2 Component Scanning & Entry Point (`BackendApplication.java`)

- **File:** `backend/src/main/java/com/mzansiledger/backend/BackendApplication.java`
- **Package:** `com.mzansiledger.backend`
- **Why package placement matters:** `@SpringBootApplication` includes `@ComponentScan` rooted at **`com.mzansiledger.backend`**. Spring automatically discovers `@Entity`, `@Repository`, `@Service`, `@RestController`, `@Configuration`, and `@RestControllerAdvice` classes **only** inside `com.mzansiledger.backend` and its sub-packages (`entity`, `repository`, `dto`, `service`, `controller`, `exception`). Placing a class in a sibling package like `com.mzansiledger.service` would cause Spring to silently ignore it.

---

### 3.3 The `entity` Layer — JPA Domain Mapping

**Location:** `backend/src/main/java/com/mzansiledger/backend/entity/`

| File | Maps To | Responsibility |
| :--- | :--- | :--- |
| `InvoiceStatus.java` | `invoices.status` | Java `enum` (`DRAFT`, `SENT`, `PAID`, `OVERDUE`) mirroring the SQL `CHECK` constraint. |
| `User.java` | `users` | Business owner account (`id`, `email`, `passwordHash`, `businessName`, `vatNumber`, `createdAt`). |
| `Client.java` | `clients` | Customer billed by a `User` (`user`, `name`, `email`, `phone`, `address`, `vatNumber`, `createdAt`). |
| `Invoice.java` | `invoices` | Tax invoice header (`user`, `client`, `invoiceNumber`, `status`, `issueDate`, `dueDate`, `subtotal`, `vatAmount`, `totalAmount`, `notes`, `lineItems`, timestamps). |
| `LineItem.java` | `line_items` | Individual billed row belonging to an `Invoice` (`description`, `quantity`, `unitPrice`, `vatApplicable`, `lineTotal`). |

#### Important JPA/Hibernate Engineering Details in Our Entities

- **`OffsetDateTime` for `TIMESTAMPTZ`:** PostgreSQL `TIMESTAMPTZ` stores timezone-aware UTC instants. Mapping it to `java.time.OffsetDateTime` passes Hibernate 7's strict `ddl-auto: validate` check (whereas `LocalDateTime` lacks timezone offset information).
- **`@Column(columnDefinition = "TEXT")` instead of `@Lob`:** On PostgreSQL, JPA's `@Lob` annotation defaults to PostgreSQL Large Objects (`OID` / `bigint`), which **fails** `ddl-auto: validate` against a `TEXT` column. `columnDefinition = "TEXT"` maps directly to PostgreSQL `TEXT` via standard JDBC `VARCHAR` streaming.
- **`@ManyToOne(fetch = FetchType.LAZY, optional = false)`:** By default in JPA specification, `@ManyToOne` defaults to **`EAGER`** fetching! Explicitly setting `FetchType.LAZY` prevents Hibernate from needlessly joining `users` or `clients` every time an entity is loaded unless requested.
- **`@Enumerated(EnumType.STRING)`:** Without `EnumType.STRING`, JPA defaults to `ORDINAL` (`0, 1, 2, 3`), which breaks existing data if someone ever reorders enum constants and fails validation against a `VARCHAR` column.
- **Bidirectional Helper Methods (`Invoice.addLineItem` & `Invoice.clearLineItems`):**
  - `Invoice` has `@OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true)`.
  - Because `LineItem.invoice` owns the `invoice_id` foreign key column, `addLineItem(LineItem item)` sets **both** `this.lineItems.add(item)` and `item.setInvoice(this)`.
  - `orphanRemoval = true` ensures that calling `invoice.clearLineItems()` during an invoice `PUT` update automatically deletes replaced `line_items` rows from PostgreSQL without leaving orphaned records.
- **`@PrePersist` & `@PreUpdate` Lifecycle Callbacks:** Automatically populate `createdAt` and refresh `updatedAt` right before Hibernate executes `INSERT` or `UPDATE` SQL.

---

### 3.4 The `repository` Layer — Multi-Tenant Queries & N+1 Prevention

**Location:** `backend/src/main/java/com/mzansiledger/backend/repository/`

| Interface | Key Derived Query Methods | Why Each Method Exists |
| :--- | :--- | :--- |
| `UserRepository` | `findByEmail(String email)` | Looks up the seeded dev user by `findById` today, and powers Week 2 email login tomorrow. |
| `ClientRepository` | `findAllByUserIdOrderByCreatedAtDesc(UUID userId)`<br>`findByIdAndUserId(UUID id, UUID userId)` | Lists a user's clients newest-first, and prevents User A from ever reading/editing/deleting User B's client by UUID. |
| `InvoiceRepository` | `findAllByUserIdOrderByCreatedAtDesc(UUID userId)`<br>`findByIdAndUserId(UUID id, UUID userId)`<br>`countByUserId(UUID userId)`<br>`existsByUserIdAndInvoiceNumber(...)`<br>`existsByClientIdAndUserId(...)` | Fetches scoped invoices, counts user invoices for `INV-0001` auto-numbering, checks duplicate invoice numbers before hitting a raw DB exception, and checks if a client has invoices before deletion. |

#### Why `@EntityGraph(attributePaths = {"client", "lineItems"})` on `InvoiceRepository` Is Huge

Without `@EntityGraph`, listing `N` invoices when `client` and `lineItems` are `LAZY` causes the infamous **N+1 Query Problem**:
- 1 query to fetch `N` invoices,
- + `N` queries to fetch each invoice's `Client`,
- + `N` queries to fetch each invoice's `LineItem` list (`21` queries for just `10` invoices!).

Adding `@EntityGraph(attributePaths = {"client", "lineItems"})` instructs Hibernate to generate a **single SQL `LEFT JOIN`** query that hydrates `Invoice`, `Client`, and `List<LineItem>` in one database round-trip—while keeping `FetchType.LAZY` intact for queries that don't need them.

---

### 3.5 The `dto` Layer — Java `record`s & Bean Validation Boundary

**Location:** `backend/src/main/java/com/mzansiledger/backend/dto/`

#### Why Controllers Must Never Expose JPA Entities

1. **Security / Mass-Assignment Protection:** Notice `InvoiceRequest` does **not** have `subtotal`, `vatAmount`, `totalAmount`, or `userId` fields! A malicious client cannot POST `{"totalAmount": 0.01}` to tamper with tax calculations—our backend computes totals strictly from `quantity`, `unitPrice`, and `vatApplicable`.
2. **Preventing Data Leaks & Infinite JSON Loops:** `User` contains `passwordHash`; bidirectional `Invoice <-> LineItem` relationships cause Jackson `StackOverflowError` infinite recursion if serialized directly.
3. **Immutability with Zero Boilerplate:** Java `record`s generate final fields, canonical constructors, accessors (`request.clientId()`), `equals()`, `hashCode()`, and `toString()` automatically without external bytecode magic like Lombok.

#### All 7 DTO Records

| Record | Direction | Key Fields & Validation Rules |
| :--- | :--- | :--- |
| `ClientRequest` | Inbound (`POST`/`PUT`) | `@NotBlank @Size(max=255) name`, `@Email email`, `@Size(max=50) phone`, `address`, `@Size(max=50) vatNumber` |
| `ClientResponse` | Outbound | `id`, `name`, `email`, `phone`, `address`, `vatNumber`, `createdAt` |
| `LineItemRequest` | Inbound (nested) | `@NotBlank description`, `@NotNull @DecimalMin("0.01") quantity`, `@NotNull @DecimalMin("0.00") unitPrice`, `vatApplicable` |
| `LineItemResponse` | Outbound (nested) | `id`, `description`, `quantity`, `unitPrice`, `vatApplicable`, `lineTotal` |
| `InvoiceRequest` | Inbound (`POST`/`PUT`) | `@NotNull clientId`, optional `invoiceNumber`, `@NotNull issueDate`, `@NotNull dueDate`, `status`, `notes`, `@NotEmpty @Valid List<LineItemRequest> lineItems` |
| `InvoiceResponse` | Outbound | `id`, `clientId`, `clientName` *(flattened for UI convenience)*, `invoiceNumber`, `status`, `issueDate`, `dueDate`, `subtotal`, `vatAmount`, `totalAmount`, `notes`, `lineItems`, `createdAt`, `updatedAt` |
| `StatusUpdateRequest` | Inbound (`PATCH`) | `@NotNull InvoiceStatus status` |

> **Critical Validation Detail (`@Valid` Cascading):** On `InvoiceRequest`, `@NotEmpty` only checks that `lineItems` has at least 1 element. Placing **`@Valid`** alongside `@NotEmpty` on `List<LineItemRequest> lineItems` tells Jakarta Bean Validation to step inside every element of the list and validate each `LineItemRequest`'s `@NotBlank description` and `@DecimalMin` constraints too!

---

### 3.6 The `service` Layer — Transactions & 15% `BigDecimal` VAT Engine

**Location:** `backend/src/main/java/com/mzansiledger/backend/service/`

#### 1. `ClientService.java`
- Owns `public static final UUID DEV_USER_ID = UUID.fromString("00000000-0000-0000-0000-000000000001")`.
- Trims and normalizes blank optional strings (`"" -> null`) so PostgreSQL stores clean `NULL` values rather than empty strings.
- Checks `invoiceRepository.existsByClientIdAndUserId(id, DEV_USER_ID)` before deleting a client and throws a descriptive `DataIntegrityViolationException("Cannot delete client with existing invoices")` (mapped to HTTP `409 Conflict`).
- Uses `@Transactional(readOnly = true)` on read methods (disables Hibernate dirty-checking snapshots for better memory/CPU performance) and `@Transactional` on write methods (rolls back the entire SQL transaction if any runtime exception occurs).

#### 2. `InvoiceService.java` — How the 15% ZAR VAT Engine Works
- **Why `new BigDecimal("0.15")` (String) vs `new BigDecimal(0.15)` (`double`):**
  - In IEEE-754 binary floating-point, `0.15` cannot be represented finitely—`new BigDecimal(0.15)` actually creates `0.1499999999999999944488848768742172978818416595458984375`!
  - `new BigDecimal("0.15")` parses exact base-10 digits (`15 × 10^-2`).
- **Step-by-Step Server Calculation (`populateLineItemsAndTotals`):**
  1. For each `LineItemRequest`:
     - Normalize `quantity` and `unitPrice` to scale `2` (`RoundingMode.HALF_UP`).
     - Compute `lineTotal = quantity.multiply(unitPrice).setScale(2, RoundingMode.HALF_UP)`.
     - Add `lineTotal` to `subtotal`.
     - If `vatApplicable` is `true`, also add `lineTotal` to `taxableSubtotal`.
  2. Compute `vatAmount = taxableSubtotal.multiply(new BigDecimal("0.15")).setScale(2, RoundingMode.HALF_UP)`.
  3. Compute `totalAmount = subtotal.add(vatAmount).setScale(2, RoundingMode.HALF_UP)`.
  - *Verified benchmark example:* `2 × R 500.00` (taxable = `R 1,000.00`) + `1 × R 200.00` (non-taxable = `R 200.00`) → `subtotal = 1200.00`, `vatAmount = 150.00`, `totalAmount = 1350.00`.
- **Smart Auto-Numbering (`resolveInvoiceNumber`):**
  - If the user enters a custom number (e.g. `INV-2026-01`), trims it and checks `existsByUserIdAndInvoiceNumber` (throwing `409 Conflict` on duplicates).
  - If omitted/blank on creation, generates `INV-0001`, `INV-0002`, etc. from `countByUserId + 1`, with a `while (existsByUserIdAndInvoiceNumber(...))` safety loop so deleting an earlier invoice never causes a sequence collision.
- **Date Sanity Check (`validateDates`):** Rejects `dueDate < issueDate` with `IllegalArgumentException` (`400 Bad Request`).

---

### 3.7 The `exception` Layer — Global `@RestControllerAdvice` Error Contract

**Location:** `backend/src/main/java/com/mzansiledger/backend/exception/`

- **`ApiErrorResponse.java`:** Immutable Java `record(int status, String message, OffsetDateTime timestamp, Map<String, String> errors)`.
- **`GlobalExceptionHandler.java` (`@RestControllerAdvice`):** Wraps every controller with centralized exception translation so controllers stay 100% free of `try/catch` clutter:

| Exception Type | HTTP Status | Trigger Example |
| :--- | :--- | :--- |
| `MethodArgumentNotValidException` | `400 Bad Request` | Blank `description`, negative `unitPrice`, invalid `@Email`, empty `lineItems`. Populates `errors` map (`{"lineItems[0].unitPrice": "Unit price cannot be negative"}`) using `putIfAbsent` on a `LinkedHashMap` so multiple failures on one field never crash with a duplicate-key exception. |
| `IllegalArgumentException` / `HttpMessageNotReadableException` | `400 Bad Request` | `dueDate` before `issueDate`, malformed JSON syntax, invalid UUID format, or unknown `InvoiceStatus` value. |
| `EntityNotFoundException` | `404 Not Found` | Requesting or referencing a `clientId` or `invoiceId` that does not exist (or belongs to a different `userId`). |
| `DataIntegrityViolationException` | `409 Conflict` | Duplicate `invoiceNumber` for the same user, or attempting to delete a client who still has invoices. |
| `Exception` (fallback) | `500 Internal Server Error` | Safe catch-all that hides internal stack traces from API consumers while keeping the exact same JSON schema. |

---

### 3.8 The `controller` Layer — REST Endpoints & CORS Configuration

**Location:** `backend/src/main/java/com/mzansiledger/backend/controller/`

#### 1. `CorsConfig.java` (`WebMvcConfigurer`)
- **Why it is required:** Browsers enforce the **Same-Origin Policy**. Because our React app runs on `http://localhost:5173` and Spring Boot runs on `http://localhost:8080` (different ports = different origins), the browser blocks JavaScript `axios` requests unless Spring responds to `OPTIONS` preflight requests with `Access-Control-Allow-Origin: http://localhost:5173` and permits `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS` on `/api/**`.

#### 2. Complete Week 1 REST API Reference (`ClientController` & `InvoiceController`)

| Method | Endpoint | Request Body | Success Code | Response Body | Description |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `GET` | `/api/v1/clients` | — | `200 OK` | `List<ClientResponse>` | List all clients for current user (newest first). |
| `GET` | `/api/v1/clients/{id}` | — | `200 OK` | `ClientResponse` | Fetch a single client by UUID. |
| `POST` | `/api/v1/clients` | `@Valid ClientRequest` | `201 Created` | `ClientResponse` | Create a new client. |
| `PUT` | `/api/v1/clients/{id}` | `@Valid ClientRequest` | `200 OK` | `ClientResponse` | Update an existing client's details. |
| `DELETE` | `/api/v1/clients/{id}` | — | `204 No Content` | — | Delete a client (returns `409` if client has invoices). |
| `GET` | `/api/v1/invoices` | — | `200 OK` | `List<InvoiceResponse>` | List all invoices with client names & line items. |
| `GET` | `/api/v1/invoices/{id}` | — | `200 OK` | `InvoiceResponse` | Fetch a single invoice with line items. |
| `POST` | `/api/v1/invoices` | `@Valid InvoiceRequest` | `201 Created` | `InvoiceResponse` | Create invoice & compute 15% `BigDecimal` VAT. |
| `PUT` | `/api/v1/invoices/{id}` | `@Valid InvoiceRequest` | `200 OK` | `InvoiceResponse` | Replace invoice fields & recalculate all line items/VAT. |
| `PATCH` | `/api/v1/invoices/{id}/status` | `@Valid StatusUpdateRequest` | `200 OK` | `InvoiceResponse` | Transition status (`DRAFT`, `SENT`, `PAID`, `OVERDUE`). |
| `DELETE` | `/api/v1/invoices/{id}` | — | `204 No Content` | — | Delete invoice (cascades to `line_items`). |

Interactive API docs & testing live at: **`http://localhost:8080/swagger-ui.html`**.

---

## 4. Week 1 Deep Dive — React + TypeScript Frontend

### 4.1 Frontend Tooling, Strict TypeScript & Vite/Rollup Setup

- **Files:** `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.app.json`, `frontend/src/index.css`, `frontend/index.html`
- **Stack:** React `19.3`, TypeScript `6.0` (strict bundler mode), Vite `7.3`, Tailwind CSS `4.3` (`@tailwindcss/vite`), Axios `1.22`, ESLint `10`.
- **Important Engineering & Platform Details:**
  1. **Strict TypeScript Guardrails (`tsconfig.app.json`):** Enforces `verbatimModuleSyntax` (all type imports use `import type { ... }` so they erase cleanly at build time), `erasableSyntaxOnly` (uses union literal types `'DRAFT' | 'SENT' | 'PAID' | 'OVERDUE'` rather than legacy runtime TS enums), `noUnusedLocals`, and `noUnusedParameters`.
  2. **Windows 11 Smart App Control Compatibility (`package.json`):** Vite 8's unsigned native Rust `.node` binary (`rolldown`) is blocked by Windows 11 Smart App Control (`ERR_DLOPEN_FAILED`), and its WASI fallback uses a POSIX `/` virtual filesystem incompatible with Windows `C:\` paths. Pinning **Vite `^7.0.0`** (`@vitejs/plugin-react@^5.0.0`) with `"overrides": { "rollup": "npm:@rollup/wasm-node@^4.43.0" }` gives instant `esbuild` dev server startups (~600ms) and cross-platform WebAssembly production builds that work identically on locked-down Windows 11 machines and Linux GitHub Actions CI.
  3. **Tailwind CSS v4 Integration (`vite.config.ts` & `src/index.css`):** Uses `@tailwindcss/vite` directly in `vite.config.ts` (zero PostCSS or legacy `tailwind.config.js` clutter) plus a `@layer base` rule restoring `cursor: pointer` on enabled buttons, selects, and checkboxes.

### 4.2 Typed API Layer (`api.ts` & `client.ts`)

- **`frontend/src/types/api.ts`:** TypeScript mirror of every backend Java `record` DTO (`InvoiceStatus`, `ClientRequest`, `ClientResponse`, `LineItemRequest`, `LineItemResponse`, `InvoiceRequest`, `InvoiceResponse`, `StatusUpdateRequest`, `ApiErrorResponse`). If a field changes, TypeScript catches mismatches at compile time (`tsc -b`) before code ever hits a browser.
- **`frontend/src/api/client.ts`:** Configures a single Axios instance (`baseURL: 'http://localhost:8080/api/v1'`) and exports `clientApi` and `invoiceApi` helpers. Centralizing Axios in one file means Week 2 JWT authentication will only need **one** request interceptor added right here to attach `Authorization: Bearer <token>` to every API call automatically!

### 4.3 UI Components & UX Engineering (`App.tsx`, `ClientManager.tsx`, `InvoiceBuilder.tsx`)

1. **`frontend/src/App.tsx` (Top-Level State & Layout):**
   - Owns the shared `clients` list so creating, editing, or deleting a client in `ClientManager` immediately updates the client selector dropdown in `InvoiceBuilder`.
   - Provides clean tab navigation (`Invoices & 15% VAT` | `Clients (N)`) and a top-level backend connection warning banner with a **Retry** button if `http://localhost:8080` is unreachable.

2. **`frontend/src/components/ClientManager.tsx` (SME Client CRUD):**
   - Combined Add / Edit form (`editingId` toggles between `POST /clients` and `PUT /clients/{id}` and highlights the active table row in soft emerald).
   - Accessible `<label htmlFor="...">` bindings on every input, confirmation prompt before deletion, disabled button states during network requests, and `extractError()` parsing that displays field-level validation messages or `409 Conflict` messages (such as *"Cannot delete client with existing invoices"*) directly from Spring Boot's `ApiErrorResponse`.

3. **`frontend/src/components/InvoiceBuilder.tsx` (Dynamic Line Items, Live 15% ZAR Preview & Invoice Table):**
   - **Natural Numeric Input UX (`DraftLineItem`):** Stores form `quantity` and `unitPrice` as strings while typing (starting with empty `unitPrice` + inline `R` prefix and `0.00` placeholder) so users can freely backspace, clear fields, and type decimals without fighting a sticky leading `0` (`0500`). Values are safely parsed into numbers for the live preview and `POST /invoices` payload.
   - **Stable React Keys (`useRef` monotonic counter):** Assigns each dynamic line item a unique `key` rather than array `index`, preventing input state bugs when deleting middle rows.
   - **South African Locale & Timezone Details:**
     - `formatZAR`: Uses `en-ZA` locale formatting (`R 1 350,00`) with `whitespace-nowrap` across line totals, preview cards, and table columns so currency figures never break mid-number across two lines.
     - `toLocalISODate`: Computes `YYYY-MM-DD` in local South African Standard Time (`SAST / UTC+2`) instead of UTC `toISOString()` (which displays yesterday's date between midnight and 02:00 SAST), and enforces `min={issueDate}` on `Due Date`.
   - **Live Preview vs Server Truth:** Computes real-time `Subtotal`, `15% SARS VAT` (only on checked `15% VAT` rows), and `Total (ZAR)` as items are edited, then persists via `POST /api/v1/invoices` so PostgreSQL stores the authoritative `BigDecimal` calculation.
   - **Invoice Management Table:** Displays color-coded status pills (`DRAFT`, `SENT`, `PAID`, `OVERDUE`), an inline `<select>` wired to `PATCH /api/v1/invoices/{id}/status` for one-click cash-flow updates, and safe delete confirmation.

---

## 5. Current Repository Structure & Developer Runbook

### Current Folder Layout

```text
mzansiledger/
├── .github/
│   └── copilot-instructions.md       # AI context & non-negotiable engineering rules
├── backend/                          # Spring Boot 4.2.0 (Java 21 target, Maven)
│   ├── pom.xml
│   ├── mvnw / mvnw.cmd
│   └── src/main/
│       ├── java/com/mzansiledger/backend/
│       │   ├── BackendApplication.java
│       │   ├── controller/           # ClientController, InvoiceController, CorsConfig
│       │   ├── dto/                  # 7 Java record Request/Response DTOs
│       │   ├── entity/               # User, Client, Invoice, LineItem, InvoiceStatus
│       │   ├── exception/            # ApiErrorResponse, GlobalExceptionHandler
│       │   ├── repository/           # UserRepository, ClientRepository, InvoiceRepository
│       │   └── service/              # ClientService, InvoiceService (15% BigDecimal VAT)
│       └── resources/
│           ├── application.yml
│           └── db/migration/
│               └── V1__init_schema.sql
├── frontend/                         # React 19 + TypeScript 6 + Vite 7 + Tailwind v4
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx
│       ├── index.css
│       ├── main.tsx
│       ├── api/
│       │   └── client.ts             # Axios instance & typed clientApi / invoiceApi
│       ├── components/
│       │   ├── ClientManager.tsx
│       │   └── InvoiceBuilder.tsx
│       └── types/
│           └── api.ts                # TypeScript interfaces matching backend DTOs
├── docker-compose.yml                # PostgreSQL 16 (mzansiledger-db on port 5432)
└── project-guide.md                  # This living technical & architecture guide
```

### Daily Startup Commands (Windows PowerShell)

```powershell
# 1. Start PostgreSQL 16 in Docker (from repo root)
cd C:\Users\pc\Documents\mzansiledger
docker compose up -d

# 2. Terminal Tab 1 — Start Spring Boot Backend (Port 8080 + Swagger UI)
cd C:\Users\pc\Documents\mzansiledger\backend
.\mvnw.cmd spring-boot:run
# Swagger UI: http://localhost:8080/swagger-ui.html

# 3. Terminal Tab 2 — Start React + Vite Frontend (Port 5173)
cd C:\Users\pc\Documents\mzansiledger\frontend
npm.cmd run dev
# App UI: http://localhost:5173
```

---

## 6. Upcoming Roadmap Sections (Weeks 2–4)

> *These sections will be expanded in full architectural detail as each week is implemented.*

### Week 2 — Authentication, Stateless JWT & Invoice Filtering *(Next Up)*
- *To be documented as implemented:* Spring Security filter chain, BCrypt password hashing, stateless JWT access & refresh tokens (`/api/v1/auth/register`, `/login`, `/refresh`), replacing `DEV_USER_ID` with the authenticated principal, React Auth context + Axios Bearer interceptor, and invoice status filtering.

### Week 3 — SARS Tax Invoice PDFs, VAT Analytics & Scheduled Jobs
- *To be documented as implemented:* Server-side OpenPDF ZAR tax invoice generator, SQL VAT & cash-flow summary endpoints, `@Scheduled` daily overdue status updater, and React dashboard charts.

### Week 4 — Automated Testing, Containerization & CI/CD Deployment
- *To be documented as implemented:* JUnit 5 `BigDecimal` VAT unit tests, MockMvc + Testcontainers PostgreSQL integration suite, production Dockerfiles, GitHub Actions CI workflow, and final deployment.
