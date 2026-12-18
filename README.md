# MzansiLedger (Work in Progress — Week 1 of 4)

MzansiLedger is an invoice, 15% South African VAT, and cash-flow tracking web application for SMEs and freelancers billing in South African Rand (ZAR). Built with Spring Boot 4.2, PostgreSQL 16, and React 19 + TypeScript, it enforces exact server-side `BigDecimal` tax math and Flyway-managed schema validation.

**[Project Guide](./project-guide.md)** · **Demo Media:** `TODO (./docs/demo.gif planned for Week 4)`

> **Project Status:** Active 4-week capstone build. **Week 1 is complete** (PostgreSQL + Flyway schema, client/invoice CRUD REST API, server-side 15% VAT engine, and React UI). Authentication (Week 2), PDF generation and VAT summaries (Week 3), and Testcontainers + Docker deployment (Week 4) are in progress.

## Key Features

- **SME Client Management:** Create, edit, list, and delete client records with SARS VAT numbers (`max 50` chars), contact details, and billing addresses; blocks deleting clients who already have linked invoices (`HTTP 409`).
- **Server-Side 15% ZAR VAT Engine:** Calculates line totals, subtotals, 15% VAT on taxable items (`vatApplicable = true`), and grand totals on the server using `BigDecimal` (`new BigDecimal("0.15")`, `RoundingMode.HALF_UP`, scale `2`).
- **Collision-Safe Invoice Numbering:** Accepts custom invoice numbers (enforced unique per user via `uq_user_invoice_number`) or auto-generates sequential `INV-0001` identifiers when omitted.
- **Invoice Lifecycle & Live Preview UI:** Dynamic React line-item builder with live ZAR (`en-ZA`) preview, per-item 15% VAT toggles, inline status updates (`DRAFT`, `SENT`, `PAID`, `OVERDUE`), and local SAST calendar date defaults.
- **Uniform Validation & Error Contract:** Jakarta Bean Validation and `@RestControllerAdvice` return structured JSON error responses (`status`, `message`, `timestamp`, `errors`) across `400`, `404`, `409`, and `500` responses.

## Architecture & Tech Stack

The React frontend communicates with the Spring Boot REST API (`/api/v1`) over Axios with CORS restricted to `http://localhost:5173`. Controllers accept and return immutable Java `record` DTOs rather than JPA entities—`InvoiceRequest` intentionally omits `subtotal`, `vatAmount`, and `totalAmount` so clients cannot tamper with financial totals. Hibernate runs with `ddl-auto: validate` and `open-in-view: false`, relying exclusively on Flyway SQL migrations for schema changes and `@EntityGraph(attributePaths = {"client", "lineItems"})` inside `@Transactional` service methods to prevent `N+1` queries. See [project-guide.md](./project-guide.md) for deep architectural notes.

- **Frontend / UI:** React 19.3, TypeScript 6.0 (strict mode), Vite 7.3 (`@rollup/wasm-node` 4.x override), Tailwind CSS 4.3, Axios 1.22
- **Backend / Core:** Java 21 target (Maven Wrapper), Spring Boot 4.2.0 (WebMVC, Data JPA / Hibernate 7.4, Bean Validation, Flyway), Springdoc OpenAPI 3.3.0
- **Database / Storage:** PostgreSQL 16 (`postgres:16-alpine` via Docker Compose), Flyway SQL migrations

## Getting Started

### Prerequisites

- **JDK 21+** (project sets `<java.version>21</java.version>` in `backend/pom.xml`; tested on JDK 25)
- **Node.js 20.19+ or 22.12+** and `npm`
- **Docker Desktop** (or a local PostgreSQL 16 instance on port `5432`)

### Local Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/aetshutse/MzansiLedger.git
   cd MzansiLedger
   ```
2. Start PostgreSQL 16 via Docker Compose (`POSTGRES_DB=mzansiledger`, `POSTGRES_USER=postgres`, `POSTGRES_PASSWORD=postgres` on port `5432`):
   ```bash
   docker compose up -d
   ```
3. Start the Spring Boot backend (applies `backend/src/main/resources/db/migration/V1__init_schema.sql` automatically via Flyway and listens on `http://localhost:8080`):
   ```powershell
   cd backend
   .\mvnw.cmd spring-boot:run
   ```
   *(On macOS/Linux, run `./mvnw spring-boot:run`.)*
4. Install frontend dependencies and start the Vite dev server on `http://localhost:5173`:
   ```powershell
   cd ../frontend
   npm.cmd install
   npm.cmd run dev
   ```
   *(On macOS/Linux, use `npm install` and `npm run dev`.)*

## API / Usage Overview

Interactive OpenAPI documentation is served locally at `http://localhost:8080/swagger-ui.html` (`/v3/api-docs`).

| Method | Endpoint | Purpose | Limits / Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/clients` | List all clients ordered newest-first | Scoped to active `user_id` |
| `GET` | `/api/v1/clients/{id}` | Fetch a single client by UUID | Returns `404` if missing |
| `POST` | `/api/v1/clients` | Create a client | `name` required (`<= 255` chars), valid `email`, `phone`/`vatNumber` `<= 50` chars |
| `PUT` | `/api/v1/clients/{id}` | Update a client | Same validation rules as `POST` |
| `DELETE` | `/api/v1/clients/{id}` | Delete a client | Returns `409` if client has existing invoices (`ON DELETE RESTRICT`) |
| `GET` | `/api/v1/invoices` | List all invoices with line items | Uses `@EntityGraph` single-query join |
| `GET` | `/api/v1/invoices/{id}` | Fetch a single invoice by UUID | Includes nested `lineItems` and `clientName` |
| `POST` | `/api/v1/invoices` | Create an invoice and calculate 15% VAT | `>= 1` line item, `quantity >= 0.01`, `unitPrice >= 0.00`, `dueDate >= issueDate` |
| `PUT` | `/api/v1/invoices/{id}` | Replace invoice details and recalculate totals | Enforces unique `(user_id, invoice_number)` (`409` on duplicate) |
| `PATCH` | `/api/v1/invoices/{id}/status` | Update invoice status | `DRAFT`, `SENT`, `PAID`, or `OVERDUE` |
| `DELETE` | `/api/v1/invoices/{id}` | Delete an invoice | Cascades deletion to child `line_items` |

Example `POST /api/v1/invoices` request and server-computed 15% VAT response:

```json
{
  "clientId": "8f14e45f-ceea-467a-9538-8276b20b4f21",
  "issueDate": "2026-12-18",
  "dueDate": "2027-01-18",
  "status": "SENT",
  "lineItems": [
    { "description": "Website Redesign", "quantity": 2, "unitPrice": 500.00, "vatApplicable": true },
    { "description": "Domain Reimbursement", "quantity": 1, "unitPrice": 200.00, "vatApplicable": false }
  ]
}
```

```json
{
  "invoiceNumber": "INV-0001",
  "status": "SENT",
  "subtotal": 1200.00,
  "vatAmount": 150.00,
  "totalAmount": 1350.00
}
```

## Checks & Testing

- `.\mvnw.cmd test` *(in `backend/`, or `./mvnw test` on macOS/Linux)* — Runs JUnit 5 `BackendApplicationTests` (`contextLoads`); currently requires the local PostgreSQL container running on `localhost:5432` to pass Flyway and Hibernate schema validation.
- `npm.cmd run lint` *(in `frontend/`, or `npm run lint`)* — Runs ESLint 10 (`typescript-eslint`, `react-hooks`, `react-refresh`) across `frontend/src`.
- `npm.cmd run build` *(in `frontend/`, or `npm run build`)* — Runs strict TypeScript project build (`tsc -b`) followed by `vite build`.

## Limitations & Future Improvements

- **Hardcoded Week 1 User Scope (No Auth Yet):** All queries currently scope to a seeded development user (`00000000-0000-0000-0000-000000000001`) without Spring Security. Stateless JWT authentication (`register`, `login`, `refresh`) and BCrypt password hashing are scheduled for **Week 2**.
- **No Tax Invoice PDF Export or Overdue Automation Yet:** Invoices are currently managed via JSON/UI only, and `OVERDUE` status is set manually. Server-side OpenPDF generation, SQL VAT summary endpoints, and a `@Scheduled` overdue job are scheduled for **Week 3**.
- **Integration Tests Require Live Local Postgres:** The backend test suite does not yet spin up ephemeral database containers or CI workflows. MockMvc + Testcontainers integration tests, application Dockerfiles, and GitHub Actions CI are scheduled for **Week 4**.

## License & Attribution

- **License:** `TODO` — No `LICENSE` file has been added to this repository yet.
- **Context:** Built from scratch as Project 1 of a 4-week Spring Boot & React capstone specification.
