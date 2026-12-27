# Twiggy Genie

Twiggy Genie is an AI-powered food ordering assistant. Users can discover restaurants, explore menus, manage their cart, preview checkout, place orders, track orders, and request cancellations through a conversational interface.

## Architecture

- **Frontend:** React 19, TypeScript, Vite
- **Agent:** Node.js, Express, TypeScript, Google Gemini
- **Tool integration:** Model Context Protocol (MCP)
- **Backend:** Express, TypeScript, REST APIs
- **Database:** PostgreSQL
- **Validation:** Zod
- **Testing:** Vitest and Supertest

### Application flow

React Web Application
        |
        +------> Express API ------> PostgreSQL
        |
        +------> Gemini Agent
                    |
                    +----> MCP Client
                              |
                              +----> MCP Server
                                         |
                                         +----> Express API

The agent starts the MCP server automatically through a standard I/O transport.

## Features

- Restaurant discovery by explicitly provided city
- Restaurant menu browsing
- Dietary and allergen information in menu data
- Cart management
- Checkout preview with pricing and delivery estimate
- Explicit confirmation before placing an order
- Additional confirmation for orders above ₹2,000
- Order tracking
- Order cancellation with confirmation
- User registration and login
- PostgreSQL-backed data storage

## Dataset

The project includes:
- 120 restaurants
- 3,000 dishes
- 40 structured intent examples

Dataset files are in `apps/api/data`.

## Project structure

twiggy-genie/
├── apps/
│   ├── agent/
│   │   ├── src/
│   │   └── .env.example
│   ├── api/
│   │   ├── data/
│   │   ├── src/
│   │   │   ├── config/
│   │   │   ├── controllers/
│   │   │   ├── middleware/
│   │   │   ├── routes/
│   │   │   └── scripts/
│   │   ├── tests/
│   │   └── .env.example
│   ├── mcp-server/
│   │   ├── src/
│   │   └── .env.example
│   └── web/
│       └── src/
├── .gitignore
└── README.md

## Prerequisites

- Node.js and npm
- PostgreSQL
- Google Gemini API key

## Environment configuration

Create local `.env` files from the supplied templates:

```powershell
Copy-Item apps/agent/.env.example apps/agent/.env
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/mcp-server/.env.example apps/mcp-server/.env
```

Update the placeholders with your own configuration. Never commit `.env` files or expose API keys, database passwords, or JWT secrets.

### Agent: `apps/agent/.env`

```env
GEMINI_API_KEY=your_gemini_api_key
```

### API: `apps/api/.env`

```env
PORT=4000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_database_password
DB_NAME=twiggy_genie
JWT_SECRET=replace_with_a_long_random_secret
DELIVERY_FEE=30
```

### MCP server: `apps/mcp-server/.env`

```env
API_BASE_URL=http://localhost:4000
MCP_TEST_EMAIL=your_test_email
MCP_TEST_PASSWORD=your_test_password
```

## Database setup

Create a PostgreSQL database named `twiggy_genie`.

Apply the complete database schema:

```powershell
psql -h localhost -p 5432 -U postgres -d twiggy_genie -f apps/api/src/config/schema.sql
```

Import restaurant and dish data. Run the following from the API directory:

```powershell
cd apps/api
npm install
npm run seed
```

The seed script imports restaurants and dishes from the CSV files.

## Installation

Install dependencies separately in each application:

```powershell
cd apps/api
npm install

cd ../agent
npm install

cd ../mcp-server
npm install

cd ../web
npm install
```

## Running the application

Start the API from `apps/api`:

```powershell
npm run dev
```

API base URL: `http://localhost:4000`

Start the agent from `apps/agent` in another terminal:

```powershell
npm run dev
```

Agent URL: `http://localhost:3001`

The agent automatically launches and connects to the MCP server.

Start the frontend from `apps/web` in another terminal:

```powershell
npm run dev
```

Frontend URL: `http://localhost:5173`

Keep PostgreSQL running while using the application.

## API endpoints

- `/api/health` — health check
- `/api/db-test` — database connectivity check
- `/api/auth` — registration, login, and profile
- `/api/restaurants` — restaurant discovery and menus
- `/api/cart` — cart operations
- `/api/orders` — checkout preview and order operations

Agent conversational endpoint:

- `POST http://localhost:3001/chat`

## Build and test

Run commands from the relevant application directory.

### API

```powershell
npm test
npm run build
```

### Agent

```powershell
npm run build
```

### MCP server

```powershell
npm run build
```

### Web

```powershell
npm run lint
npm run build
```

## Order safety

The backend validates order previews, ownership, expiry, cart contents, and prices before placement. Orders above ₹2,000 require an additional confirmation record. Cancellation is restricted to eligible order statuses and authenticated order owners.

## Notes

- The frontend currently uses local API and agent URLs. Update the configuration before deployment.
- The current setup is intended for local development.
- The 40 intent examples are supplied as a dataset; a separate automated intent-evaluation runner is not currently documented.
- Dietary and allergen information is included in menu data and agent instructions. This does not guarantee medical allergen safety.
