# Intermediate review walkthrough

1. Open LastBite and describe how listing surplus meals gives providers a way to make that inventory visible.
2. Show the [architecture diagram](architecture.md). Explain which pieces are running in the local demo and which are prepared for Google Cloud.
3. Open **Sign in**, choose **Food provider**, and submit. Choose **New listing**. Enter a meal name, description, original and discounted price, quantity, and future pickup time.
4. In a separate browser tab, open **Browse food** and find the new listing. Return to the provider dashboard, edit the quantity, and refresh the browsing page to verify the update. Cancel the listing to show it disappears from the public view.
5. Sign out and choose the **Administrator** demo account. Show actual listing counts, recent activity, and the listing management table.
6. Show `GET /api/health`, the JSON API request logs, the two Dockerfiles, and the [Terraform configuration](../infra/).
7. Discuss the [seven professor requirements](../README.md#architecture) and the remaining work below.

## Verification on 8 December 2026

| Check | Result |
| --- | --- |
| API integration | 7 passed. Health, Firestore listing reads and writes, validation, ownership, permissions, cancellation, and sold-out behavior. |
| Chromium browser tests | 4 passed. Mobile browsing, provider create/edit/cancel visible in a separate consumer session, administrator dashboard, and consumer registration. |
| TypeScript and production build | Passed for the contracts, API, and web application. |
| Docker | Both images built with the cloud session's CA mounted for dependency installation. Nginx served the React app and proxied a healthy Express response. The production API rejected demo mode. |
| Terraform | Provider initialized with signature verification. Formatting and validation passed. |
| Live Google Cloud deployment | Pending live Firebase configuration and project access. |

## Roadmap

The next milestones are a verified Cloud Run deployment, provider verification and photos, transactional consumer reservations, QR pickup, expiration, and notifications. Payments, production security hardening, monitoring dashboards, load testing, cost modeling, and CI/CD follow after the reservation workflow is in place.
