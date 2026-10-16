# User manager: deploying its Cloud Functions

The **User Manager** page (the last card on the menu) lists, grants and revokes admin access, and makes
invitation links, through four Cloud Functions: `listAdminUsers`, `grantAdminUser`, `revokeAdminUser` and
`createAdminInvite`. Google AI Studio
hosts only the web app, so these are **deployed separately**, once, and again only when
`functions/` changes. Until they are deployed the page opens but shows an error instead of the admin
list. The rest of the app is not affected.

## What you need

| | Where to find it |
|---|---|
| Firebase project id | `projectId` in `firebase-applet-config.json` |
| Database id | `firestoreDatabaseId` in `firebase-applet-config.json`. AI Studio uses a named database, not `(default)` |
| A region | Choose one. `us-central1` is the default and needs no setting. |
| The Blaze (pay as you go) plan | Cloud Functions cannot be deployed on the free plan. Usage for this is tiny. |
| A shell that is signed in to Google | **Cloud Shell** (shell.cloud.google.com) has Node, Java and the Firebase CLI already, signed in as you. |

Google AI Studio itself cannot do this step: it has no signed-in Firebase account to deploy with.
Do not give it a service-account key or token.

## Deploy, from Cloud Shell

Upload the project (or `git clone` it), then:

```bash
cd <project folder>/functions
npm install

# Tell the functions which database and region to use.
cat > .env <<'ENV'
FIRESTORE_DATABASE_ID=<the database id>
FUNCTIONS_REGION=<the region, e.g. us-central1>
ENV

cd ..
firebase login --no-localhost          # follow the link, paste the code back
firebase deploy --only functions:listAdminUsers,functions:grantAdminUser,functions:revokeAdminUser,functions:createAdminInvite --project <project id>
```

If the CLI offers to enable APIs (Cloud Functions, Cloud Build, Artifact Registry, Cloud Run),
answer yes. If it asks for Google Calendar secrets, stop: only the calendar functions use those, and
deploying just these three should not need them.

## Inviting people

Granting access makes an account if the person has none, and then gives you an **invitation link** to
send them. The link opens Showrunner's own page (in the app's look, saying Showrunner) where they set a
password, then sign in. Nothing is emailed for you:

- **Copy link** puts it on the clipboard, to send however you like.
- **Email invitation** opens a new Gmail message to them, already written, in a new tab. **Other mail app** does the same through whatever mail program your computer uses.
- **Send invite** on any row makes a fresh link whenever one is needed, for example if the first has
  expired, or after access was removed and given again.

A link is a credential: whoever has it can set that account's password, so send it only to the person it is
for. It works once and stops working after a short time. The link is built for the address the app is
running at, so it keeps working if the app moves.

Firebase's own reset email is no longer used for invitations. It is a template shared by every app in the
Firebase project, so it carries the project's public name, cannot be restyled from the app, and opens
Firebase's generic page. The **Forgot password** link on the sign-in screen still sends that email.

## Links must open at the published address

Google AI Studio's own preview of the app (`ais-dev-...run.app`) is private: it opens only for you, and
shows everyone else a 403 error. A link made while you are in the preview would therefore be useless to the
person you send it to. So when you are in the preview, the app asks once for the address of the **published**
app (for example `https://your-app.ai.studio`), remembers it in your browser, and uses it for invitation
links and the staff and admin links in Share. Links made while you are in the published app use that
address automatically, and keep working if the address changes. To set it for everyone instead, set
`VITE_PUBLIC_APP_URL` where the app's environment values are kept.

## Node version

The functions run on Node 22 (`engines` in `functions/package.json`). Cloud Functions retires Node 20 on
30 October 2026, after which a function on Node 20 can no longer be deployed or updated. Cloud Shell
may have a newer Node than this and warn about it during `npm install`. That is harmless: the deployed
functions use the version in `package.json`.

## Make the app use the same region

The app reaches the functions in the region it is told, and **it must be the region you deployed to**.

- **`us-central1`:** nothing to do.
- **Any other region:** set `VITE_FIREBASE_FUNCTIONS_REGION` to the same value (for example
  `europe-west2`) wherever the app's environment values are kept in AI Studio, then rebuild and
  redeploy the app. A mismatch shows as "not found" or a network error on the User Manager page.

The setting on each side:

| Side | Setting | Where |
|---|---|---|
| Functions | `FUNCTIONS_REGION` | `functions/.env` |
| App | `VITE_FIREBASE_FUNCTIONS_REGION` | the app's environment values |

Leave both blank for `us-central1`.

## Check it worked

1. Sign in as an admin and open **User Manager** from the menu.
2. It should list the two owners, which cannot be revoked.
3. In the Firebase console, Functions, the three functions show as deployed in your region.

Granting access creates an account and emails the person a link to set a password, so test it only
with an address you mean to give access to.

## If it fails

| What you see | Likely cause |
|---|---|
| "not found", or a network or CORS error | The app and the functions are in different regions. Match them. |
| "permission denied" when deploying | Your Google account needs the Firebase Admin or Editor role on the project. |
| "billing account required" | Upgrade the project to the Blaze plan. |
| The list is empty and the owners are missing | `FIRESTORE_DATABASE_ID` is wrong or blank. It must equal the app's `VITE_FIREBASE_DATABASE_ID`. |
