locals {
  name_prefix    = "${var.project_name}-${var.environment}"
  log_group_name = "/${var.project_name}/${var.environment}"

  ecr_arn_scope = var.ecr_repository_arn != "" ? var.ecr_repository_arn : "arn:aws:ecr:${var.aws_region}:${data.aws_caller_identity.current.account_id}:repository/${var.project_name}*"

  common_tags = {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "terraform"
    Owner       = var.owner
  }
}
