output "instance_id" {
  description = "EC2 instance ID (used for AWS SSM deployments)."
  value       = aws_instance.app.id
}

output "public_ip" {
  description = "Public IP address of the EC2 instance."
  value       = aws_instance.app.public_ip
}

output "public_dns" {
  description = "Public DNS hostname of the EC2 instance."
  value       = aws_instance.app.public_dns
}

output "health_check_url" {
  description = "URL for verifying application liveness/readiness."
  value       = "http://${aws_instance.app.public_ip}:${var.app_port}/health"
}

output "security_group_id" {
  description = "Security group ID attached to the EC2 instance."
  value       = aws_security_group.app.id
}

output "iam_role_arn" {
  description = "ARN of the least-privilege IAM role attached to the EC2 instance."
  value       = aws_iam_role.app.arn
}

output "cloudwatch_log_group" {
  description = "CloudWatch Log Group receiving structured container logs."
  value       = aws_cloudwatch_log_group.app.name
}
