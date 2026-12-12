# MzansiLedger — Project Context & Engineering Rules

## 1. Product Goal
MzansiLedger is a South African SME & Freelancer Invoice, 15% VAT, and Cash-Flow Tracker.
- Currency: South African Rand (ZAR / R).
- Standard VAT Rate: 15% (0.15).
- Money Precision: ALWAYS use `java.math.BigDecimal` with `RoundingMode.HALF_UP` (scale 2) on the backend. NEVER use `double` or `float` for money, prices, or VAT.

## 2. Tech Stack
- Backend: Java 21, Spring Boot 3.x (Spring Web, Spring Data JPA, Bean Validation, Spring Security in Week 2), PostgreSQL 16, Flyway migrations, OpenPDF (Week 3), Springdoc OpenAPI.
- Frontend: React 18+, TypeScript (strict mode), Vite, Tailwind CSS, Axios.
- Infrastructure: Docker Compose (PostgreSQL 16), GitHub Actions CI.

## 3. Non-Negotiable Architecture Rules
- `spring.jpa.hibernate.ddl-auto` MUST be `validate`. All schema changes go through Flyway SQL scripts in `backend/src/main/resources/db/migration/V{N}__{description}.sql`.
- Controllers must NEVER expose JPA entities directly; always use Request/Response DTOs (Java `record`s preferred).
- Use `@RestControllerAdvice` for global exception handling returning consistent JSON error responses (`status`, `message`, `timestamp`, `errors`).
- Week 1 Auth Rule: Do NOT implement Spring Security/JWT in Week 1. Use a seeded default dev user UUID (`00000000-0000-0000-0000-000000000001`) in services so all queries already filter by `user_id` and Week 2 JWT integration is a clean swap.

## 4. Core Database Schema (4 Tables)
1. `users`: `id` (UUID PK), `email` (VARCHAR UNIQUE NOT NULL), `password_hash` (VARCHAR NOT NULL), `business_name` (VARCHAR NOT NULL), `vat_number` (VARCHAR), `created_at` (TIMESTAMPTZ)
2. `clients`: `id` (UUID PK), `user_id` (UUID FK -> users), `name` (VARCHAR NOT NULL), `email` (VARCHAR), `phone` (VARCHAR), `address` (TEXT), `vat_number` (VARCHAR), `created_at` (TIMESTAMPTZ)
3. `invoices`: `id` (UUID PK), `user_id` (UUID FK -> users), `client_id` (UUID FK -> clients), `invoice_number` (VARCHAR NOT NULL), `status` (VARCHAR: DRAFT | SENT | PAID | OVERDUE), `issue_date` (DATE NOT NULL), `due_date` (DATE NOT NULL), `subtotal` (NUMERIC(12,2)), `vat_amount` (NUMERIC(12,2)), `total_amount` (NUMERIC(12,2)), `notes` (TEXT), `created_at` (TIMESTAMPTZ), `updated_at` (TIMESTAMPTZ). Unique constraint on `(user_id, invoice_number)`.
4. `line_items`: `id` (UUID PK), `invoice_id` (UUID FK -> invoices ON DELETE CASCADE), `description` (VARCHAR NOT NULL), `quantity` (NUMERIC(10,2) NOT NULL), `unit_price` (NUMERIC(12,2) NOT NULL), `vat_applicable` (BOOLEAN NOT NULL DEFAULT TRUE), `line_total` (NUMERIC(12,2) NOT NULL)

## 5. 4-Week Roadmap
- Week 1: Docker Postgres, Flyway `V1__init_schema.sql`, Entities, Repositories, Services (15% VAT calculation), CRUD REST Controllers, Global Exception Handler, React+TS Client & Invoice UI.
- Week 2: Spring Security + stateless JWT (`register`, `login`, `refresh`), Bean Validation, React Auth & status filters.
- Week 3: Server-side OpenPDF ZAR tax invoice PDF endpoint, SQL VAT summary aggregation, `@Scheduled` daily overdue checker, React dashboard charts.
- Week 4: JUnit 5 + MockMvc + Testcontainers tests, Dockerfile, deployment, README + demo video.