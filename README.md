# MOVE UP Fitness Studio — Website

Pre-launch website for MOVE UP Fitness Studio (Unisex). Plain HTML, CSS and JavaScript: no build step, no frameworks.

## Folder structure

```
moveup-website/
├── index.html        ← all page content and layout
├── css/style.css     ← fonts, hover effects, focus states, mobile nav
├── js/main.js        ← launch date, spots claimed, WhatsApp form
├── images/           ← 13 WebP images (hero, programs, gallery, CTA)
└── README.md
```

## Open and preview in VS Code

1. Unzip the folder and open it in VS Code (**File → Open Folder…**).
2. Install the **Live Server** extension (by Ritwick Dey).
3. Right-click `index.html` and choose **Open with Live Server**. The site opens in your browser and reloads on every save.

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
- [ ] Swap the header logo SVG for your real vector logo.
- [ ] Replace the AI images with real photos of the gym when they're ready.
- [ ] Set the `og:image` meta tag to the full URL of the image once the site has a domain.
- [ ] Add Google Analytics 4 and Meta Pixel snippets inside `<head>`.

## Hosting (free options)

- **Netlify Drop:** drag the folder onto app.netlify.com/drop.
- **Vercel** or **GitHub Pages:** push the folder to a GitHub repo and connect it.
- Any regular web host: upload the folder's contents to `public_html`.
