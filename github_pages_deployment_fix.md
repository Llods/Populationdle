# Fix Guide: Vite Asset Paths & UI Rendering on GitHub Pages

## 1. Problem Overview

When deploying this Vite application to GitHub Pages, only unstyled HTML text loads and the GUI/3D globe fails to render. This happens because Vite defaults to root-relative asset paths (`/`), causing GitHub Pages to look for CSS, JS, and static assets at `https://<username>.github.io/assets/...` instead of the repository subpath `https://<username>.github.io/<repo-name>/assets/...`.

## 2. Diagnostic Check

Inspect the live site's browser console (`F12` / Right-Click -> **Inspect** -> **Console** / **Network** tabs) or check existing asset references in the codebase to confirm 404 errors on compiled JS/CSS bundles or public static files (such as `cities.json` or globe textures).

## 3. Required Fixes for the Agent

### A. Configure `base` in `vite.config.js` (or `vite.config.ts`)

1. Inspect the repository's remote origin URL (via `git remote -v`) or `package.json` to confirm the exact GitHub repository name.
2. Update `vite.config.js` / `vite.config.ts` to explicitly set `base`:

```javascript
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/<exact-repo-name>/', // Replace with the exact GitHub repository name (or '/' if using a custom domain)
  // ...keep existing plugins and configuration
})
```

### B. Audit Static Asset & Data Fetches (`public/` vs `src/`)

Check all `fetch()` calls, image/texture URLs, and JSON imports across the project (e.g., `cities.json`, earth/bump/night textures):

1. Ensure any files fetched dynamically at runtime are located inside the `public/` folder (not outside `src/`/`public/`).
2. Ensure relative paths or `import.meta.env.BASE_URL` are used instead of hardcoded leading slashes (e.g., use `${import.meta.env.BASE_URL}cities.json` or `./cities.json` instead of `/cities.json`) so they resolve properly under the `/<repo-name>/` subpath.

### C. Verify GitHub Actions Workflow (`.github/workflows/deploy.yml`)

1. Ensure `.github/workflows/deploy.yml` exists and builds the Vite app (`npm run build`) before uploading `./dist` via `actions/upload-pages-artifact` and `actions/deploy-pages`.
2. Ensure the workflow triggers on pushes to the active branch (`main` or `master`):

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: ['main']
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Build
        run: npm run build
      - name: Setup Pages
        uses: actions/configure-pages@v5
      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: './dist'
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

### D. Local Build Verification

Run `npm run build` and `npm run preview` locally to verify that the compiled bundle loads without 404 asset errors before pushing to GitHub.