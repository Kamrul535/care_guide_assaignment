variable "aws_region" {
  description = "AWS region to provision resources in."
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Project prefix used for resource naming and tags."
  type        = string
  default     = "devops-task"
}

variable "environment" {
  description = "Target environment name (staging or production)."
  type        = string

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be either 'staging' or 'production'."
  }
}

variable "instance_type" {
  description = "EC2 instance type (t3.micro is Free Tier eligible)."
  type        = string
  default     = "t3.micro"
}

variable "root_volume_size_gb" {
  description = "Encrypted gp3 root volume size in GiB."
  type        = number
  default     = 20
}

variable "app_port" {
  description = "TCP port exposed by the application container."
  type        = number
  default     = 8080
}

variable "allowed_cidr_blocks" {
  description = "CIDR blocks permitted to access the application port. Restrict in production."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "enable_ssh" {
  description = "Leave false in production; use AWS SSM Session Manager instead of port 22."
  type        = bool
  default     = false
}

variable "ssh_allowed_cidr_blocks" {
  description = "CIDR blocks allowed to SSH when enable_ssh is true."
  type        = list(string)
  default     = []
}

variable "container_image" {
  description = "Pinned container image URI (prefer immutable semver+SHA tag, never :latest alone)."
  type        = string
}

variable "app_version" {
  description = "Semantic version passed to the application container via APP_VERSION."
  type        = string
  default     = "1.0.0"
}

variable "log_level" {
  description = "Application log level (debug, info, warn, error)."
  type        = string
  default     = "info"
}

variable "log_retention_days" {
  description = "CloudWatch Logs retention period in days."
  type        = number
  default     = 14
}

variable "ecr_repository_arn" {
  description = "Optional ECR repository ARN to scope least-privilege pull permissions. Defaults to matching project repos."
  type        = string
  default     = ""
}

variable "owner" {
  description = "Team or engineer responsible for the infrastructure."
  type        = string
  default     = "platform-engineering"
}
