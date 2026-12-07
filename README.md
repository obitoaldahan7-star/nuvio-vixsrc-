# Nuvio-VixSrc

A standalone Nuvio Local Scraper repository for VixSrc.

## Install in Nuvio

1. Push the files in this folder to the root of your GitHub repository.
2. Open Nuvio and go to **Settings → Local Scrapers** (the menu name can vary by Nuvio version).
3. Add this manifest URL:

   `https://raw.githubusercontent.com/obitoaldahan7-star/nuvio-vixsrc-/main/manifest.json`

4. Refresh the repository list and enable **VixSrc**.
5. Open a movie or TV episode and test the VixSrc source.

## Repository layout

```text
Nuvio-VixSrc/
├── manifest.json
├── README.md
└── providers/
    └── vixsrc.js
```

## Notes

- Uses TMDB IDs supplied by Nuvio.
- Supports movies and individual TV episodes.
- Returns HLS (`.m3u8`) stream entries when a playlist is present.
- Uses Promise chains rather than top-level `async` functions for compatibility.
- If VixSrc changes its page/API format, the scraper may need an update.
- It does not bypass CAPTCHA, anti-bot challenges, DRM, or access controls.

## Troubleshooting

If VixSrc appears but no stream is returned, check the Nuvio logs if available. The provider logs a short reason such as an HTTP error, anti-bot challenge, expired token, or missing playlist. A blank stream list can also mean the site is temporarily unavailable.
