output "artifact_registry" {
  value = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}"
}

output "api_url" {
  value = one(google_cloud_run_v2_service.api[*].uri)
}

output "web_url" {
  value = one(google_cloud_run_v2_service.web[*].uri)
}
