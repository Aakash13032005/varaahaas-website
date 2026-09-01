# Varaahaas Step 7 — Deploy Online with Vercel

This folder is deployment-ready.

You do NOT need to run any new Supabase SQL for Step 7.

## Before deployment

Make sure these are already working locally:

- Home page
- Services page
- Booking
- Admin login
- Accept / Reject
- Suggest New Slot
- Customer booking-status link
- Easy WhatsApp buttons

## Important

Do NOT upload `.env.local` to GitHub.

The project `.gitignore` already excludes it.

---

# METHOD A — Recommended: GitHub + Vercel

## 1. Create a GitHub account / repository

Go to GitHub and create a new repository.

Suggested repository name:

`varaahaas-website`

Do not add a README, .gitignore or license from GitHub because this project already contains them.

## 2. Upload/push this project

Open Command Prompt in this folder and run:

```cmd
git init
git add .
git commit -m "Varaahaas website Step 7"
git branch -M main
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```

If Git is not installed, install Git for Windows first or use GitHub Desktop.

## 3. Import into Vercel

In Vercel:

- Add New
- Project
- Import the `varaahaas-website` GitHub repository
- Framework should be detected as Next.js
- Leave Build Command as default
- Leave Output Directory as default

Before clicking Deploy, add Environment Variables.

## 4. Add Vercel Environment Variables

Add:

```env
NEXT_PUBLIC_SUPABASE_URL=YOUR_EXISTING_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_EXISTING_PUBLISHABLE_KEY
NEXT_PUBLIC_ADMIN_WHATSAPP_NUMBER=91YOURNUMBER
NEXT_PUBLIC_WHATSAPP_COUNTRY_CODE=91
```

For each variable, enable it for Production.

You can also enable Preview if you want preview deployments to use the same database.

Do not add quotes around the values.

## 5. Deploy

Click Deploy.

Vercel will run `npm install` and build the Next.js site automatically.

After deployment you receive a URL similar to:

`https://varaahaas-website.vercel.app`

Open and test it.

---

# TEST AFTER DEPLOYMENT

## Public website

Open the Vercel URL and test:

- Home
- Services
- Booking

## New booking

Create a NEW test booking.

Confirm it appears in Admin.

## Customer status link

After booking:

- Click Check Status
- The URL must now contain the real Vercel domain, NOT localhost.

Example:

`https://varaahaas-website.vercel.app/booking/status/...`

## WhatsApp

Click:

`Send Booking on WhatsApp`

The pre-filled WhatsApp message should contain the production booking-status URL.

## Admin

Open:

`https://YOUR-VERCEL-URL/admin/login`

Log in with the existing Supabase admin account.

Test:

- Accept
- Reject
- Suggest New Slot
- WhatsApp Confirmation
- Send New Slot on WhatsApp

---

# CUSTOM DOMAIN — OPTIONAL AFTER VERCEL WORKS

First deploy and test using the free `.vercel.app` URL.

After everything works, add your real domain from:

Vercel Project -> Settings -> Domains

Vercel will show the DNS records required for your domain provider.

After the custom domain works, add/update this Vercel environment variable:

```env
NEXT_PUBLIC_SITE_URL=https://YOUR_REAL_DOMAIN
```

Then redeploy.

This ensures sitemap/robots metadata use the final domain.

---

# SUPABASE PRODUCTION CHECK

Before sharing the website publicly:

1. Keep Row Level Security enabled.
2. Do not expose a Supabase secret/service-role key in browser environment variables.
3. Only the publishable key belongs in `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Test that `/admin` redirects unauthenticated visitors to the login page.
5. Test booking from a private/incognito browser.

---

# DO NOT RUN

Avoid:

`npm audit fix --force`

unless you intentionally plan to upgrade/test dependencies. It can introduce breaking package changes.

---

# WHEN STEP 7 IS COMPLETE

Your Varaahaas system will be accessible publicly:

Customer:
- visits real website
- books available slot
- gets private booking status
- sends booking by WhatsApp

Admin:
- logs in from anywhere
- accepts/rejects
- reschedules
- sends WhatsApp updates

The same Supabase database stays connected online.
