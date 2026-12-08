# LastBite

LastBite gives surplus meals from local kitchens, bakeries, and shops a second chance. This first three-week milestone follows a meal from a provider's dashboard to the public listings. Providers can edit quantities and cancel listings. Administrators can manage listings and see the latest listing activity.

## Run locally

From the repository root, with Node.js 24.12 or later and Java 25 installed:

```bash
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. The API listens on port 4100. The command starts Firebase Auth and Firestore emulators for `demo-lastbite`, seeds clearly labeled demo data, and starts the web app and API. In **Sign in**, choose **Food provider** or **Administrator** to fill in the demo account, then submit. Data resets between emulator runs.

The standard Firebase CLI downloads the Firestore emulator on first use. If the Google Cloud CLI Firestore component is already installed, you can set `LASTBITE_CLOUD_FIRESTORE_JAR` to its `cloud-firestore-emulator.jar` before running `npm run dev` or `npm test`. Set `JAVA_HOME` if an alternate Java runtime is required.

```bash
npx playwright install chromium       # Or set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to installed Chromium
npm run typecheck
npm run build
npm test                             # Stop npm run dev first so the test emulators can use the ports
```

The test command exercises emulator-backed API calls and runs the web workflow in Chromium. To capture browser screenshots during a run, set `LASTBITE_SCREENSHOTS_DIR` to an output directory. See the [review walkthrough](docs/review.md) and [cloud setup](docs/deployment.md).

## Architecture

- **Current.** React, TypeScript, and Tailwind CSS render the landing, sign-in, provider, administrator, and public browsing pages. An Express API reads and writes Firestore using the Admin SDK. In development the app uses the Firebase Auth and Firestore emulators. Vite proxies same-origin API calls.
- **Limitations and remaining work.** Cloud Run images and Terraform resources are prepared. The live Firebase project and Cloud Run services still need to be configured and verified. Cloud Storage is planned for provider photos.
- **Planned.** Separate managed Cloud Run services will host Nginx and the API. Firestore and Identity Platform give the team managed storage and identity while Cloud Logging collects container logs. The managed services reduce infrastructure operations for a small team and let the web and API scale independently. See the [architecture diagram](docs/architecture.md).

## Infrastructure as Code

- **Current.** The two Dockerfiles build separate containers. The [Terraform configuration](infra/) declares required APIs, Artifact Registry, Cloud Run services, dedicated runtime service accounts, scoped API IAM roles, and optional Firestore and Identity Platform resources.
- **Limitations and remaining work.** Validate the configuration against the selected project, import existing resources before taking over their management, and publish reviewed images. The example uses local Terraform state.
- **Planned.** Version infrastructure state in a restricted remote backend, automate reviewed plans and deployments, and use image digests for releases. See the [deployment guide](docs/deployment.md).

## Security

- **Current.** The API verifies bearer ID tokens and reads roles from server-assigned custom claims. Registration grants consumer access. Provider writes are scoped to the token's UID and administrator routes require the admin claim. The sample Firestore rules deny direct client access. Production startup rejects emulator settings.
- **Limitations and remaining work.** The project needs live email/password sign-in enabled, equivalent Firestore rules reviewed, and provider and administrator accounts provisioned. The current provider display name is supplied by the listing owner.
- **Planned.** Add provider verification, audited role administration, abuse controls, and repository and cloud security checks. Cloud Run should continue to use workload identities for credentials.

## Monitoring

- **Current.** `GET /api/health` checks that the API can serve requests. JSON logs include severity, request ID, route, HTTP status, and duration. `GET /api/food` exercises the database path.
- **Limitations and remaining work.** Verify Cloud Run logs and basic request metrics during deployment. A dedicated dependency readiness check, alerting rules, and service objectives remain to be defined.
- **Planned.** Add Cloud Monitoring dashboards and alerts for errors, latency, and availability.

## User Experience

- **Current.** A responsive green and cream interface shows pickup times, prices, quantities, and dietary labels. Providers and admins have distinct workspaces. The admin metrics count actual listing records. **Providers with listings** counts distinct owners represented in those records.
- **Limitations and remaining work.** The app currently shows pickup times and provider names. Pickup addresses, verified provider profiles, a registered-provider directory, and reservation checkout are still to be implemented.
- **Planned.** Add consumer reservations, pickup verification, and notifications, then test the end-to-end experience with providers and consumers.

## Scalability & Load Testing

- **Current.** The API is stateless with Firestore persistence. Listing updates and cancellations run in Firestore transactions. Terraform sets Cloud Run to scale to zero and caps both demo services at three instances.
- **Limitations and remaining work.** Tests cover functional behavior. Dashboard aggregation reads the whole listing collection. Production data volumes and load behavior have yet to be measured.
- **Planned.** Add pagination, purpose-built queries or aggregate counters, transactional reservations, and k6 load, stress, and concurrency scenarios.

## Pricing

- **Current.** The emulator workflow requires no cloud billing. At deployment, costs will depend on Cloud Run requests and compute, Firestore operations and storage, Identity Platform usage, image storage, logs, and egress.
- **Limitations and remaining work.** Production traffic assumptions and a project-specific cost estimate are pending. Set a project budget and configure alerts before making the prototype public.
- **Planned.** Estimate low, expected, and peak usage and compare estimates with billing reports after launch. [Google Cloud Pricing Calculator](https://cloud.google.com/products/calculator)
