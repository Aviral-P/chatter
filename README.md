# Oye Sun!

A friends-first messaging app built with React, TypeScript, Vite and Supabase.

## Features
- Email/password sign-up and login with persistent sessions
- Profiles with unique usernames and profile photos
- Search users and send/accept/decline friend requests
- One-to-one direct messages and group conversations
- Realtime message updates
- Photo, video and voice-message sharing
- One-to-one audio and video calls using WebRTC with Supabase Realtime signaling
- Incoming-call, accept/decline, microphone mute, camera toggle and hang-up controls
- Message reactions, replies, forwarding, pins and disappearing-message options
- PostgreSQL Row Level Security policies

## Stack
- React 19 + TypeScript + Vite
- Supabase Auth, PostgreSQL, Realtime and Storage
- WebRTC for peer-to-peer audio/video
- Lucide icons and custom responsive CSS

## Local setup
1. Install Node.js 20+.
2. Create a Supabase project at https://supabase.com.
3. In Supabase SQL Editor, run the entire `supabase/schema.sql` script.
4. Run `supabase/calls.sql` after `supabase/schema.sql`. This creates the calls table, participant-only database policies, private Realtime signaling permissions and adds `public.calls` to the `supabase_realtime` publication. Incoming-call invitations use Postgres Changes on `public.calls`, protected by participant-only SELECT RLS. If you previously applied the experimental Broadcast inbox migration, run `supabase/call-inbox-broadcast.sql` to remove its unused trigger and policy.
5. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
6. Fill in:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
   ```
   Use the public/anon or publishable key, never the service-role or secret key.
7. In Supabase → Database → Replication, confirm Realtime is enabled for `public.messages`. The calls migration adds `public.calls` automatically. Keep private-channel authorization enabled in Supabase → Realtime → Settings; do not loosen the call-topic policies.
8. In Supabase → Authentication → URL Configuration:
   - Set Site URL to your eventual Vercel URL.
   - Add the Vercel URL to Redirect URLs.
9. Run:
   ```bash
   npm install
   npm run dev
   ```
10. Build check:
   ```bash
   npm run build
   ```

## Deploy to Vercel
Push the repository to GitHub, import it into Vercel, and use the default Vite settings:
- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`

Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to Vercel Project → Settings → Environment Variables, then redeploy.

## Important notes
- Browser calling needs HTTPS (or localhost) and microphone/camera permissions.
- The current WebRTC setup uses public STUN servers only. Some mobile-carrier, office and restrictive NAT networks require a TURN relay; configure a TURN provider with short-lived credentials before treating calls as production-ready. Never commit permanent TURN credentials or put service secrets in Vite environment variables.
- Calls currently support one-to-one direct conversations. Group calling and OS-level push notifications are not included in this first version.
- This is not end-to-end encrypted. Supabase TLS and database access policies are not E2EE.
- Auth sessions persist in each user's browser. Each friend must authenticate once on their own device/browser.
- Profile avatars use public Storage URLs. Chat attachments use a private Storage bucket and short-lived signed URLs; access is restricted to authenticated members of the conversation.
- For production hardening, add rate limits, abuse reporting, account deletion, password reset, upload limits and a security review. Review all SQL policies before inviting a large number of users.
