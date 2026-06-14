# Zuri Channel Stub

> A standalone Express.js service that simulates real messaging channel delivery — WhatsApp, Email, and SMS — with realistic async callbacks, retry logic, and idempotent event handling.

**Live URL**: https://channel-stub-production.up.railway.app
**Health check**: https://channel-stub-production.up.railway.app/health
**Part of**: [Zuri CRM](https://github.com/aryantomarrr/zuri-crm)

---

## Overview

The channel stub is a completely separate service from the CRM. It runs on its own domain, its own server, its own deployment — mirroring how real messaging infrastructure works.

A CRM never sends messages directly. It dispatches to a channel provider (Twilio, SendGrid, WhatsApp Business API) and receives asynchronous delivery receipts via webhooks. This stub simulates that entire lifecycle without requiring real API keys or real phone numbers.

---

## How It Works

### 1. CRM dispatches a message

When a campaign launches, the CRM fires a `POST /send` for each campaign member:

```json
{
  "campaignMemberId": "cmq123...",
  "recipient": "+91-9999999999",
  "message": "Hi Priya! We missed you at Zuri...",
  "channel": "WhatsApp",
  "crmReceiptUrl": "https://zuri-crm.vercel.app/api/receipt"
}
```

The stub immediately returns `202 Accepted`. Delivery simulation happens asynchronously in the background.

### 2. Stub simulates the delivery lifecycle

Events fire in the correct sequence with realistic timing:

```
sent → delivered → read → clicked → order_placed
```

A message can never be `clicked` before it is `delivered`. The sequence is enforced.

### 3. Stub fires callbacks back to the CRM

After each event, the stub posts to the `crmReceiptUrl` provided in the original dispatch:

```json
{
  "campaignMemberId": "cmq123...",
  "eventType": "delivered"
}
```

The CRM's `/api/receipt` endpoint receives this and stores the event in the `comm_events` table.

---

## Delivery Rates

Based on real industry benchmarks for Indian DTC brands:

| Channel   | Delivered | Read | Clicked | Converted |
|-----------|-----------|------|---------|-----------|
| WhatsApp  | 91%       | 68%  | 22%     | 5%        |
| Email     | 88%       | 35%  | 9%      | 3%        |
| SMS       | 94%       | 45%  | 12%     | 4%        |

---

## Retry Logic

If a callback to the CRM fails — network error, timeout, or 5xx response — the stub retries up to 3 times with exponential backoff:

| Attempt | Delay       |
|---------|-------------|
| 1       | Immediate   |
| 2       | 1s later    |
| 3       | 2s later    |
| 4       | 3s later    |

After 3 failed retries, the event is dropped. In production, this would go to a dead letter queue.

---

## Idempotency

The CRM's receipt API enforces a unique constraint on `(campaignMemberId, eventType)`. Duplicate callbacks are silently ignored — delivery counts are never corrupted. The stub can retry freely without risk of double-counting.

---

## API Reference

### `POST /send`

Accepts a campaign dispatch. Returns `202` immediately; delivery simulation runs async.

**Request body:**
```json
{
  "campaignMemberId": "string",
  "recipient": "string",
  "message": "string",
  "channel": "WhatsApp | Email | SMS",
  "crmReceiptUrl": "string"
}
```

**Response:**
```json
{ "status": "queued", "campaignMemberId": "cmq123..." }
```

---

### `GET /health`

Returns service status.

```json
{ "status": "ok", "service": "zuri-channel-stub" }
```

---

## Local Development

```bash
# Clone the CRM repo (channel stub lives inside)
git clone https://github.com/aryantomarrr/zuri-crm
cd channel-stub

# Install dependencies
npm install

# Start the stub
npx ts-node index.ts
# Runs on http://localhost:4000
```

Set the following in your CRM `.env`:

```env
CHANNEL_STUB_URL=http://localhost:4000
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## Why a Separate Service?

Real messaging providers — Twilio, WhatsApp Business API, SendGrid — are independent third-party services with their own uptime, rate limits, and retry policies. Tight coupling between a CRM and its delivery layer is an antipattern.

By deploying the stub as a fully independent service with its own domain, the architecture mirrors production exactly. Swapping this stub for a real Twilio integration requires changing exactly one environment variable: `CHANNEL_STUB_URL`.

---

## Tech Stack

| Layer     | Choice                    |
|-----------|---------------------------|
| Runtime   | Node.js + TypeScript      |
| Framework | Express.js                |
| Deploy    | Railway                   |
| Port      | 8080 (Railway) / 4000 (local) |
