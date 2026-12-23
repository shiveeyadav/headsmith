# Headsmith

Professional AI headshots from a few selfies, like Aragon / HeadshotPro. The customer picks a pack, uploads 8–12 selfies, chooses styles and who is in the photos, pays once with Stripe; the server trains a small private model of their face on fal.ai (`fal-ai/flux-lora-fast-training`) and makes the headshots with `fal-ai/flux-lora`. Gallery with style filters, favourites and downloads, one free redo, and "Design your own style": 2 extra sets of 4 photos with any outfit and background (12 × 12 choices) for 30 days. Selfies are deleted 7 days after the photos are ready.

Zero dependencies, Node 18+. `node server.js`, data in `DATA_DIR` (use a persistent disk: photos live there).

| Setting | What it does |
| --- | --- |
| `PUBLIC_URL` | public address; fal downloads the selfies zip from it |
| `FAL_KEY` | fal.ai key. Without it the app runs in demo mode (no AI, no cost) |
| `STRIPE_SECRET_KEY` | one-time payments · `CURRENCY` (default usd) |

Packs: Starter $29 (40 photos, 4 styles), Professional $39 (100, 10), Executive $59 (200, 20). AI cost per order is roughly $2 training + about $0.035 a photo.

Test (fake fal + fake Stripe, no cost): `node tools/mocks.js &` then
`FAL_KEY=x FAL_API=http://localhost:4995/ STRIPE_SECRET_KEY=x STRIPE_API=http://localhost:4996/ PUBLIC_URL=http://localhost:3993 DATA_DIR=/tmp/hsd PORT=3993 node server.js` and `python3 tools/ui-test.py`.
