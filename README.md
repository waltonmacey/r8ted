# R8ted

Personal rankings. Vite + React + Tailwind, optional Firebase Firestore/Auth, deployed to GitHub Pages.

## Run locally
    nvm use --lts        # make sure `which node` points into ~/.nvm
    npm install
    npm run dev

Runs on localStorage until Firebase env vars exist. Data model, taxonomy, and design tokens live in src/lib and tailwind.config.js.

## Enable Firebase (optional, syncs data across devices)
1. Create a Firebase project (or reuse the prototype's), enable Firestore and Email/Password auth, add a user for yourself.
2. Copy the web app config values into `.env.local` in the repo root:

        VITE_FIREBASE_API_KEY=...
        VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
        VITE_FIREBASE_PROJECT_ID=your-project
        VITE_FIREBASE_APP_ID=...
        VITE_OWNER_EMAIL=you@example.com

3. In firestore.rules, replace OWNER_EMAIL with the same email, then publish the rules from the Firebase console (or `firebase deploy --only firestore:rules`).

## Shipping changes
Day to day, from a normal WSL terminal in this folder:

    git checkout -b my-change        # 1. start a branch
    npm run dev                      # 2. try it at http://localhost:5173/r8ted/
    git add -A && git commit -m "what changed"
    git checkout main && git merge my-change
    npm run ship                     # 3. checks, pushes to GitHub, deploys

`npm run ship` refuses to run off main or with uncommitted work. Pushing alone
only saves code to GitHub; the live site changes when `npm run deploy` runs,
which `ship` does for you. Live at https://waltonmacey.github.io/r8ted/.

Note: `.env.local` points `npm run dev` at the real Firestore. To test without
touching live data:

    VITE_FIREBASE_API_KEY= VITE_FIREBASE_PROJECT_ID= npm run dev

If the repo name is not `r8ted`, update `base` in vite.config.js to match.

## Curating catalogs and images
Run `npm run dev`, unlock edit mode, then open **Images** in the nav and a
catalog's **Curate** link (or go to `#/admin/curate`). The studio saves straight
into `src/catalogs/*.json` and `public/img/c/`, so commit and `npm run ship` to
publish. It only works under `npm run dev`.

Per item you can rename it, edit its details, pin a Wikipedia article, set a
search phrase, pick the primary image from that article's free images or from a
Wikipedia / Wikimedia Commons search, mark it as having no image, reorder,
delete, and add new items. Item ids never change, so existing lists keep working.

Each catalog item can carry `wiki` (pinned article), `search` (custom phrase),
`imageFile` (chosen Commons file) and `noImage`, plus the derived `imageUrl`,
`imageCredit` and `imageSource`. To fill a new catalog in bulk:

    node scripts/enrich-images.mjs <catalogId>     # or --all

Confident matches are applied and pinned; the rest are listed in
`scripts/.image-cache/image-report.md` for the studio.

## Add a catalog
Drop a JSON file in `src/catalogs/`. Format is documented at the top of `src/lib/catalogLoader.js`. It appears in the New list flow automatically at next build.
