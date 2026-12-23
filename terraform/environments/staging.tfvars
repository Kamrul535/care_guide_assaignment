aws_region         = "us-east-1"
environment        = "staging"
instance_type      = "t3.micro"
app_port           = 8080
log_level          = "debug"
log_retention_days = 7
app_version        = "1.0.0"
container_image    = "ghcr.io/owner/repo:1.0.0-sha-0000000"
enable_ssh         = false

# Replace with your office/VPN CIDR in real deployments
allowed_cidr_blocks = ["0.0.0.0/0"]
