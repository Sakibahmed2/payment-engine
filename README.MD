# Payment Engine

A multi-project SSLCommerz payment gateway engine with license verification authentication, built with **TypeScript**, **Express**, and **MongoDB**.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Tech Stack](#tech-stack)
3. [Project Structure](#project-structure)
4. [Local Setup](#local-setup)
5. [Environment Variables](#environment-variables)
6. [API Reference & Postman Testing Guide](#api-reference--postman-testing-guide)
   - [Step 1 — Admin Login](#step-1--admin-login)
   - [Step 2 — Create a Project](#step-2--create-a-project)
   - [Step 3 — List Projects](#step-3--list-projects)
   - [Step 4 — Initiate a Payment](#step-4--initiate-a-payment)
   - [Step 5 — Complete Payment on Gateway](#step-5--complete-payment-on-gateway)
   - [Step 6 — SSLCommerz Callbacks](#step-6--sslcommerz-callbacks)
   - [Step 7 — Query Payments](#step-7--query-payments)
7. [Postman Environment Setup](#postman-environment-setup)
8. [Payment Flow Diagram](#payment-flow-diagram)
9. [Security Design](#security-design)
10. [Gateway Account Setup Guide](#gateway-account-setup-guide)

---

## Architecture Overview

```
Client App
    │
    │  x-access-token / x-client-secret (headers)
    ▼
Payment Engine  ──────────────────▶  SSLCommerz Gateway
    │                                        │
    │  Saves pending transaction             │  POST /success | /fail | /cancel
    ◀────────────────────────────────────────┘
    │
    │  Validates, updates status
    │  Redirects user → Client Frontend URL
    ▼
MongoDB (transactions, projects, admin)
```

---

## Tech Stack

| Layer         | Technology           |
| ------------- | -------------------- |
| Runtime       | Node.js + TypeScript |
| Framework     | Express v5           |
| Database      | MongoDB + Mongoose   |
| Auth (Admin)  | JWT (HS256)          |
| Auth (Client) | License verification |
| Validation    | Zod v4               |
| Password      | bcryptjs (12 rounds) |
| Keys          | crypto.randomBytes   |

---

## Project Structure

```
src/
├── controllers/
│   ├── admin.controller.ts
│   ├── project.controller.ts
│   └── payment.controller.ts
├── interfaces/                 # TypeScript type definitions
├── middlewares/
│   ├── auth.middleware.ts      # JWT admin auth
│   ├── license.auth.middleware.ts  # License auth
│   ├── globalErrorHandler.ts
│   └── validate.request.ts
├── models/                     # Mongoose schemas
├── routes/
│   ├── admin.route.ts
│   ├── project.route.ts
│   └── payment.route.ts
├── services/
│   ├── admin.service.ts
│   ├── project.service.ts
│   ├── payment.service.ts
│   └── sslcommerz.service.ts
├── utils/
│   ├── generateKeys.ts         # Crypto-secure key generation
│   ├── jwt.ts
│   ├── payment.utils.ts
│   ├── seedAdmin.ts
│   └── sendResponse.ts
├── validations/
│   ├── project.validation.ts
│   └── payment.validation.ts
├── app.ts
└── server.ts
```

---

## Local Setup

### Prerequisites

- Node.js ≥ 18
- MongoDB running locally or a MongoDB Atlas URI

### Install & Run

```bash
# 1. Clone the repo
git clone https://github.com/inktechs/payment-engine.git
cd payment-engine

# 2. Install dependencies
npm install

# 3. Create your .env file
cp .env.example .env
# Edit .env with your values (see Environment Variables section)

# 4. Start the development server
npm run dev
```

The server runs on `http://localhost:5000` by default.

On first start the server **auto-seeds** a default admin account using the credentials set in your `.env` file.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in each value:

```env
PORT=5000
NODE_ENV=development
DB_URL=mongodb://localhost:27017/payment-engine

# Public URL of this server (used to build SSLCommerz callback URLs)
# For local testing use ngrok: https://xxxx.ngrok.io
SERVER_URL=http://localhost:5000

JWT_SECRET=your_long_random_secret_here
JWT_EXPIRES_IN=7d

# Default admin seeded on first launch
ADMIN_NAME=Admin User
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=ChangeMe@2024

# Auth engine / license verification
AUTH_ENGINE_BASE=http://localhost:3000

# Optional: values to use in Postman or client environments
AUTH_ENGINE_ACCESS_TOKEN=your_access_token
AUTH_ENGINE_CLIENT_SECRETE=your_client_secret
```

> **Important:** `SERVER_URL` must be publicly reachable by SSLCommerz when testing callbacks.

---

## API Reference & Postman Testing Guide

**Base URL:** `{{BASE_URL}}` → set to `http://localhost:5000` in Postman environment.

All JSON request bodies must include the header:

```
Content-Type: application/json
```

---

### Step 1 — Admin Login

Obtain a JWT token to manage projects.

| Field  | Value                            |
| ------ | -------------------------------- |
| Method | `POST`                           |
| URL    | `{{BASE_URL}}/api/v1/auth/login` |
| Auth   | None                             |

**Request Body:**

```json
{
  "email": "admin@example.com",
  "password": "ChangeMe@2024"
}
```

**Success Response `200`:**

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Admin logged in successfully!",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

> **Postman tip:** In the **Tests** tab of this request, add:
>
> ```js
> pm.environment.set("ADMIN_TOKEN", pm.response.json().data.token);
> ```
>
> This saves the token automatically for all subsequent requests.

---

### Step 2 — Create a Project

Register a client application and generate its API keys.

| Field  | Value                                   |
| ------ | --------------------------------------- |
| Method | `POST`                                  |
| URL    | `{{BASE_URL}}/api/v1/projects`          |
| Auth   | `Authorization: Bearer {{ADMIN_TOKEN}}` |

**Request Body:**

```json
{
  "projectName": "Demo Shop",
  "sslStoreId": "testbox",
  "sslStorePass": "qwerty",
  "sslPaymentApi": "https://sandbox.sslcommerz.com/gwprocess/v4/api.php",
  "sslValidationApi": "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php",
  "successUrl": "https://my-frontend.com/payment/success",
  "failUrl": "https://my-frontend.com/payment/fail",
  "cancelUrl": "https://my-frontend.com/payment/cancel"
}
```

> **SSLCommerz sandbox credentials:** Use `testbox` / `qwerty` for sandbox testing.  
> Get your own sandbox credentials at https://developer.sslcommerz.com/registration/

**Success Response `201`:**

```json
{
  "success": true,
  "statusCode": 201,
  "message": "Project created successfully. Save the secretKey — it will not be shown again.",
  "data": {
    "projectName": "Demo Shop",
    "projectId": "proj_2c1a5f45a3073b6858cc8a67",
    "clientKey": "ck_a3f2b78c1d4e5f6a7b8c9d0e",
    "secretKey": "sk_4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d9c..."
  }
}
```

> ⚠️ **The `secretKey` is shown ONLY once.** Copy and save it immediately.

---

### Step 3 — List Projects

View all projects created by the logged-in admin.

| Field  | Value                                   |
| ------ | --------------------------------------- |
| Method | `GET`                                   |
| URL    | `{{BASE_URL}}/api/v1/projects`          |
| Auth   | `Authorization: Bearer {{ADMIN_TOKEN}}` |

**Optional Query Params:**

| Param         | Example        | Description                  |
| ------------- | -------------- | ---------------------------- |
| `projectName` | `Demo Shop`    | Case-insensitive name search |
| `projectId`   | `proj_2c1a...` | Exact project ID filter      |

**Success Response `200`:**

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Projects retrieved successfully",
  "data": [
    {
      "_id": "...",
      "projectName": "Demo Shop",
      "projectId": "proj_2c1a5f45a3073b6858cc8a67",
      "clientKey": "ck_a3f2b78c1d4e5f6a7b8c9d0e",
      "isActive": true,
      "sslStoreId": "testbox",
      "sslPaymentApi": "https://sandbox.sslcommerz.com/...",
      "sslValidationApi": "https://sandbox.sslcommerz.com/...",
      "successUrl": "https://my-frontend.com/payment/success",
      "failUrl": "https://my-frontend.com/payment/fail",
      "cancelUrl": "https://my-frontend.com/payment/cancel",
      "createdAt": "2026-03-09T08:00:00.000Z"
    }
  ]
}
```

> Note: `secretKey` and `sslStorePass` are **never returned** in list responses.

---

### Step 4 — Initiate a Payment

Called by a **client application** using license verification headers to start a payment.

| Field  | Value                                    |
| ------ | ---------------------------------------- |
| Method | `POST`                                   |
| URL    | `{{BASE_URL}}/api/v1/payment/create`     |
| Auth   | License verification headers (see below) |

**Required Headers:**

| Header            | Value               |
| ----------------- | ------------------- |
| `x-access-token`  | `{{ACCESS_TOKEN}}`  |
| `x-client-secret` | `{{CLIENT_SECRET}}` |
| `Content-Type`    | `application/json`  |

If you have multiple projects, also send `x-project-id` to select which project to charge.

**Project selection rules:**

The payment engine resolves the project in this order:

1. `x-project-id` header (highest priority)
2. `projectId` or `projects` data returned by the license verification response
3. A single project matched by `assignedUserId` or `assignedUserEmail`

If multiple projects match, the API returns `400` and asks for `x-project-id`. If no project matches, it returns `404` and asks you to link the license to a project.

**Request Body:**

```json
{
  "amount": 250.5,
  "customerName": "John Doe",
  "customerEmail": "john@example.com",
  "customerPhone": "+8801712345678"
}
```

**Field Rules:**

| Field           | Type   | Rules                     |
| --------------- | ------ | ------------------------- |
| `amount`        | number | Positive number, required |
| `customerName`  | string | Non-empty, required       |
| `customerEmail` | string | Valid email, required     |
| `customerPhone` | string | Non-empty, required       |

**Success Response `200`:**

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Payment initiated successfully",
  "data": {
    "transactionId": "txn_1773046423271_10e3b54fefd1",
    "gatewayUrl": "https://sandbox.sslcommerz.com/EasyCheckOut/testcdef27f7b1571..."
  }
}
```

> The transaction is saved in MongoDB with `status: "pending"`.

---

### Step 5 — Complete Payment on Gateway

1. Copy the `gatewayUrl` from the Step 4 response.
2. Open it in a **browser**.
3. Complete the payment using SSLCommerz sandbox test cards:

**Test Card (Visa):**

| Field       | Value              |
| ----------- | ------------------ |
| Card Number | `4111111111111111` |
| Expiry      | Any future date    |
| CVV         | `123`              |
| OTP         | `123456`           |

**Test bKash:** Use any valid-format mobile number and PIN `12345`.

After completing/failing/cancelling in the browser, SSLCommerz will POST to your server's callback endpoints automatically (`/payment/success`, `/payment/fail`, `/payment/cancel`). Your server then redirects the user to the appropriate frontend URL.

---

### Step 6 — SSLCommerz Callbacks

These endpoints are called **by SSLCommerz**, not directly by your team. However you can simulate them manually in Postman for testing.

> ⚠️ These endpoints receive `application/x-www-form-urlencoded` POST data, not JSON.

#### Simulate Success Callback

| Field  | Value                                 |
| ------ | ------------------------------------- |
| Method | `POST`                                |
| URL    | `{{BASE_URL}}/api/v1/payment/success` |
| Auth   | None                                  |

In Postman → Body → select **x-www-form-urlencoded**:

| Key       | Value                                         |
| --------- | --------------------------------------------- |
| `tran_id` | `txn_1773046423271_10e3b54fefd1`              |
| `val_id`  | `260309XXXXXXXXXXXXXXXXX` _(from SSLCommerz)_ |

When the server receives a valid `val_id`, it calls SSLCommerz's validation API. If valid, the transaction status is updated to `success` and the user is redirected to the project's `successUrl`.

> **In sandbox testing:** A real `val_id` is only provided by SSLCommerz after a real sandbox payment. To test this at unit level, complete an actual payment via the gateway URL in the browser.

#### Simulate Fail Callback

| Field  | Value                              |
| ------ | ---------------------------------- |
| Method | `POST`                             |
| URL    | `{{BASE_URL}}/api/v1/payment/fail` |

Body (x-www-form-urlencoded):

| Key       | Value                            |
| --------- | -------------------------------- |
| `tran_id` | `txn_1773046423271_10e3b54fefd1` |

#### Simulate Cancel Callback

| Field  | Value                                |
| ------ | ------------------------------------ |
| Method | `POST`                               |
| URL    | `{{BASE_URL}}/api/v1/payment/cancel` |

Body (x-www-form-urlencoded):

| Key       | Value                            |
| --------- | -------------------------------- |
| `tran_id` | `txn_1773046423271_10e3b54fefd1` |

---

### Step 7 — Query Payments

Both endpoints require the license headers (`x-access-token`, `x-client-secret`).

#### List all payments for a project

| Field  | Value                              |
| ------ | ---------------------------------- |
| Method | `GET`                              |
| URL    | `{{BASE_URL}}/api/v1/payment/list` |

**Success Response `200`:**

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Payments retrieved successfully",
  "data": [
    {
      "_id": "...",
      "transactionId": "txn_1773046423271_10e3b54fefd1",
      "projectId": "proj_2c1a5f45a3073b6858cc8a67",
      "amount": 250.5,
      "currency": "BDT",
      "status": "success",
      "customerName": "John Doe",
      "customerEmail": "john@example.com",
      "customerPhone": "+8801712345678",
      "paidAt": "2026-03-09T09:15:00.000Z",
      "createdAt": "2026-03-09T08:53:43.571Z"
    }
  ]
}
```

#### Get single payment status

| Field  | Value                                               |
| ------ | --------------------------------------------------- |
| Method | `GET`                                               |
| URL    | `{{BASE_URL}}/api/v1/payment/status/:transactionId` |

**Example:** `GET /api/v1/payment/status/txn_1773046423271_10e3b54fefd1`

**Success Response `200`:**

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Payment retrieved successfully",
  "data": {
    "transactionId": "txn_1773046423271_10e3b54fefd1",
    "amount": 250.5,
    "currency": "BDT",
    "status": "success",
    "customerName": "John Doe",
    "paidAt": "2026-03-09T09:15:00.000Z"
  }
}
```

---

## Postman Environment Setup

Create a Postman Environment called **"Payment Engine"** with these variables:

| Variable        | Initial Value           | Description                   |
| --------------- | ----------------------- | ----------------------------- |
| `BASE_URL`      | `http://localhost:5000` | Server base URL               |
| `ADMIN_TOKEN`   | _(empty)_               | Auto-filled after admin login |
| `ACCESS_TOKEN`  | _(empty)_               | License access token          |
| `CLIENT_SECRET` | _(empty)_               | License client secret         |
| `PROJECT_ID`    | _(empty)_               | Optional project selector     |

---

## Payment Flow Diagram

```
[Client App]
    │
    │  POST /api/v1/payment/create
    │  Headers: x-access-token, x-client-secret
    │  Body: amount, customerName, customerEmail, customerPhone
    ▼
[Payment Engine]
  │  ① Verifies license via auth engine and resolves project
    │  ② Calls SSLCommerz initiation API
    │  ③ Stores transaction (status: pending)
    │  ④ Returns { transactionId, gatewayUrl }
    ▼
[Client App redirects user to gatewayUrl in browser]
    │
    ▼
[SSLCommerz Gateway — user completes payment]
    │
    │  POST /api/v1/payment/success  (or /fail or /cancel)
    │  Body: tran_id, val_id  (form-encoded)
    ▼
[Payment Engine]
    │  ① Finds transaction by tran_id
    │  ② For success: calls SSLCommerz Validation API with val_id
    │  ③ If VALID → status: success, paidAt recorded
    │  ④ If NOT VALID → status: failed
    │  ⑤ Redirects browser → project's successUrl / failUrl / cancelUrl
    ▼
[Client Frontend — shows payment result to user]
```

---

## Gateway Account Setup Guide

For complete, beginner-friendly account setup instructions (including screenshot placeholders) for Stripe, SSLCommerz, bKash, and NOWPayments, see:

- [docs/payment-gateway-setup-guide.md](docs/payment-gateway-setup-guide.md)

---

## Getting Started

Prerequisites:

- Node.js 23+ (or a compatible LTS)

Quick start:

1. Install dependencies

```
npm install
```

2. Run in development (adjust script to your project if different)

```
npm run dev
```

3. Build and start

```
npm run build
npm start
```

Environment:

- Configure environment variables as needed (see [src/config/env.ts](src/config/env.ts)).

Project structure and responsibilities are small and focused. If you'd like, I can:

- add a sample `.env.example`
- add `scripts` to `package.json` for common tasks
- add a short API reference to this README

## Contributing

- Open issues or submit PRs for fixes and features.

## License

- (Add project license here)
