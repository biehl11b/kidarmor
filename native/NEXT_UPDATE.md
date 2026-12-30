# KidArmor: next update and upkeep

## To do in the next update (noted Nov 30, 2026)
- Zoom in the photo/PDF viewer (Dec 23, 2026, from Tara: the doctor report wouldn't zoom). The phone app turns off page pinch zoom, so the viewer now has its own: pinch, double-tap, and - / + buttons (up to 3x). Short PDFs are drawn sharper so zoomed text stays readable. The viewer's top bar is now solid. Test: tests/test_zoom.js. Check on a real iPhone and Android after the build.
- "Could my child qualify for an IEP?" (Dec 11, 2026, Josh): fold-out list on the Resources tab with the IDEA categories in plain words (plus developmental delay), "a diagnosis alone isn't enough," and a button to the evaluation letter. Says only the evaluation team decides; KidArmor never says a child qualifies. Spanish too. Test: tests/test_qualify.js. Next idea: scan an evaluation and point out terms to ask about (same rule: never say "qualifies").
- Letter dropdown wording (Dec 11, 2026, from Tara): "Part of the plan wasn't provided" is now "Concerns Regarding Consistent Implementation of 504/IEP Accommodations" (Spanish too). In native/src/app.html; ships with the next build.
- Log kinds (Dec 11, 2026, Josh): "IEP / 504 plan not followed" -> "IEP/504"; "Talked with the teacher or school" -> "Talk/Text". New kinds: Email or text, Physical communication, Notes for provider (doctor/therapist/counselor). Emails and papers count as contacts and get follow-up reminders. Test: tests/test_kinds.js.
- Wording (Dec 3, 2026): the "tell your parent center" email no longer says "school issues"; it now says "keep my child's school records, meetings and plans organized." Josh doesn't want "school issue(s)" used when KidArmor is shared. Already changed in dec-update; ships with the next build.
- Rating request (Dec 4, 2026): after 2+ good moments (meeting saved with summary, meeting plan saved), 3+ days after first use, KidArmor asks for a store rating on a later unlock, at most every 120 days and 3 times total, never in the example family or a shared case. Uses the in-app-review plugin already installed (window.KA_RATE). Test: tests/test_rating.js. Check on a real iPhone (TestFlight shows the box but cannot submit) and Android internal testing.
- Rating pop-up (Dec 16, 2026, Josh): saving a new log entry or sending a letter now also counts as a good moment, and saving a new entry can show the store rating box right away (same limits). Test: tests/test_rating_triggers.js.
- Apple keywords (Dec 4, 2026): when submitting the next iOS version, set the Keywords field to: bullying,special education,special needs,accommodations,advocate,parent,meeting,log,tracker,ADHD (unless Josh already set it).
- App Store "Languages" shows only English. Add Spanish to the iOS build (CFBundleLocalizations / es.lproj) so the store lists English and Spanish.
- App Store "Accessibility" says "not yet indicated." Fill in App Accessibility in App Store Connect (VoiceOver, Larger Text, Reduced Motion, Sufficient Contrast). No build needed.
- Google Play: turn on code shrinking/obfuscation (R8) before Feb 2027 (Play Console "DEX code optimization" warning).
- Move the iOS build to Xcode 27 / iOS 27 SDK (Apple requires it for uploads from April 2027).
- Android 7.0 transcript fix (deferred from launch).

## How often to update
- Store rules: Apple needs builds made with the newest Xcode each spring (next: April 2027). Google needs apps to target a recent Android version each year (usually by Aug 31). Miss these and new updates are blocked; very old apps can be hidden from new users.
- Plan: a small update every 2-3 months (fixes, feedback from parents), plus the two yearly store deadlines above.
- State resources and paid listings update from the server without an app update.
- Check after each new iOS/Android release in the fall that the app still works (recording, transcripts, photos, notifications).

## 1.0.2 (Dec 6)
- Apple keywords add kid, armor, armour so "Kid Armor" / "Kid Armour" searches find the app.
- Google listing description mentions "Kid Armor".

- Letters: the To/Dear lines now follow "Send to" (a letter sent to the case manager was addressed to the principal).
- Follow-up letters no longer repeat "(from <date>)" when the problem was reported the same day.
- Meeting notes: "Mrs."/"Mr."/"Dr." no longer split a sentence, so "Mrs. Owens will…" lands under School agreed to.
- Make it factual: insults the child was called stay word for word in quotes (they're evidence); opinions like
  "The driver is an idiot." move to the private note instead of leaving half a sentence.

## How releases go out (set up Dec 29, 2026)
- Run "Build phone apps" on the release branch. iPhone uploads to TestFlight; then run "App Store submit" (bump BUILD/VER and What's New first).
- Android: the same build sends the signed bundle to Google Play as a production release that goes live after Google review (Josh, Dec 29: publish automatically; PLAY_STATUS=draft for a draft).
  Release notes come from native/play-whats-new.txt. "Google Play draft from an earlier build" re-sends an older run's bundle.
- Sign-in is keyless: GitHub's token is traded for gh-play-release@coastline-play-publishing (Google Cloud project coastline-play-publishing,
  pool "github", provider "github-actions", only repos owned by biehl11b). The account has release permissions for every app on the Play developer account.
