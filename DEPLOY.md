# TerraPutt — Deploy

Static site, deployed to Netlify. Form submissions from [apply.html](apply.html) go to Netlify Forms.

## Layout

| Path | Purpose |
|---|---|
| `index.html` | Homepage at `/` with Pacific Coast, Alpine Lake and Houston Estate views |
| `coast/` | Responsive imagery, WebGL scenes, same-stroke demo, contour editor, scale model and styles |
| `base.css`, `ambience.js`, `assets/` | Shared typography, optional sound and supporting images |
| `terraputt-hero.html` | Earlier standalone alpine design |
| `apply.html` | Founding Owner application form, served at `/apply` (`/follow` redirects here) |
| `netlify.toml` | Publish config, application redirects and security headers |

## First-time deploy

1. **Push to GitHub**
   ```bash
   git remote add origin git@github.com:<you>/terraputt.git
   git push -u origin main
   ```

2. **Connect to Netlify**
   - netlify.com → Add new site → Import an existing project → pick the repo
   - Build command: *(none)*
   - Publish directory: `.`
   - Deploy. You'll get a `*.netlify.app` subdomain immediately.

3. **Custom domain (Namecheap)**
   - In Netlify: Site settings → Domain management → Add custom domain → enter your domain
   - Netlify will show you either nameservers (easiest) or A/CNAME records
   - **Recommended**: point Namecheap nameservers at Netlify
     - Namecheap → Domain List → Manage → Nameservers → "Custom DNS"
     - Paste the 4 Netlify nameservers (e.g., `dns1.p0X.nsone.net`, etc.)
     - Netlify handles SSL automatically (Let's Encrypt) once DNS propagates
   - Propagation: usually 5–30 min, up to 48h worst case

## Form submissions

The signup form on [apply.html](apply.html) is wired to Netlify Forms:
- `data-netlify="true"` + hidden `form-name` field = auto-detected on first deploy
- Submissions show up in Netlify dashboard → Forms → `early-access` (renamed from `follow-build`; re-detected on the first deploy after the rename)
- Honeypot field (`bot-field`) filters bots; Netlify's built-in spam filter catches the rest
- Email notifications: Site settings → Forms → Form notifications → add email

Free tier: 100 submissions/month. Past that, $19/mo for 1000.

## Local preview

```bash
python -m http.server 8000
# open http://localhost:8000/
```

The local server serves the form without processing applications. Test the form on the deployed site.

## Preview builds

With Node.js, `jszip` and `sharp` available, run the following from the website directory.

```bash
node tools/preview.cjs
node tools/preview.cjs --compact
```

The first command writes the deployable `TerraPutt-Website.zip` and the self-contained `TerraPutt-Offline.zip` under `dist/coastal/`. The compact command creates `TerraPutt-Preview.html` with compressed images. Both offline previews disable form submission.

To check the interactive build, play the three putts, open **Shape your own**, choose a preset and draw on it. Verify the low-to-high reading stays at or below four inches, then open **View on the green**, switch landscapes and return to the editor. The prior edit should still be available to undo.
