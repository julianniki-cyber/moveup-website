# MOVE UP Fitness Studio — Website

Pre-launch website for MOVE UP Fitness Studio (Unisex), plus the **Studio Desk** client management tool. Plain HTML, CSS and JavaScript: no build step, no frameworks.

| Part | Folder | What it is |
|---|---|---|
| Website | `index.html`, `css/`, `js/main.js` | Public site with countdown and Founding Member claim form |
| Studio Desk | `admin/` | Staff tool for leads, members, renewals, payments, attendance and WhatsApp follow-ups |
| WhatsApp server | `server/` | Optional. Sends follow-ups automatically through the WhatsApp Business Cloud API |

## Folder structure

```
moveup-website/
├── index.html        ← all page content and layout
├── css/style.css     ← fonts, hover effects, focus states, mobile nav
├── js/
│   ├── main.js       ← launch date, spots claimed, WhatsApp form
│   ├── config.js     ← studio WhatsApp and phone number for the Studio Desk
│   ├── store.js      ← shared data storage (website form + Studio Desk)
│   └── whatsapp.js   ← click-to-send and API sending
├── admin/            ← Studio Desk (index.html, admin.css, admin.js)
├── server/           ← optional WhatsApp Cloud API server
├── images/           ← 13 WebP images (hero, programs, gallery, CTA)
└── README.md
```

## Open and preview in VS Code

1. Unzip the folder and open it in VS Code (**File → Open Folder…**).
2. Install the **Live Server** extension (by Ritwick Dey).
3. Right-click `index.html` and choose **Open with Live Server**. The site opens in your browser and reloads on every save.

Studio Desk: `http://127.0.0.1:5500/admin/` (also linked as "Staff login" in the footer). Use Live Server rather than double-clicking files: the website and Studio Desk only share data when opened from the same address.

## Studio Desk

- **Leads & claims**: Founding Member claims from the website arrive as New (saved when the visitor taps "Claim via WhatsApp" with a name and 10-digit phone). Move people through Contacted, Trial booked, Trial done, Joined or Lost. "Make member" converts a lead.
- **Members**: plan, start and expiry dates, status (Active, Renewal due, Expired, Frozen, Cancelled), balance and last visit.
- **Payments**: joining and renewal fees, payments by Cash, UPI, Card or Bank transfer, dues list with WhatsApp reminders.
- **Attendance**: type a name and press Enter to check someone in.
- **WhatsApp follow-ups**: queue of welcome, trial follow-up, renewal, expired, payment due and "not seen lately" messages. Send, edit or skip each one.
- **Settings**: plans and fees (Monthly, Quarterly, Annual, Personal training to start, fees set to 0), follow-up rules, message wording, backup export/import. **Load sample data** fills it with example clients ("Sample:" names); **Delete all data** before going live.

Data is saved in the browser's local storage on that one computer. Export a backup regularly from Settings. Shared data across staff devices needs a backend.

## WhatsApp auto-reply (AI)

Studio Desk > **WhatsApp auto-reply** answers customer questions automatically from a fact sheet, in the language the customer writes in (English, Tamil, Hindi, or a mix in English letters). When the answer isn't in the fact sheet, or the person wants to book, pay, complain or speak to someone, the bot says the team will reply and the chat is flagged **Needs staff** in the inbox.

**Try it (demo, no WhatsApp setup needed):**

1. Get an API key at console.anthropic.com (API keys). Add billing credit.
2. In the `server` folder: copy `.env.example` to `.env` and put the key after `ANTHROPIC_API_KEY=`.
3. In a terminal: `cd server`, then `npm install` (first time only), then `npm start`.
4. Open Studio Desk > WhatsApp auto-reply. Type a question or tap a sample one.

The fact sheet is `server/studio-facts.md`, also editable on that page. **Prices, timings, the ladies' batch and the Founding Member offer in it are sample values for the demo.** Replace them before going live.

**Online demo for the client** (Render, free plan): Render > New > Blueprint > this repo. `render.yaml` sets everything up; Render asks for `ANTHROPIC_API_KEY` and `ADMIN_KEY` (the demo passcode). The hosted Studio Desk connects to `serverUrl` in `js/config.js` (`https://moveup-autoreply.onrender.com`). Visitors get 40 test replies an hour (`CHAT_LIMIT_PER_HOUR`). On the free plan the server sleeps after 15 idle minutes, so the first reply after that takes up to a minute, and fact sheet edits reset when it restarts.

**Going live** (the bot answers the real studio WhatsApp number):

1. Host the `server` folder somewhere that is always on and has an HTTPS address (Render, Railway or a small VPS). Meta can't reach a laptop.
2. Complete the Meta setup in the next section (token and phone number ID).
3. In `.env`, set `WA_VERIFY_TOKEN` to any secret phrase, `WA_APP_SECRET` to the app secret (Meta app > Settings > Basic), and `ADMIN_KEY` to a password for Studio Desk.
4. In Meta > WhatsApp > Configuration > Webhook: callback URL `https://YOUR-SERVER/webhook`, verify token the same phrase, then subscribe to **messages**.
5. In Studio Desk > Settings, set the server address to `https://YOUR-SERVER/send`. On the auto-reply page, enter the server key and switch on **Auto-reply to live WhatsApp messages**.

Notes:
- Replies to a customer's message are free on WhatsApp's side (within 24 hours of their message). The AI cost is per reply; check current Claude API pricing. The model is set by `AI_MODEL` in `.env`.
- A number connected to the Cloud API usually can't stay on the regular WhatsApp app. Use a second number for the bot, or reply from the Studio Desk inbox.
- The bot remembers the last 24 hours of each chat so follow-up questions make sense. Conversations are saved in `server/inbox.json`.

## Automatic follow-up sending

Automatic WhatsApp sending: see `server/`. Copy `.env.example` to `.env`, add `WA_TOKEN` and `WA_PHONE_NUMBER_ID`, run `npm start` (Node 18+), then choose **Automatic** under Studio Desk > Settings > WhatsApp. Template names in `server/templates.json` (`moveup_*`) must match templates approved in WhatsApp Manager.

## Quick edits

| What | Where |
|---|---|
| Launch date (countdown) | `js/main.js` → `LAUNCH_DATE = "2026-12-20"` |
| Founding spots claimed | `js/main.js` → `SPOTS_CLAIMED = 25` |
| WhatsApp number | `js/main.js` → `WHATSAPP_NUMBER` and the `wa.me/` links in `index.html` |
| Address, prices, timings, Instagram | Search `index.html` for `[` to find every placeholder |
| Page title / Google search text | `<title>` and `<meta name="description">` in `index.html` |
| Images | Replace files in `images/` and keep the same file names |

## Before going live

- [ ] Replace every `[PLACEHOLDER]` in `index.html` (press Ctrl/Cmd + F and search for `[`).
- [ ] Replace the `[EMBED GOOGLE MAP]` box with your Google Maps embed `<iframe>`.
- [ ] Swap `images/brand/moveup-logo.webp` for an export from the original vector logo when available (the current one is cut from a photo of the sign).
- [ ] Replace the AI images with real photos of the gym when they're ready.
- [ ] Set the `og:image` meta tag to the full URL of the image once the site has a domain.
- [ ] Add Google Analytics 4 and Meta Pixel snippets inside `<head>`.
- [ ] Put `admin/` behind a login, or don't upload it to the public host. As built, anyone opening `/admin/` sees the dashboard (with data from their own browser only).
- [ ] Set real plan fees in Studio Desk > Settings.

## Hosting (free options)

- **Netlify Drop:** drag the folder onto app.netlify.com/drop.
- **Vercel** or **GitHub Pages:** push the folder to a GitHub repo and connect it.
- Any regular web host: upload the folder's contents to `public_html`.
