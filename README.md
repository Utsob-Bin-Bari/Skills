# Claude Code skills for React Native

Skills I use with Claude Code to build and ship React Native / Expo apps. Each folder is one skill: copy it into `~/.claude/skills/` (or a project's `.claude/skills/`) and Claude loads it when the task matches. They come from production apps (a booking marketplace, a fintech app, an OTT streaming app), with client names and identifiers removed.

## React Native / Expo

| Skill | What it covers |
|---|---|
| [react-native-architecture](react-native-architecture) | Project bootstrap, package choice, folder structure, state, API layer, navigation, testing |
| [react-native-best-practices](react-native-best-practices) | Performance and correctness rules: lists, rendering, animation, images |
| [react-native-ui-ux](react-native-ui-ux) | Screen and component design, navigation patterns, gestures, accessibility |
| [react-native-app-updates](react-native-app-updates) | OTA updates with EAS Update plus native store-update prompts |
| [react-native-push-notifications](react-native-push-notifications) | FCM/APNs with React Native Firebase, foreground display, deep links from a tap |
| [react-native-deeplink](react-native-deeplink) | Custom schemes, universal links and app links with EAS Build |
| [react-native-oauth-google](react-native-oauth-google) | Google Sign-In with Supabase, Firebase or a custom backend |
| [react-native-oauth-apple](react-native-oauth-apple) | Apple Sign-In with expo-apple-authentication |
| [react-native-firebase-analytics-crashlytics](react-native-firebase-analytics-crashlytics) | Consent-gated Analytics and PII-free Crashlytics on Expo SDK 58 |
| [react-native-keyboard-controller](react-native-keyboard-controller) | Keyboard handling on iOS and Android, keyboard-aware forms and bottom sheets |
| [react-native-i18n](react-native-i18n) | i18next with bundled per-namespace locales and a language switcher |
| [react-native-maps](react-native-maps) | Service areas, navigation hand-off, live location, nearby-provider maps |
| [react-native-country-phone-input](react-native-country-phone-input) | Country picker with flags and E.164 phone input |
| [react-native-network-logger](react-native-network-logger) | Dev-only in-app network inspector |
| [react-native-screen-capture](react-native-screen-capture) | Blocking screenshots and recording, and the iOS pitfalls |

## Workflow

| Skill | What it covers |
|---|---|
| [jira-qa](jira-qa) | QA a Jira ticket on the iOS simulator: test plan, real taps, fix, retest |
| [ticket-batch](ticket-batch) | Run a batch of Jira tickets with parallel agents, one commit per ticket |
| [profile-check-enhancement](profile-check-enhancement) | Audit, score and fix a developer's CV, LinkedIn, GitHub and portfolio; tailor the CV to a job post; guided LinkedIn edits |
