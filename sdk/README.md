# Best Web Push Notifications - browser SDK

The script and service worker the WordPress plugin loads on the front end.
Forked from the [Perfecty Push JS SDK](https://github.com/perfectyorg/perfecty-push-js-sdk)
by Rowinson Gallego (MIT) and rewritten for version 2.

| File | Purpose |
|------|---------|
| `src/core.js` | Logic: storage, prompt rules, subscription, REST client, legacy adoption |
| `src/ui.js` | Prompt dialog, bell and iPhone/iPad hint, built with DOM APIs only |
| `src/app.js` | Entry point; reads `window.BWPNOptions` |
| `src/service-worker.js` | Shows notifications, handles clicks and `pushsubscriptionchange` |

Builds to `../public/js/bwpn-sdk.min.js` and `../public/js/bwpn-sw.min.js`
(ES2017, no runtime dependencies).

```
npm ci
npm test          # jest
npm run lint      # eslint
npm run build     # webpack -> ../public/js
```

Commit the rebuilt files in `public/js/` with any change to `src/`.

Licence: MIT ([LICENSE](LICENSE)).
