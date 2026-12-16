# Chatter

A friends-first messaging app built with React, TypeScript, Vite and Supabase.

## Features in this starter
- Email/password sign-up and login
- Persistent auth sessions (users stay signed in on the same browser)
- Profiles with unique usernames and profile photos
- Search users and send/accept/decline friend requests
- One-to-one direct messages
- Create group conversations and add friends
- Realtime message updates
- Photo and video sharing
- One-to-one audio and video calls using WebRTC with Supabase Realtime signaling
- Incoming-call, accept/decline, mute, camera toggle and hang-up controls
- Delete a message for yourself or for everyone (sender-only)
- PostgreSQL Row Level Security policies

## Stack
- React 19 + TypeScript + Vite
- Supabase Auth, PostgreSQL, Realtime and Storage
- Lucide icons and custom responsive CSS

## Local setup
1. Install Node.js 20+.
2. Create a Supabase project at https://supabase.com.
3. In Supabase SQL Editor, run the entire `supabase/schema.sql` script.
4. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
5. Fill in:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```
   Use the **anon/public** key, never the service-role key.
6. In Supabase → Database → Replication, enable Realtime for `public.messages`.
7. In Supabase → Authentication → URL Configuration:
   - Set Site URL to your eventual Vercel URL.
   - Add the Vercel URL to Redirect URLs.
8. Run:
   ```bash
   npm install
   npm run dev
   ```
9. Build check:
   ```bash
   npm run build
   ```

## Deploy to Vercel
Push the repository to GitHub, import it into Vercel, and use the default Vite settings:
- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`

Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to Vercel Project → Settings → Environment Variables, then redeploy.

## Important notes before inviting friends
- Auth sessions persist in each user's browser. Friends sign in once on a device/browser and remain signed in unless they sign out, clear browser data, or their session is revoked. A Vercel link cannot silently sign a person into a different device/browser; each person must authenticate at least once.
- Profile avatars use public Storage URLs. Chat attachments use a private Storage bucket and short-lived signed URLs; access is restricted to authenticated members of the conversation.
- This is not end-to-end encrypted. Supabase TLS and database access policies are not E2EE.\n- Browser calls require HTTPS (or localhost) and microphone/camera permission. The current WebRTC setup uses public STUN servers only; some carrier, office and restrictive NAT networks require a TURN relay. Configure a TURN provider with short-lived credentials before treating calls as production-ready. Never commit permanent TURN credentials or put service secrets in Vite environment variables.
- For production hardening, add pagination/virtualization, upload size/type limits, group admin controls, block/report, rate limits, spam protection, account deletion, password reset, and a privacy/security review.
- The current SQL is a starting point. Review policies before exposing a public instance to a large audience.
