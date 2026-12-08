# LastBite architecture

```mermaid
flowchart LR
    visitor["Provider, consumer, or administrator"]
    terraform["Terraform configuration"]
    visitor --> web
    visitor --> identity

    subgraph target["Google Cloud deployment target"]
        web["Cloud Run frontend<br/>Nginx serves the React app"]
        api["Cloud Run backend<br/>Express REST API"]
        firestore[("Cloud Firestore")]
        identity["Identity Platform"]
        storage[("Cloud Storage<br/>Planned provider photos")]
        logs["Cloud Logging and Monitoring"]

        web -->|"Same-origin /api proxy"| api
        api -->|"Admin SDK using runtime identity"| firestore
        api -->|"Verify ID token and account status"| identity
        api -.->|"Future image upload"| storage
        web --> logs
        api -->|"JSON request logs and health probe"| logs
    end

    terraform -.->|"Provision"| web
    terraform -.->|"Provision"| api
    terraform -.->|"Optional management"| firestore
    terraform -.->|"Optional management"| identity

    classDef implemented fill:#e0edd2,stroke:#43633f,color:#19382a;
    classDef prepared fill:#f8efd9,stroke:#8d724c,color:#302619;
    classDef planned fill:#f2f2ef,stroke:#777,stroke-dasharray:5 5,color:#282d28;
    class web,api,firestore,identity implemented;
    class terraform,logs prepared;
    class storage planned;
```

Green boxes have working application code. The React and Express apps run against the Firestore and Firebase Auth emulators for the local demo. The Cloud Run deployment and Google Cloud log collection are prepared through Docker and Terraform. The live project still needs verification. Cloud Storage and photo uploads are planned.

## Request flow

1. React loads the public Firebase Web App configuration from `GET /api/config`. Users sign in through Identity Platform using the Firebase Auth SDK.
2. On protected requests, the client sends the Firebase ID token in the `Authorization` header. The API verifies the token and checks its role claim and, for provider mutations, the listing owner's UID.
3. The API writes to the `foodListings` collection. Cancellation keeps a private history record and removes the listing from public reads. Expired and sold-out listings are also excluded.
4. Cloud Run runs both containers independently. The frontend proxies API requests over HTTPS. The backend runtime service account supplies credentials for Firestore access and account checks.

Google Cloud was selected because its managed compute, database, identity, and monitoring services support the review's infrastructure requirements while keeping the local demo reproducible with emulators.
