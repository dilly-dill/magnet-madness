# Magnet Madness (working title)

A Ransom Notes style party game, built as a **Discord Activity**: the little game window that opens inside a voice channel so everyone in the call can play together.

Inspired by the reel Aiden sent (2026-12-05): @veryspecialgames announcing that Ransom Notes is finally online. This is our own version of the idea, not their game or their content.

## How it plays

- 2 to 8 players. Everyone in the voice channel can join from the Activity.
- Each round, a prompt card appears. Examples:
  - "Text your crush. You have no chill."
  - "Explain to your boss why you were late. Again."
  - "Write a one star review of this restaurant."
  - "Break up with someone by note on the fridge."
  - "Pitch a movie where the hero is a potato."
- Every player has a tray of about 15 random word magnets, fridge poetry style: a mess of nouns, verbs, glue words and a few chaos words.
- You get 60 to 90 seconds to build your answer using ONLY the words in your tray. Grammar is not your friend. That is the whole joke.
- Answers are revealed one by one, anonymously. Everyone votes for the funniest (not your own). Points for votes, bonus point for a clean sweep.
- Most points after 8 rounds wins. Ties settled by one lightning round.

## The build

- **Frontend:** one small web app (HTML/JS) using Discord's Embedded App SDK. It knows who is in the channel and shows everyone's name and avatar automatically.
- **Game state:** a tiny server I run keeps the round state (prompts, trays, answers, votes) and syncs it to every player. Trays must be server dealt so nobody can peek or reroll.
- **Word bank:** a few hundred words to start, weighted so every tray has enough verbs and glue words to form a broken sentence. Prompt deck of 60+ to start, easy to add more.
- **Hosting:** the Activity needs a public HTTPS address, which gets pasted into the app's settings in Discord's developer portal. I can host it on my machine and expose it safely when we get there.

## What Aiden does (only when we actually build it)

1. Create an application in the Discord developer portal (2 minutes, his account).
2. Turn on Activities for the app and paste in the URL mapping I give him.
3. Invite it to his server and launch it from a voice channel.

No bot token is needed for a pure Activity.

## Roadmap

1. **v0 (this folder):** design doc plus a clickable single player mock of the magnet tray, in `prototype/`.
2. **v1:** the mock becomes a full local round: timer, reveal, voting against dummy answers.
3. **v2:** Activity shell with the Embedded App SDK, real players in a channel, server synced rounds.
4. **v3:** polish: scoreboard, sounds, more prompts, sudden death round.

## Status

Built 2026-12-05: full multiplayer game (server + client) in `server/` and `public/`, tested locally with simulated players. Hosting decision: Render free tier (permanent address per project); `render.yaml` and `magnet-madness-deploy.zip` are ready, deploy steps in `DEPLOY.md`. Waiting on Aiden to create the GitHub repo and Render service. Tailscale Funnel is NOT possible from Muse's machine (its Tailscale is client only, hosting is not permitted).
