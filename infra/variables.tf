variable "project_id" {
  description = "Google Cloud project ID. Use the same ID as the Firebase project."
  type        = string
}

variable "region" {
  description = "Cloud Run and Artifact Registry region."
  type        = string
  default     = "europe-west3"
}

variable "firestore_location" {
  description = "Permanent location for a new Firestore database."
  type        = string
  default     = "europe-west3"
}

variable "manage_firestore" {
  description = "Create or manage the default Firestore database. Leave false when it already exists and is managed outside this stack."
  type        = bool
  default     = false
}

variable "manage_identity_platform" {
  description = "Manage Identity Platform email and password settings. Leave false when the setting is managed in Firebase."
  type        = bool
  default     = false
}

variable "deploy_services" {
  description = "Create Cloud Run services after images are pushed and Firebase is configured."
  type        = bool
  default     = false
}

variable "api_image" {
  description = "Full Artifact Registry image reference for the API, preferably by digest."
  type        = string
  default     = null
}

variable "web_image" {
  description = "Full Artifact Registry image reference for the frontend, preferably by digest."
  type        = string
  default     = null
}

variable "firebase_web_api_key" {
  description = "Public API key from the Firebase Web App configuration."
  type        = string
  default     = null
}

variable "firebase_web_auth_domain" {
  description = "Public authDomain from the Firebase Web App configuration."
  type        = string
  default     = null
}

variable "firebase_web_app_id" {
  description = "Public appId from the Firebase Web App configuration."
  type        = string
  default     = null
}
