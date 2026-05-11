# Al Kayan Real Estate Office

Full-stack real estate office dashboard for **Al Kayan** with JWT authentication, invitation-only user onboarding, role-based permissions, property CRUD, phone masking, city management, and an Arabic-friendly responsive UI.

## Stack

- Frontend: React, Vite, Tailwind CSS, React Router
- Backend: Node.js, Express, TypeScript
- Database: PostgreSQL with Prisma ORM
- Auth: JWT, bcrypt password hashing, secure invitation tokens

## Quick Start

1. Copy `.env.example` to `.env` and update secrets.
2. Start PostgreSQL:

   ```bash
   docker compose up -d
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Generate the Prisma client, migrate, and seed:

   ```bash
   npm run prisma:generate
   npm run prisma:migrate -- --name init
   npm run prisma:seed
   ```

5. Start both apps:

   ```bash
   npm run dev
   ```

Frontend: `http://localhost:5173`

Backend: `http://localhost:4000`

## Default Data

The seed creates:

- Admin role with all permissions
- Employee role with default operational permissions
- Required cities: El Shorouk, Badr, Obour, Madinaty
- Initial admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`

## Permissions

- `view_properties`
- `add_property`
- `edit_property`
- `delete_property`
- `view_phone_numbers`
- `manage_users`
- `manage_permissions`
- `manage_cities`
- `admin_access`

## Invitation Flow

Admins create users from the dashboard. The API creates a secure one-time invitation token, stores only its SHA-256 hash, and emails an invitation link. If SMTP is not configured in development, the link is logged by the backend and returned in the create-user response for local testing.
