# R8ted

Rankings for everything. Vite + React + Tailwind, optional Firebase Firestore/Auth, deployed to GitHub Pages.

## Accounts
With Firebase configured, anyone can sign in with Google and pick a fixed
@handle. Lists belong to their creator and are public by default (a toggle
makes one private). Signed-out visitors can still make lists: they live in
that browser and move to the account at sign-in. The owner
(`VITE_OWNER_EMAIL`) is the admin: their lists are the official, editorial
set; only they can feature lists, and they can hide or delete anyone's. The
owner can also sign in with the old password ("Owner sign-in" in the dialog).
Security lives in `firestore.rules`; data shapes in `src/lib/storage.js` and
`src/lib/auth.jsx`.

### Turning accounts on (one time, in this order)
1. Firebase console, Authentication: enable the **Google** provider, and under
   Settings > Authorized domains add `waltonmacey.github.io`. Set the public
   app name and support email shown on the Google sign-in screen.
2. Sign in as the owner on the new build (`npm run dev` works, it talks to the
   real Firestore). That gives every pre-accounts list an owner and marks it
   official. The handle dialog then fails to save until step 3; that's expected.
3. Publish `firestore.rules` (console > Firestore > Rules, paste, Publish; or
   `firebase deploy --only firestore:rules`).
4. Reload and choose the owner's handle. Then ship.

### Testing accounts locally without touching live data
Run the Firebase emulators (needs `firebase-tools` and Java) and point the app
at them:

    firebase emulators:start --only firestore,auth --project demo-r8ted
    VITE_FIREBASE_EMULATOR=1 VITE_FIREBASE_API_KEY=x VITE_FIREBASE_PROJECT_ID=demo-r8ted \
      VITE_FIREBASE_AUTH_DOMAIN=demo-r8ted.firebaseapp.com npm run dev

The emulator's Google popup lets you make fake accounts.

## Run locally
    nvm use --lts        # make sure `which node` points into ~/.nvm
    npm install
    npm run dev

Runs on localStorage until Firebase env vars exist. Data model, taxonomy, and design tokens live in src/lib and tailwind.config.js.

## Enable Firebase (optional, syncs data across devices)
1. Create a Firebase project (or reuse the prototype's), enable Firestore, Google auth, and Email/Password auth (the owner's fallback), and add a password user for yourself.
2. Copy the web app config values into `.env.local` in the repo root:

        VITE_FIREBASE_API_KEY=...
        VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
        VITE_FIREBASE_PROJECT_ID=your-project
        VITE_FIREBASE_APP_ID=...
        VITE_OWNER_EMAIL=you@example.com

3. In firestore.rules, set the admin email in isAdmin() to the same address, then publish the rules from the Firebase console (or `firebase deploy --only firestore:rules`).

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
Run `npm run dev`, sign in as the owner, then open **Images** in the nav and a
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
