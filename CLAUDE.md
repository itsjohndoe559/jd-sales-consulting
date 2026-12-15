# CLAUDE.md

Read `HANDOFF.md` first (current state, how Dominic works, hard rules, file map), then `CONTEXT.md` for the full feature reference.

Quick rules:
- Ship finished work to `main`. If pushing fails, give Dominic a zip of only the changed files, folder paths kept, to upload on GitHub.
- Always paste SQL in the reply as a copy-paste block, and save it to `supabase/<feature>.sql` (safe to re-run).
- Type-check and build before handing anything over; screenshot UI changes.
- Never touch the House Junkies Supabase project; JD Sales data never mixes with other businesses.
- Admin pages use the shared kit in `components/admin/ui.tsx` - match that look for any new admin UI.
- Send phone-size screenshots for UI changes (Dominic checks everything on iPhone).
