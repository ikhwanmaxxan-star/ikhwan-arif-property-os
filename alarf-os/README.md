# Al-Arf OS

Records every house Al-Arf Sdn. Bhd. flips: spending, profit, ROI, before/after photos, videos and owners, and makes posters for social media.
Next.js, Tailwind CSS and Supabase. It is separate from HartaOS in the folder above: its own database, login and deployment.

## Go live
1. Create a Supabase project (Singapore) and run every file in `supabase/migrations`, in order, in its SQL Editor.
2. Import this repository in Vercel as a new project with **Root Directory** set to `alarf-os`. Set the two names in `.env.example`.
3. In Supabase, **Authentication → URL Configuration**: Site URL is the app's address, Redirect URL is `https://THE-ADDRESS/auth/callback**`.
4. Open the app and create the account at once. **The first account owns the system; every later sign-up is refused.**

## Run and test
```bash
npm install && npx supabase start
cp .env.example .env.local   # URL and publishable key printed by the previous command
npm run dev
npm run test:unit
npx supabase db reset && npm run test:e2e   # local only, needs an empty database, Playwright and psql
```

The rules behind the figures are in `src/lib/calc.ts`; the poster designs are in `src/lib/poster.ts`; the videos, made in the browser from photos and clips, are in `src/lib/reel.ts` and their sound in `src/lib/reel-sound.ts`; the Excel file is laid out in `src/lib/excel.ts`.
