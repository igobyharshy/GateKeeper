# S1 round 1: merged fix list (director)

Sources: test-ux-s1-r1.md (FAIL: 2 majors), visual inspector round 1 (PASS: 0 majors; report in the director's thread, shots in /home/claude/shots/s1-r1-visual/). Later-slice findings are NOT in this list.

## Must fix (majors)
1. **UX-S1-01 FAB covers the last Hide-distractions switch on Blocking** (switch 328-380 x 735-767, FAB 340-396 x 739-795, scroll at max; bottom padding 44 px, design says 88). Repro 412 and 360, light and dark. The visual inspector believed the 88 px padding was in place: re-measure; make the last row fully reachable above the FAB at both widths and with --sab 48. Check every other page with a FAB.
2. **UX-S1-02 Empty states flash before data arrives; layout jumps** (Blocking "Nothing blocked yet" + New profile, hide tiles "Nothing hidden", Settings > Devices "Nothing connected yet", Categories "Not sorted"; CLS 0.055 / 0.235 / 0.189 with fetch delayed 1.8 s). Show the kit Skeleton (same height as the loaded content) until data has loaded; show empty states only after a successful empty load. Cover every phone page that fetches (including Strict, Partners, Join, Settings sections). Re-test with delayed fetch (route delay 1.8 s) and require CLS <= 0.01.

## Fix (minor / polish)
3. UX-S1-03 Snackbar covers the FAB: raise the snackbar above the FAB when one is shown (or move the FAB up while a snackbar is visible).
4. UX-S1-04 SafeSearch / No NSFW chips (opt-chip) hit area 40 -> 48.
5. UX-S1-05 / S1-V02 Focus management: closing a sheet by tapping the scrim returns focus to the opener; when a sheet switches view, focus moves to the sheet title (and back to the opener row on Back).
6. UX-S1-06 Each tab tap pushes a history entry, so system Back walks through every visited tab: switching tabs must replace, not push (Back from a top-level tab leaves/closes as the design says).
7. UX-S1-07 Notifications "Off" segment hit area 43 -> 48; S1-V01 all `.seg` buttons hit area 46 -> 48 (use --target).
8. S1-V03 Confirm with an alt action at 360: stack the buttons full width (destructive last or first per the design) instead of wrapping to two rows.
9. S1-V04 Keep the sheet's height stable between views (min-height of the first view).
10. S1-V05 AppMark letter 13/24 -> a ramp role. S1-V06 `.share-item` radius 14 -> --r-md.
11. UX-S1-08 add a harness case where the profile page overflows (or use Hide on YouTube) so the scrolled-bar criterion is provable.

## Verify yourself before handing back
Rebuild; build + shared tests pass; phonecheck.py passes and extend it with a delayed-fetch CLS check (<= 0.01) and a FAB-reachability check on every page with a FAB (412/360, --sab 24 and 48); re-shoot /home/claude/shots/s1-r2-build; desktop 1280/1440 still unchanged. Commit with trailers; add a "S1 round 1 fixes" section to build.md.
