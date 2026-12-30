# Setting up the shared workspace

This turns on one shared workspace for Coach and the assistants: everyone signs in with Google and sees the same boards, FloWrestling captures, ballots, snapshots and settings, live. Until it's set up, the app keeps everything in each person's browser, as before.

It uses Firebase (Google's hosted database), on the free plan. It takes about 20 minutes, once.

## 1. Create the Firebase project

1. Go to https://console.firebase.google.com and sign in with the Google account that should own the project (yours is fine).
2. **Create a project.** Name it something like `rankings-helper`. Google Analytics isn't needed; turn it off.

## 2. Turn on Google sign-in

1. In the left menu: **Build → Authentication → Get started**.
2. **Sign-in method → Google → Enable**, pick a support email, **Save**.
3. **Settings → Authorized domains → Add domain**: add `zoro61-drema.github.io`. If you set up the custom domain later, add that too. (`localhost` is already there, for testing.)

## 3. Create the database

1. **Build → Firestore Database → Create database**.
2. Choose **production mode** and a location near you (for example `us-west1`, Oregon). This can't be changed later.

## 4. Lock it to your coaches

1. In Firestore, open the **Rules** tab, replace everything with the contents of `firestore.rules` from this repo, and click **Publish**.
2. Open the **Data** tab. **Start collection** → Collection ID `config` → Document ID `members`.
3. Add a field: name `emails`, type **array**. Add each coach's Google email address as a string, **all lowercase**. Save.

To add or remove someone later, edit that list. Nobody else can read or change anything, even if they find the site.

## 5. Connect the app

1. Click the gear next to **Project Overview → Project settings**. Under **Your apps**, click the web icon (`</>`), name it `Rankings Helper`, and register it (no Firebase Hosting needed).
2. It shows a `firebaseConfig` block. Copy `apiKey`, `authDomain`, `projectId` and `appId` into `src/sync/firebase-config.js`.
3. Commit and push. These values only identify the project; they aren't passwords. Access is controlled by the rules and the members list.

## 6. Sign in

1. Open the site. The header now says **Signed out** with a **Sign in to share** button.
2. Sign in with Google. The first person who already has boards and ballots in their browser is asked whether to upload them. Say yes once; everyone else gets them on sign-in.
3. The header shows **Shared workspace**, who you're signed in as, and who made the last change.

## Good to know

- **Everyone can edit**, and changes show up for everyone within a second or two. If two people change the same weight's board at the same moment, the last save wins.
- **What stays personal:** which weight tab you're on and your last-capture readout. Everything else is shared, including manual ▲▼ order and the criterion weights.
- **Offline or signed out**, changes are saved in your browser and sent up the next time you're signed in.
- **Before your browser first switches to the shared copy**, it keeps a backup of what it had (in browser storage under `naiaRankingsHelper.beforeSharing`).
- **The FloWrestling bookmark** works the same; captures go to the shared workspace.
- Keep using **Export backup** now and then. It's still the easiest way to keep a copy outside the browser and Firebase.
- **Cost:** the free Spark plan is far more than a few coaches will use.
