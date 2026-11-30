# BEprinting website

The BEprinting website (3D printer repair and maintenance) has three parts:

- **Public site** (`index.html`): services, service-area map and booking form. Customers can **pick an open appointment time** and search for their printer model as they type.
- **Customer accounts** (`account.html`): customers sign up, save their printers, book repairs for them and see their request status and service history.
- **Your dashboard** (`admin.html`): manage requests (status, scheduling, private notes), see bookings on a **weekly calendar**, set your **opening hours and days off**, browse customers and their printers, log service history and see basic stats. Only you can open it.

There's no build step. It's plain HTML, CSS and JS hosted for free on Netlify. Accounts and data live in **Supabase** (free tier). Booking emails go through **Web3Forms**.

All settings are in **`config.js`**.

---

## One-time setup

### 1. Create the Supabase project (about 5 minutes)

1. Sign up at https://supabase.com and click **New project**. Name it `beprinting`, choose a strong database password (save it somewhere), and pick the **West US** region.
2. When the project is ready, open **SQL Editor → New query**. Paste the whole contents of `supabase/schema.sql` and click **Run**. You should see "Success. No rows returned".
3. Open **Project Settings → API** (or the **Connect** button). Copy the **Project URL** and the **anon / publishable** key into `config.js`:
   ```js
   const SUPABASE_URL = "https://xxxxxxxx.supabase.co";
   const SUPABASE_KEY = "eyJ...";  // or sb_publishable_...
   ```
   Never use the **service_role / secret** key. The anon key is meant to be public; the database rules in `schema.sql` are what keep data private.

### 2. Put the site online

Drag the whole `BEprinting` folder onto https://app.netlify.com/drop, or onto your existing Netlify site's **Deploys** page. Note your site's address, for example `https://beprinting.netlify.app`.

### 3. Tell Supabase your site's address

In Supabase, go to **Authentication → URL Configuration**:
- **Site URL:** `https://beprinting.netlify.app` (your real address)
- **Redirect URLs:** add `https://beprinting.netlify.app/account.html`

This makes the confirmation and password-reset links in emails point back to your site.

### 4. Make yourself the admin

1. On your live site, go to **Sign in → Create an account** and sign up with `beprintingklahanie@outlook.com`. Click the confirmation link in the email.
2. In Supabase **SQL Editor**, run:
   ```sql
   update public.profiles set is_admin = true
   where email = 'beprintingklahanie@outlook.com';
   ```
3. Open `https://your-site/admin.html`. You're in.

Nobody else can become admin: that flag can only be changed from the Supabase SQL editor.

### 5. Recommended: send account emails from your own email service

Supabase's built-in email sender only allows a few emails per hour (sign-up confirmations and password resets). That's fine for testing. Before you advertise accounts, set up a free sender:

1. Sign up at https://resend.com (free for 3,000 emails/month) and create an API key.
2. In Supabase, open **Authentication → Emails → SMTP Settings** and turn on **Custom SMTP**:
   host `smtp.resend.com`, port `465`, user `resend`, password = your Resend API key.
   For the sender address, use Resend's test sender, or verify a domain if you buy one.

Optional: under **Authentication → Emails → Templates**, reword the confirmation email to mention BEprinting.

---

## Updating the database after a website update

When a new version of the site adds database features (like online booking), run the latest `supabase/schema.sql` again: SQL Editor → New query → paste → **Run**. It's safe to re-run; your customers, printers, requests and settings are kept.

## Online booking

- Set it up in the dashboard under **Schedule**: appointment length, minimum notice, how far ahead people can book, and your weekly hours. Use **Days off** to block vacations and holidays. You can turn online booking off completely with the "Customers can pick a time" checkbox.
- Customers see only open times. The database double-checks every booking, so two people can never take the same time.
- A booked time shows as **New** with the time already held. Open it and set the status to **Scheduled** to confirm, or change the time if needed. The customer sees "Awaiting confirmation" until you do.
- Customers with accounts can cancel an upcoming booking, which frees the time again.
- If you set a time on a request yourself, it also blocks that time for online booking.
- Times are Pacific time.

## Day to day

- **New booking:** you get an email (Web3Forms) and it appears under **Requests** in the dashboard with the status **New**.
- Click a request to change its **status** (New → Scheduled → In progress → Waiting on parts → Completed), set a **date and time**, and add **private notes**. Customers with accounts see the status and scheduled time, but never your notes.
- **Log service** on a printer to record what you did, the parts used and the cost. The customer sees this in their printer's history.
- Under **Customers**, you can edit contact details and add printers for a customer.
- Guests can still book without an account. Their requests show as "Guest".

## Good to know

- **Free-tier pausing:** Supabase pauses free projects after about a week with no activity. If that happens, sign in at supabase.com and click **Restore**. Regular site traffic usually prevents it.
- **Backups:** the free tier has no automatic backups you can download. Every so often, export tables as CSV from **Table Editor**, or upgrade to Pro ($25/mo) for daily backups.
- **Deleting a printer** also deletes its service history. Requests are kept.
- **Changing the database:** if you edit `supabase/schema.sql`, you can safely run it again.

## Settings reference (`config.js`)

| Setting | What it does |
|---|---|
| `BUSINESS_EMAIL` | Fallback email shown on the site |
| `WEB3FORMS_ACCESS_KEY` | Emails each booking to you |
| `SUPABASE_URL`, `SUPABASE_KEY` | Accounts and dashboard (leave as `YOUR_...` to switch accounts off) |
| `SERVICE_RADIUS_MILES` | Radius of the service-area circle on the map |

The printer models offered by the "Find your printer" search are listed in `printer-catalog.js`. Add a line like `["Brand", "Model", "FDM"],` to include more.

Text, services and FAQ are in `index.html`. Colors are the `:root` variables at the top of `styles.css`.

## Files

| File | Purpose |
|---|---|
| `index.html`, `styles.css`, `script.js` | Public site and booking form |
| `account.html`, `account.js` | Customer accounts |
| `admin.html`, `admin.js` | Your dashboard |
| `lib.js`, `app.css` | Shared code and styles for the account and dashboard pages |
| `config.js` | Settings |
| `printer-catalog.js` | Printer models for the type-ahead search |
| `supabase/schema.sql` | Database tables and security rules |
| `_headers`, `robots.txt` | Hosting headers; keep the private pages out of search engines |

## Test locally

Run `python3 -m http.server` in this folder and open http://localhost:8000. For sign-in emails to link back correctly while testing, add `http://localhost:8000/account.html` to Supabase's Redirect URLs.
