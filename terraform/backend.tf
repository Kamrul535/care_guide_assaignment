# Remote state stored in encrypted S3 bucket with DynamoDB state locking.
# Initialize per environment:
#   terraform init -backend-config=environments/staging.backend.hcl
#   terraform init -reconfigure -backend-config=environments/production.backend.hcl
terraform {
  backend "s3" {
    encrypt = true
  }
}
