# Varaahaas Website — Step 10

Step 10 adds production admin security features.

## New features

### Forgot Password
Admin login now includes:

`Forgot password?`

Supabase sends a recovery email.

### Reset Password
The recovery link opens:

`/admin/reset-password`

Admin chooses a new password.

### Audit Log
Owners get:

`Audit Log`

It records actions such as:

- booking accepted
- booking rejected
- booking rescheduled
- booking deleted
- business hours changed
- day opened/closed
- blocked date added/removed
- admin approved
- admin disabled/enabled
- admin role changed
- admin removed

Staff cannot view the audit page.

---

## IMPORTANT — Step 10 SQL

Run:

`supabase/step10.sql`

in Supabase SQL Editor.

Expected result:

`Success. No rows returned`

---

## Supabase Auth Redirect URL

Password reset emails must be allowed to redirect back to your website.

In Supabase:

Authentication
-> URL Configuration

Add your URLs.

For local testing:

`http://localhost:3000/admin/reset-password`

For the live Vercel site:

`https://YOUR-VERCEL-DOMAIN/admin/reset-password`

Also set your Site URL to your live website when you are ready.

---

## Test Forgot Password

1. Open `/admin/login`
2. Click `Forgot password?`
3. Enter your approved admin email
4. Open the Supabase recovery email
5. Click the recovery link
6. Enter a new password
7. Login with the new password

---

## Test Audit Log

1. Login as Owner
2. Accept or reject a test booking
3. Open `Audit Log`
4. The action should appear with:
   - admin email
   - action name
   - target
   - time

---

## Deploy Step 10

After local testing, copy your working `.env.local` into the Step 10 folder.

Then push Step 10 to the SAME GitHub repository:

```cmd
git init
git add .
git commit -m "Step 10 security and audit"
git branch -M main
git remote add origin YOUR_EXISTING_GITHUB_REPO_URL
git push -f origin main
```

If you instead copy Step 10 files into your existing Git-tracked folder, use:

```cmd
git add .
git commit -m "Step 10 security and audit"
git push
```

Vercel will redeploy automatically.

No new Vercel environment variables are required for Step 10.
