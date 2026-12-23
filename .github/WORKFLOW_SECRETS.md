# GitHub Actions Secrets & Variables

No secrets are hardcoded anywhere in this repository. Configure the following under
**Repository Settings → Secrets and variables → Actions** (or scoped to the
`production` GitHub Environment with required reviewers).

## Required Variables (non-sensitive)

| Name | Example Value | Purpose |
| --- | --- | --- |
| `AWS_REGION` | `us-east-1` | AWS region hosting EC2, ECR, and CloudWatch Logs |
| `AWS_DEPLOY_ROLE_ARN` | `arn:aws:iam::123456789012:role/github-actions-deploy` | IAM role assumed via GitHub OIDC (no static access keys) |
| `EC2_INSTANCE_ID` | `i-0abc123def4567890` | Target EC2 instance deployed via AWS SSM |
| `ECR_REPOSITORY_URI` | `123456789012.dkr.ecr.us-east-1.amazonaws.com/devops-task-service` | Optional ECR mirror; if unset, deploys directly from GHCR |
| `CLOUDWATCH_LOG_GROUP` | `/devops-task/production` | Existing CloudWatch Log Group provisioned by Terraform |

## Required Secrets

- **`GITHUB_TOKEN`**: Automatically provided by GitHub Actions (used with `packages: write` to push images to GHCR).
- **Zero AWS static access keys required** — authentication uses short-lived OIDC tokens via `aws-actions/configure-aws-credentials@v4`.

## OIDC Trust Policy (AWS IAM)

Scope the IAM role trust policy strictly to your repository and `main` branch / `production` environment:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": "repo:<OWNER>/<REPO>:environment:production"
        }
      }
    }
  ]
}
```
