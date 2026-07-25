# Production Deployment Guide — ParkYourVehicle

There are **two independent things** here. Don't conflate them:

- **Path A — Ship code to prod now.** Get the payment fixes (and everything on `dev`) live on your current production. Fast, no AWS changes.
- **Path B — Migrate to the ECR + SSM pipeline.** A one-time infrastructure upgrade so deploys build once and roll out across the whole Auto Scaling Group (required for autoscaling to work correctly). Do this on its own timeline.

---

## Good news about the branch state

`prod` has **zero** commits that aren't already on `dev`. `dev` is a **clean 59-commit fast-forward ahead** of `prod`. So getting `dev`'s code onto `prod` is a plain fast-forward — **no merge conflicts, nothing lost, no risky reconciliation.** (My earlier "diverged payment code" warning was over-cautious; verified it's an ancestor.)

---

## Path A — Deploy the fixes to prod now (no AWS work)

This uses your **current** build-on-server deploy. `docker-compose.prod.yml` has been kept in its build form for exactly this.

### 1. Fast-forward `prod` to `dev`
```bash
git checkout prod
git merge dev --ff-only        # clean fast-forward, no conflicts
git push origin prod
```

### 2. Deploy to the prod server
Both prod workflows are currently set to **manual trigger** (so nothing auto-fires unexpectedly). To deploy via the existing SSH mechanism:

- GitHub → **Actions** → **"Deploy to EC2 (legacy SSH — manual fallback)"** → **Run workflow**.

That SSHes to `EC2_HOST`, does `git reset --hard origin/prod`, and runs your `deploy.sh` (build + `docker compose -f docker-compose.prod.yml up -d`).

> ⚠️ **Fleet caveat:** this legacy path deploys to the **one** `EC2_HOST` in your secrets. If both instances behind your ALB need updating, either run it per-instance (point `EC2_HOST` at each) or — better — finish **Path B** so all instances update together and autoscaled instances self-provision.

### 3. Before you rely on prod
- **Rotate the leaked credentials** if you haven't (Mongo Atlas, Razorpay secret, SMS gateway, super-admin password) — the earlier security audit flagged these.
- Set the new required env vars in the prod `backend/.env`: `SMS_GATEWAY_USER`, `SMS_GATEWAY_PASSWORD` (OTP sending now requires them), and `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` if you seed the admin.
- **Register the Razorpay webhook** at `https://parkyourvehicle.slogsolutions.com/api/payment/webhook` (events `payment.captured`, `payment.failed`, `refund.processed`, `qr_code.credited`) — the pay-after-expiry auto-refund and killed-app confirmation depend on it.

---

## Path B — The ECR + SSM pipeline (one-time AWS migration)

This is what makes deploys correct for an **ALB + Auto Scaling Group** fleet: build once in CI → push to **ECR** → **SSM** tells every instance to pull+run → new/autoscaled instances self-provision on boot. The pipeline code is committed; it just needs the AWS setup below. It stays **manual-only** until you finish this and validate.

> Replace `<ACCOUNT_ID>` (your 12-digit AWS account id) and set your region everywhere (examples use `ap-south-1`).

### Step 1 — Create the two ECR repositories
```bash
aws ecr create-repository --repository-name parkfinder-backend  --image-scanning-configuration scanOnPush=true --region ap-south-1
aws ecr create-repository --repository-name parkfinder-frontend --image-scanning-configuration scanOnPush=true --region ap-south-1
```

### Step 2 — IAM (three pieces)
**2a. GitHub OIDC provider** (once per account — lets Actions get short-lived creds, no stored keys):
```bash
aws iam create-open-id-connect-provider \
  --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com \
  --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1
```
**2b. CI deploy role** — assumed by the workflow. Trust policy restricts to your repo + `prod`:
```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com" },
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {
      "StringEquals": { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
      "StringLike": { "token.actions.githubusercontent.com:sub": "repo:Slog-Solutions/park-your-vehicle:ref:refs/heads/prod" }
    }
  }]
}
```
Attach a permissions policy allowing: `ecr:GetAuthorizationToken`, ECR push/pull on the two repos, `ssm:SendCommand` / `ssm:ListCommandInvocations` / `ssm:GetCommandInvocation`, and `ec2:DescribeInstances`. Note its ARN → GitHub secret `AWS_DEPLOY_ROLE_ARN`.

**2c. EC2 instance role** (attached to instances via the Launch Template's instance profile):
| Policy | Why |
|---|---|
| `AmazonSSMManagedInstanceCore` | SSM can run the deploy command on the instance |
| `AmazonEC2ContainerRegistryReadOnly` | Pull images from ECR — no docker creds on the box |
| inline `secretsmanager:GetSecretValue` on your backend-env secret | Write `backend/.env` on boot |

### Step 3 — Store backend/.env in Secrets Manager
The secret's value is the **full contents** of your production `backend/.env` (with rotated creds).
```bash
aws secretsmanager create-secret --name parkyourvehicle/prod/backend-env \
  --secret-string file://backend.env.prod --region ap-south-1
```

### Step 4 — Tag instances & confirm SSM
```bash
aws ec2 create-tags --resources i-aaaa i-bbbb \
  --tags Key=App,Value=parkyourvehicle Key=Environment,Value=production --region ap-south-1
aws ssm describe-instance-information --region ap-south-1   # both should show PingStatus: Online
```
(If not Online, the instance role from 2c isn't attached.)

### Step 5 — GitHub secrets & variables
| Name | Kind | Value |
|---|---|---|
| `AWS_DEPLOY_ROLE_ARN` | secret | ARN of the CI deploy role (2b) |
| `PROD_VITE_RAZORPAY_KEY` | secret | Live `rzp_live_…` |
| `PROD_VITE_MAPBOX_TOKEN` | secret | Mapbox token (domain-restricted) |
| `PROD_VITE_GOOGLE_CLIENT_ID` | variable | Google OAuth client id |
| `PROD_SSM_TAG_KEY` / `…VALUE` | variable (optional) | default `App` / `parkyourvehicle` |
| `PROD_APP_DIR` | variable (optional) | default `/home/ubuntu/app` |

Also set `AWS_REGION` at the top of `.github/workflows/deploy-prod.yml` if not `ap-south-1`.

### Step 6 — Prep existing instances
Each current EC2 needs the repo checkout (for the compose file + infra scripts):
```bash
sudo git clone -b prod https://github.com/Slog-Solutions/park-your-vehicle.git /home/ubuntu/app
```

### Step 7 — Launch Template user-data
Open `infra/ec2-user-data.sh`, fill in region / `<ACCOUNT_ID>` ECR registry / secret id, and paste it into a **new version** of your Launch Template's "User data". Point the ASG at the new version. **Test:** terminate one instance — the replacement should boot already serving `prod-latest`.

### Step 8 — First deploy (manual, to validate)
1. Merge the pipeline into `prod` (Path A step 1 already did this).
2. Actions → **"Deploy to Production (ECR + SSM)"** → **Run workflow** (blank tag = build fresh).
3. Watch `build-push` → ECR, then `deploy` → rolling SSM (one instance at a time).
4. Confirm both ALB targets healthy and the site serves the new build.

### Step 9 — Cut over to automatic
1. In `deploy-prod.yml`, uncomment the `push: branches: [prod]` trigger.
2. Delete the legacy `deploy.yml` (its auto trigger is already off).

### Rollback (seconds, no rebuild)
Actions → Run workflow → put a previous good tag (e.g. `prod-1a2b3c4`) in the **image_tag** input. Skips the build, re-rolls that exact image across the fleet.

---

## Two things to verify for a 2-instance fleet
- **WebSockets:** with 2+ instances behind the ALB, Socket.IO needs the **Redis adapter** wired in the backend (your shared Redis EC2) **or** ALB **sticky sessions** on the target group — otherwise real-time events (booking updates, live slots) only reach the instance a client is pinned to.
- **ALB health check path:** point it at `/api/health` (real backend readiness via the nginx proxy) or `/health-nginx` — **not** a bare `/health`, which the SPA answers with index.html and masks a dead backend.

---

## Recommended order
1. **Path A now** — fast-forward `prod`, deploy, get the payment fixes live. Rotate creds + register the Razorpay webhook.
2. **Path B when you have a maintenance window** — do the AWS setup, validate with a manual deploy, then cut over. This is what fixes autoscaling long-term.
