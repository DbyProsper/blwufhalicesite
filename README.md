# BLW Campus Ministry · University of Fort Hare (Alice)

The website of the Believers' LoveWorld campus ministry at UFH Alice (BLW SA Zone C), with its own admin for keeping it up to date.

*Loving & living a beautiful life in Christ · United with Jesus in Purpose*

---

## What's in it

**The public site**

- Dark "Midnight Glow" and light "Daybreak" themes, with a switch for visitors.
- Floating orbs, an optional WebGL glow in the hero, words that rise in on scroll, parallax, a gallery that slides sideways as you scroll, scrolling word bands, a cursor glow and a short crest intro on the first visit. All of it calms down for people who turn on "reduce motion".
- A live countdown to the next gathering and a "Live now" badge, with Add to calendar links for each weekly gathering and event.
- Sunday's message, past messages, events, ministry teams, a cell finder, FAQs, giving details, a map and Rhapsody of Realities.
- Forms for "Save me a seat", prayer requests and contact. They have spam protection and a POPIA consent box.
- WhatsApp buttons, social links, a sitemap, link previews for WhatsApp and Instagram, and Google-friendly church details.

**The admin (`/admin`)**

- You can edit **everything**: the Sunday message, gatherings, events, pages and their sections, ministries, cells, photos, contact details, social handles, the menu, the footer, the announcement bar, colours and motion.
- You can add new pages and new sections, then reorder, hide, duplicate or delete them.
- **Live preview** sits beside the editor, on a computer or a phone. Opening a section scrolls the preview to it.
- Changes **save automatically as a draft**. Visitors see nothing until you press **Publish**.
- Text in `[SQUARE BRACKETS]` is a placeholder. It shows in the preview and on the "Still to fill in" checklist, but **it never appears on the live site**.
- Undo and redo work across the whole site. A History screen lets you bring back any earlier published version.
- The photo library resizes phone photos on the device before uploading them.
- The inbox collects the form submissions. You can reply on WhatsApp, mark items done or export them to a spreadsheet.
- Each admin signs in with their own email. The Team screen adds or removes admins.

## Every Sunday (2 minutes)

1. Open `/admin` and choose **Sunday message**, then **Add this Sunday's message**.
2. Fill in the title, the minister, the scripture and a two-line summary. Add the YouTube or KingsChat link if there is one, and a photo.
3. Check the preview on the right, then press **Publish**.

---

## Running it on your computer

Install [Node.js](https://nodejs.org) 20.9 or newer, then run:

```bash
npm install
cp .env.example .env.local   # then edit .env.local
npm run dev                  # open http://localhost:3000 and http://localhost:3000/admin
```

There are two ways to run it:

| | **Supabase mode** (the live setup) | **Local mode** (for trying things out) |
|---|---|---|
| Turn on by | Setting `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Adding `CONTENT_MODE=local` |
| Content and photos | Supabase database and storage | Files in `./.data` (not committed) |
| Admin sign-in | Each person's email and password | One shared `ADMIN_PASSWORD` |
| Works on Vercel | Yes | **No**, because Vercel can't save files |

## Supabase setup (one time)

The database tables, security rules and photo storage are already set up in the Supabase project `nqjcticsqqppxsuvodbc`. For a brand-new project, run [`supabase/migrations/0001_site.sql`](supabase/migrations/0001_site.sql) in **SQL Editor** first.

1. **Authentication → URL Configuration**
   - **Site URL:** your live address, e.g. `https://your-site.vercel.app`
   - **Redirect URLs:** add `https://your-site.vercel.app/admin/auth/callback` and `http://localhost:3000/admin/auth/callback`
2. **Authentication → Sign In / Providers → Email:** leave **Confirm email** on.
3. **Add the first admin.** Go to `/admin/login`, choose **Create account** and confirm the email. Then run this in **SQL Editor**, using that email:

   ```sql
   insert into public.admins (email) values ('you@example.com');
   ```

   After that, add everyone else from **Team** in the admin. Each new person creates an account with the same email.
4. **Email sending (recommended):** Supabase's built-in email only sends a few messages an hour. For dependable sign-up and password-reset emails, add your own SMTP under **Authentication → Emails → SMTP settings**.

Anyone can create an account, but only emails on the admin list can see or change anything. The database enforces this with row-level security, not just the website. If you would rather close sign-ups, turn off **Allow new users to sign up** and create admins' accounts under **Authentication → Users → Add user** instead.

## Putting it live on Vercel

1. In Vercel, choose **Add New → Project** and import this GitHub repository.
2. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_SITE_URL` (optional): only if the live address should differ from Vercel's production domain. Without it, the site uses that domain automatically.

   Do **not** set `CONTENT_MODE`.
3. Deploy, then put the live address into the Supabase settings above.
4. To use your own domain, add it under **Vercel → Settings → Domains**, redeploy once, and update the Supabase URLs to match.

Publishing in the admin updates the live site straight away. You don't need to redeploy.

---

## How it fits together

```
src/
  app/
    (site)/[[...slug]]/   every public page, built from the published content
    preview/[[...slug]]/  the draft, admins only
    admin/                admin screens, sign-in, password reset, email-link callback
    api/                  forms, calendar files, and admin endpoints (content, publish, photos, inbox, team, history)
  components/site/        the public design: sections, motion, header, footer, forms
  components/admin/       the editor
  lib/
    types.ts              the shape of the site content
    schemas.ts            what each field is in the editor; add a field here to make it editable
    seed.ts               the starter content (with [PLACEHOLDERS])
    store/                reading and saving (Supabase or local files)
supabase/migrations/      database tables, row-level security and storage rules
```

- The whole site is one JSON document with a **draft** copy and a **published** copy. Publishing copies the draft and keeps a version in the history (the last 50).
- Public pages are cached and refreshed the moment you publish.
- Security:
  - Admin endpoints check the sign-in and refuse cross-site requests.
  - The database only lets admins read drafts, the inbox and the history.
  - Uploads must be real images (JPG, PNG, WebP, GIF or AVIF). The admin shrinks photos before uploading, because Vercel accepts about 4 MB per upload.
  - Forms are rate-limited, and spreadsheet exports are protected against formula injection.
  - The admin and preview pages are never indexed by search engines or shown inside other sites.

## Useful commands

```bash
npm run dev        # develop
npm run typecheck  # check types
npm run build      # production build
npm start          # run the production build
```
