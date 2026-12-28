# EcoLoop API

Backend service for the EcoLoop Smart Waste Collection
& Recycling Platform.

## Production

https://ecoloop-server-rosy.vercel.app

## Stack

- Node.js and Express
- TypeScript
- MongoDB and Mongoose
- Better Auth and JWT
- Stripe
- Cloudinary
- Google Gemini
- Zod validation

## Main API Modules

| Endpoint | Purpose |
|---|---|
| /api/health | Service health |
| /api/auth | Authentication |
| /api/categories | Waste categories |
| /api/areas | Service areas |
| /api/operators | Operator management |
| /api/requests | Customer pickup requests |
| /api/admin/requests | Admin request management |
| /api/operator/requests | Assigned collections |
| /api/payments | Payment processing |
| /api/operator/recycling | Recycling operations |
| /api/admin/recycling-centers | Facility management |
| /api/admin/analytics | Platform analytics |
| /api/customer/analytics | Customer analytics |
| /api/notifications | User notifications |
| /api/ai/chat | EcoAI assistant |

## Local Setup

    git clone https://github.com/ikhoanulislam/ecoloop-server.git
    cd ecoloop-server
    npm install

Configure environment variables using `.env.example`.

Never commit database credentials, authentication secrets,
Stripe secrets or external API keys.

    npm run dev

## Verification

    npm run typecheck
    npm run build

Automated test scripts are available in the scripts directory.

## Request Lifecycle

REQUESTED
  -> APPROVED
  -> SCHEDULED
  -> COLLECTED
  -> AWAITING_PAYMENT
  -> PAID
  -> COMPLETED

Eligible requests may also be rejected or cancelled.

## Data Integrity

- Server-side authorization
- Request ownership validation
- Verified payment settlement
- Historical pricing snapshots
- Transactional recycling completion
- Duplicate record prevention
- Historical dependency protection

MongoDB transaction workflows require a replica set.

Permanent deletion is restricted to protect historical data.

## Frontend

https://ecoloop-client-ten.vercel.app

## Developer

IKHOANUL ISLAM
