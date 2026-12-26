# KAKU SMS Dashboard — Demo

This repository currently serves a **static demonstration dashboard** through Cloudflare Workers.

## Deployment

- Cloudflare Worker: `kaku-sms`
- Production branch: `main`
- Root directory: `/`
- Deploy command: `npx wrangler deploy`
- Static assets: `demo/` (configured in `wrangler.toml`)

A push to the connected production branch should trigger a Cloudflare Workers Build.

## Demo-only scope

The dashboard uses synthetic sample data for interface demonstrations. It does not connect to Firebase, send SMS messages, collect real OTPs, or expose authentication codes. Do not add real users' phone numbers, credentials, or verification codes to the demo.
