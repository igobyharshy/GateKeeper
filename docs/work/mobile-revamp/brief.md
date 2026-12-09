# Mobile experience revamp: brief

Date: 2026-12-09. Requested by the owner.

> I want the app experience, the mobile app experience, to be really, really, really, really good. It should be at the next level so we need to revamp the mobile experience.
> 1. Make sure you scan through all the screens, all the flows, everything.
> 2. Research and identify where you can improve the UX, literally improve the UX, and make things even better for the mobile experience.
> 3. By the end I want it to be verified. When it's done the screenshot should again be verified by the UX tester to identify if everything is done. If there are still any flaws, identify them again, give it back to the programmer, and identify again. Give it back to the programmer until, UX-wise, it's fully satisfied.

Scope: the phone experience of the Android app = the web app in embed mode (`?embed=android`, phone widths 360–412) plus the native Android screens (Strict, setup/permissions, block screen, onboarding, browsers).
Functional testing on a real phone is done by the owner by hand; automated build/tests still run.

## Owner decisions (2026-12-09)
1. Settings becomes the 4th tab in the bottom bar (Dashboard · Blocking · Partners · Settings). The "Gatekeeper" brand bar goes; each page gets one top bar with its title and actions.
2. Block screen: always say why (profile + matched rule), but keep a short pause before Go back works (friction is intended).
3. Scope: web app on the phone + native Android screens (Strict, setup/permissions, block screen, onboarding).
4. Extras in scope: warning banner when blocking is off (Accessibility/permission revoked), a Quick Settings tile, Android share sheet for partner invites.
