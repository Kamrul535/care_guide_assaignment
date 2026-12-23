aws_region         = "us-east-1"
environment        = "production"
instance_type      = "t3.micro"
app_port           = 8080
log_level          = "info"
log_retention_days = 30
app_version        = "1.0.0"
container_image    = "ghcr.io/owner/repo:1.0.0-sha-0000000"
enable_ssh         = false

# Lock down to ALB security group or corporate CIDR in production
allowed_cidr_blocks = ["0.0.0.0/0"]
