# Z&Z Store release checklist

## Check owner access first

The owner PIN is bundled into the browser app. It only hides editing controls. The current client sends Firestore writes without Firebase Authentication. Moving the PIN to a `VITE_` variable would still expose it. This repository contains no deployed rules snapshot. Check the live Firestore rules before release. If anonymous writes work, anyone can change prices. If rules require an authenticated owner, this PIN flow cannot save changes.

For production, migrate the owner to Firebase Authentication in a staging project first. Provision the owner account, replace the PIN flow with sign-in and sign-out, and restrict writes to `prices/{id}` by owner UID in Firestore rules. Validate the fields and price there. Preserve intended public reads and review other matching rules. Verify guest and non-owner writes fail and owner writes succeed. Back up prices and existing rules, then coordinate the rules and client cutover during a maintenance window. The old PIN client loses write access when the rules take effect.

## Preflight

1. Record the current Firebase Hosting release and confirm the site and project. The default project in `.firebaserc` is `zz-db-d5eee`. Hosting serves `dist` with an `index.html` fallback.
2. Supply the Firebase web config referenced by `src/firebase.ts` through the build environment or an ignored `.env.production.local`. Vite embeds these values at build time. The Firebase CLI project flag only selects the deployment target. A local preview built with production config can still write live data.
3. With dependencies installed, run `npm run lint`, `node --experimental-strip-types --test tests/catalog.test.mjs` on Node 22.22+, `npm run build`, then `npm run preview`. Use staging data for edits. Test search, category filters, price sorting, large text, and pagination on a phone. Add, edit, cancel, and delete a test item while watching another browser for updates.
4. Rebuild with production config. Verify `VITE_FIREBASE_PROJECT_ID` matches the intended database and check the read-only price list against known items.

## Hosting release

After the access checks pass, deploy only the web build from the repository root with the authorized Firebase CLI account.

```sh
firebase deploy --only hosting --project zz-db-d5eee
```

Check the live URL in a fresh browser session. If the UI regresses, roll back to the recorded release in Firebase Hosting release history. This restores static files only. It leaves Firestore data and rules unchanged. Keep owner-only rules in place even if the restored client cannot edit prices.
