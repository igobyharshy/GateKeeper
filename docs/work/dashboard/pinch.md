# Timeline pinch: measured before and after (item 5)

`tools/screens/pinch_perf.py`: 412 px, touch, Android app mode, **4× CPU throttle** (a stand-in for a mid-range
phone), 60 finger moves applied one per frame, median of 5 runs. "Dropped" = frames over 20 ms.
Same script, same data, before (main at 28c4ec2) and after (this branch).

| Gesture | Before: mean / p95 frame | After: mean / p95 frame | Dropped frames before → after | Script (JS) before → after | Where it ends |
|---|---|---|---|---|---|
| Pinch in, both fingers on the lanes | 22.1 / 50.0 ms | 16.7 / 16.8 ms | 31 → 0 | 1798 → 387 ms | same view |
| Pinch out, both fingers on the lanes | 20.7 / 33.4 ms | 16.7 / 16.7 ms | 25 → 0 | 1785 → 335 ms | same view |
| Pinch out, 2nd finger just below the lanes | 18.5 / 16.8 ms | 16.8 / 16.7 ms | 6 → 2 | 1086 → 358 ms | before: **didn't zoom out** (a 2 h 40 m view, panned); after: the whole day |

Raw output:

Before
```
median pinch IN: mean 22.1 ms/frame, p95 50 ms, dropped (>20ms) 31/202, script 1798 ms, layout 148 ms (60x), style 378 ms, ends at: Showing 12:45 PM to 2:45 PM
median pinch OUT: mean 20.7 ms/frame, p95 33.4 ms, dropped (>20ms) 25/196, script 1785 ms, layout 145 ms (60x), style 366 ms, ends at: Showing 4:47 AM to 12:47 AM
median pinch OUT 2nd finger off the lanes: mean 18.5 ms/frame, p95 16.8 ms, dropped (>20ms) 6/180, script 1086 ms, layout 96 ms (57x), style 259 ms, ends at: Showing 11:18 AM to 1:58 PM
```
After
```
median pinch IN: mean 16.7 ms/frame, p95 16.8 ms, dropped (>20ms) 0/165, script 387 ms, layout 143 ms (60x), style 387 ms, ends at: Showing 12:45 PM to 2:45 PM
median pinch OUT: mean 16.7 ms/frame, p95 16.7 ms, dropped (>20ms) 0/180, script 335 ms, layout 140 ms (60x), style 382 ms, ends at: Showing 4:47 AM to 12:47 AM
median pinch OUT 2nd finger off the lanes: mean 16.8 ms/frame, p95 16.7 ms, dropped (>20ms) 2/175, script 358 ms, layout 150 ms (60x), style 444 ms, ends at: Showing 4:00 AM to 4:00 AM
```

## Causes and fixes
1. Every finger move re-rendered the whole timeline in React: every lane, every block (a button), and the zoom bar's
   copy of every block. → The lanes are memoised and never render during a gesture; the zoom bar's marks are memoised.
2. Every block's left and width were recomputed in React and blocks were filtered to the view, so zooming out mounted
   new buttons mid-gesture. → All blocks render once with their minutes (`data-s`, `data-d`); a layout effect writes
   `left`/`width` straight onto the blocks in view (Chrome's inline-style fast path) and parks the rest off the track.
   (A first try with CSS variables cut script time but tripled style recalculation: an inherited variable restyles
   every element under it. Measured and dropped.)
3. Grid lines and axis labels: only the ones in view, keyed by time (not by position, which remounted them every
   frame), passed through a small context so the lanes don't render; labels use one cached `Intl.DateTimeFormat`.
4. Moves are coalesced to one per animation frame.
5. The second finger only counted if it landed on the lanes (two rows, ~90 px tall). Zooming out starts with the
   fingers apart, so it often missed and the gesture became a pan. → Once a gesture starts on the lanes, a second
   finger anywhere on the screen joins the pinch.

Not measurable here: a real phone's GPU and touch sampling. Check on the phone (see the PR checklist).
