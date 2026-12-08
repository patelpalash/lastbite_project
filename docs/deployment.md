# Connect a Firebase project and deploy to Cloud Run

## Configure Firebase

Use the Google Cloud project ID that backs your Firebase project. In Firebase, register a **Web App**, enable **Email/Password** authentication, and create the **default Firestore database** in Native mode. Review the Firestore client access rules before enabling public use. LastBite reads and writes Firestore through its API. The sample `firestore.rules` denies client access and can be adapted if the project already hosts other applications.

If Firebase returns `CONFIGURATION_NOT_FOUND`, open **Firebase Console → Build → Authentication** for the selected project, choose **Get started**, and enable **Email/Password** under **Sign-in method**. Verify that the Web App settings come from that same project.

Populate `.env` from `.env.example` with the public Firebase Web App values. Use Google Application Default Credentials with access to the project. Local developers can use Google Cloud CLI ADC. Cloud Run uses its runtime service account. Keep private credentials in your local credential store or cloud identity configuration.

```bash
gcloud auth application-default login
gcloud auth application-default set-quota-project YOUR_PROJECT_ID
npm ci
npm run dev:cloud
```

Create the user in Firebase Authentication or register through the app. A project operator with permission to manage Firebase Auth users can then grant the appropriate custom claim. The CLI revokes existing sessions so the newly assigned role is used after a fresh sign-in.

```bash
npm run grant-role -w @lastbite/api -- provider@example.com provider
npm run grant-role -w @lastbite/api -- admin@example.com admin
```

## Build and publish the containers

Enable project billing and the Service Usage API first. The deployer needs permissions to enable services, manage the declared resources, push Artifact Registry images, and use the runtime service accounts. Use a Terraform-managed state backend for shared deployments.

```bash
cp infra/terraform.tfvars.example infra/terraform.tfvars
terraform -chdir=infra init
terraform -chdir=infra validate
terraform -chdir=infra plan
```

Fill in `project_id` and review the plan with `deploy_services = false`, then apply to create Artifact Registry and the service accounts. Leave `manage_firestore` and `manage_identity_platform` false for an existing Firebase project. To bring an existing resource under Terraform management, import it and review the plan before applying. For a new Terraform-managed Firestore database, choose the permanent region before creating it.

From the repository root, build and push the images. Use the same region as `infra/terraform.tfvars`.

```bash
registry=$(terraform -chdir=infra output -raw artifact_registry)
gcloud auth configure-docker "${registry%%/*}"

docker build --platform linux/amd64 -t "$registry/api:initial" -f apps/api/Dockerfile .
docker build --platform linux/amd64 -t "$registry/web:initial" -f apps/web/Dockerfile .
docker push "$registry/api:initial"
docker push "$registry/web:initial"
```

Set `deploy_services = true`, the image references, and the three public Firebase Web App settings. Review and apply the new Terraform plan. The frontend and the API accept unauthenticated Cloud Run invocations. The API checks application authorization for provider and administrator routes. Confirm the project's organization policy permits this before applying.

## Verify the deployment

```bash
api_url=$(terraform -chdir=infra output -raw api_url)
web_url=$(terraform -chdir=infra output -raw web_url)
curl --fail "$api_url/api/health"
curl --fail "$web_url/api/health"
curl --fail "$web_url/api/food"
gcloud run services logs read lastbite-api --region europe-west3 --limit 20
```

Then sign in with a provisioned provider account, create a clearly labeled review listing, verify it in the public view, and cancel it. Check Cloud Run request counts and latency in Cloud Monitoring. An empty `/api/food` collection is expected before the first live listing. Cloud mode starts with no demo data.
