# App Privacy questionnaire review

Do not submit the old statement that PixelRec collects no data. The iOS client and its backend make the following declarations likely, subject to confirming the production services:

| Candidate data type | Why the app uses it | Likely purpose | Confirm before selecting |
| --- | --- | --- | --- |
| Email address and user ID | Login and account session | App functionality, account management | Whether either is shared with Qonversion or another provider |
| User content: videos and screen recordings | Upload, editing, AI processing, and sharing | App functionality | Retention, deletion, and whether content is linked to an account |
| Purchases | Native subscriptions through Qonversion | App functionality | Qonversion's current privacy disclosures and tracking status |
| Diagnostics and usage data | Only if enabled in production | Analytics or app functionality | Every analytics/observability SDK and backend event |

The code does not prove whether the production backend sells data, links it for advertising, or enables tracking. Answer those App Store Connect questions only after reviewing the deployed backend, Qonversion dashboard, and privacy policy. If the app requires sign-in for core recording, provide App Review a working test account and any special instructions.

## Recording review notes draft

PixelRec records only after the user explicitly starts recording. To record another app, tap **Record Any App** and select PixelRec from the iOS system Broadcast picker; the iOS recording indicator remains visible. Microphone and camera access are optional and requested only when their respective recording options are enabled. Guest recordings stay local. Signed-in recording flows may upload a finished recording so cloud processing and sharing features can operate.
