resource "google_project_service" "required" {
  for_each = toset([
    "artifactregistry.googleapis.com",
    "firestore.googleapis.com",
    "iam.googleapis.com",
    "identitytoolkit.googleapis.com",
    "logging.googleapis.com",
    "monitoring.googleapis.com",
    "run.googleapis.com",
  ])

  service            = each.key
  disable_on_destroy = false
}

resource "google_artifact_registry_repository" "images" {
  location      = var.region
  repository_id = "lastbite"
  description   = "LastBite Cloud Run images"
  format        = "DOCKER"

  depends_on = [google_project_service.required["artifactregistry.googleapis.com"]]
}

resource "google_firestore_database" "default" {
  count = var.manage_firestore ? 1 : 0

  name                    = "(default)"
  location_id             = var.firestore_location
  type                    = "FIRESTORE_NATIVE"
  delete_protection_state = "DELETE_PROTECTION_ENABLED"
  deletion_policy         = "ABANDON"

  depends_on = [google_project_service.required["firestore.googleapis.com"]]
}

resource "google_identity_platform_config" "default" {
  count = var.manage_identity_platform ? 1 : 0

  sign_in {
    email {
      enabled           = true
      password_required = true
    }
  }

  depends_on = [google_project_service.required["identitytoolkit.googleapis.com"]]
}

resource "google_service_account" "runtime" {
  for_each = toset(["api", "web"])

  account_id   = "lastbite-${each.key}"
  display_name = "LastBite ${each.key} runtime"

  depends_on = [google_project_service.required["iam.googleapis.com"]]
}

resource "google_project_iam_member" "api" {
  for_each = toset(["roles/datastore.user", "roles/firebaseauth.viewer"])

  project = var.project_id
  role    = each.key
  member  = google_service_account.runtime["api"].member
}

resource "google_cloud_run_v2_service" "api" {
  count = var.deploy_services ? 1 : 0

  name                 = "lastbite-api"
  location             = var.region
  ingress              = "INGRESS_TRAFFIC_ALL"
  deletion_protection  = false
  invoker_iam_disabled = true

  template {
    service_account = google_service_account.runtime["api"].email
    scaling {
      min_instance_count = 0
      max_instance_count = 3
    }
    containers {
      image = var.api_image
      ports { container_port = 8080 }
      resources {
        limits = { cpu = "1", memory = "512Mi" }
      }
      startup_probe {
        http_get { path = "/api/health" }
      }
      liveness_probe {
        http_get { path = "/api/health" }
      }
      dynamic "env" {
        for_each = {
          LASTBITE_MODE            = "cloud"
          FIREBASE_PROJECT_ID      = var.project_id
          FIREBASE_WEB_API_KEY     = var.firebase_web_api_key
          FIREBASE_WEB_AUTH_DOMAIN = var.firebase_web_auth_domain
          FIREBASE_WEB_APP_ID      = var.firebase_web_app_id
        }
        content {
          name  = env.key
          value = env.value
        }
      }
    }
  }
  lifecycle {
    precondition {
      condition = alltrue([
        var.api_image != null,
        var.firebase_web_api_key != null,
        var.firebase_web_auth_domain != null,
        var.firebase_web_app_id != null,
      ])
      error_message = "Set api_image and the three Firebase Web App variables before deploying the API."
    }
  }

  depends_on = [google_project_service.required["run.googleapis.com"], google_project_iam_member.api]
}

resource "google_cloud_run_v2_service" "web" {
  count = var.deploy_services ? 1 : 0

  name                 = "lastbite-web"
  location             = var.region
  ingress              = "INGRESS_TRAFFIC_ALL"
  deletion_protection  = false
  invoker_iam_disabled = true

  template {
    service_account = google_service_account.runtime["web"].email
    scaling {
      min_instance_count = 0
      max_instance_count = 3
    }
    containers {
      image = var.web_image
      ports { container_port = 8080 }
      resources {
        limits = { cpu = "1", memory = "256Mi" }
      }
      startup_probe {
        http_get { path = "/healthz" }
      }
      env {
        name  = "BACKEND_URL"
        value = google_cloud_run_v2_service.api[0].uri
      }
    }
  }
  lifecycle {
    precondition {
      condition     = var.web_image != null
      error_message = "Set web_image before deploying the frontend."
    }
  }
}
