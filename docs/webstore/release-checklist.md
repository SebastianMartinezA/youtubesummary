# Release Checklist

## GitHub Readiness

- [ ] Choose whether the repo will be public or private.
- [ ] Choose a license before making the repo public.
- [ ] Create the GitHub repository.
- [ ] Push the current branch.
- [ ] Enable GitHub Actions.
- [ ] Enable GitHub Pages from `/docs` if you want hosted support/privacy pages.
- [ ] Replace placeholder support/contact info.

## Chrome Web Store Readiness

- [ ] Run `npm run verify:regression`
- [ ] Run `npm run package`
- [ ] Run `npm run assets:webstore`
- [ ] Upload `artifacts/youtube-digest-extension.zip`
- [ ] Fill the listing using `docs/webstore/listing.md`
- [ ] Publish a public privacy policy URL
- [ ] Publish a public support URL
- [ ] Upload at least one screenshot from `docs/webstore/assets/`
- [ ] Upload the small promo tile from `docs/webstore/assets/small-promo-tile-440x280.png`
- [ ] Double-check permissions and privacy answers against the current code

## Final Manual Review

- [ ] Test on a real YouTube video with transcript available
- [ ] Test on a video without transcript
- [ ] Test each enabled provider you intend to support publicly
- [ ] Open options page in `System`, `Light`, and `Dark`
- [ ] Confirm the long-hold menu shows only configured providers
