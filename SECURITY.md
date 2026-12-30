# Security

**To report a problem privately**, use "Report a vulnerability" on this repository's Security tab. Please don't post details in a public issue. This is a small project, so there is no guaranteed response time and no bounty.

Only the latest version is supported.

## How the app is protected
- There is no server, database, login, API key or outside library to attack.
- A Content Security Policy allows only the exact script and styles that were built. Other scripts and network requests are blocked.
- Imported files are limited to 2 MB and 2,000 sales. Every value is checked, then shown as text rather than code. Only `https` links are kept.
- `tools/check.py` looks for private data, secrets and unsafe code before each publish.

## Known limits
- GitHub Pages can't set the header that stops other sites from showing this page in a frame. The app has no login or account actions that such a page could misuse.
- A copy hosted by someone else could be altered. Use only the address linked from this repository.
