# Chalxz REST API

Starter project: Next.js + Supabase + Vercel + ChalxzPay QRIS.

## Included
- Aesthetic purple landing page
- Supabase email/password register and login
- User dashboard starter
- ChalxzPay QRIS create endpoint
- Payment status endpoint
- HMAC-SHA256 webhook verification
- Admin payment-mode endpoint
- Supabase schema and atomic transaction fulfillment function

## 1. Install
```bash
npm install
cp .env.example .env.local
npm run dev
```

## 2. Supabase
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.
3. Copy Project URL and anon key to `.env.local`.
4. Copy service_role key to `SUPABASE_SERVICE_ROLE_KEY` (server only).
5. Configure Auth email confirmation and redirect URLs for local and production domains.

To promote the first admin, update the profile from Supabase SQL Editor using the trusted account UUID:
```sql
update public.profiles set role='admin' where id='YOUR_AUTH_USER_UUID';
```
Never expose service role key in the browser.

## 3. ChalxzPay
Set:
- `CHALXZPAY_API_URL=https://api.chalxz-pay.my.id`
- `CHALXZPAY_API_KEY=...`
- `CHALXZPAY_WEBHOOK_SECRET=...`
- `CHALXZPAY_WEBHOOK_URL=https://api.chalxz.my.id/api/webhook/chalxzpay`

Register webhook URL with the provider's `/api/qris/set-webhook` endpoint. This starter does not auto-register it because the provider API key must remain server-side and the admin should explicitly configure it.

**Important signature note:** provider documentation says HMAC-SHA256 is calculated over `JSON.stringify(req.body.data)`. `CHALXZPAY_WEBHOOK_SECRET` must be the exact signing secret expected by the provider. If provider signs with the API bearer key, set it to the same key. Confirm whether the provider signs the raw JSON bytes or the parsed `data` object; adapt verification if their serialization differs.

## 4. Payment API
Authenticated POST `/api/payment/create`:
```json
{"type":"upgrade","tier":"premium","amount":15000,"platform":"gopay"}
```
or:
```json
{"type":"limit","amount":5000,"platform":"shopee"}
```
The transaction row is created before contacting the gateway. The QRIS response is saved to the matching transaction.

POST `/api/payment/status`:
```json
{"reference_id":"CZ-..."}
```
The status endpoint currently reads the provider status but does not itself fulfill benefits. The webhook is the authoritative fulfillment path. Add an authenticated reconciliation job before production if webhook delivery may fail.

Webhook: POST `/api/webhook/chalxzpay`.

## 5. Vercel
1. Push this repository to GitHub.
2. Import the repository in Vercel.
3. Add every environment variable from `.env.example` in Vercel Project Settings.
4. Add domain `api.chalxz.my.id` to the Vercel project and configure the DNS records Vercel displays.
5. Set Supabase Auth Site URL and redirect URLs to the production domain.

## Production work still required
This is a foundation, not a fully finished commercial platform. Before accepting real payments:
- Add server-side price catalog; never trust `amount`, `tier`, or limit quantity sent by the browser.
- Add admin CRUD pages, user management, endpoint management and secure GitHub upload route.
- Add API-key issuance/rotation and a complete request metering engine.
- Add transactional payment fulfillment/retry queue and reconciliation with `/api/status`.
- Add webhook replay protection/event ledger and confirm signature canonicalization with ChalxzPay.
- Add manual-payment proof upload and admin verification.
- Add subscription duration/renewal policy and expiration scheduler (Vercel Cron).
- Add robust rate limiting, audit logs, tests and monitoring.
