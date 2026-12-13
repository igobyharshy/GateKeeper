# When you're blocked: screenshots

- `before/`: today's block screen, pause and Strict wait. Native images come from `ci-screenshots` for `main`; web images from `tools/screens` at 412 px (`embed=True`, synthetic account).
- `after/web/<screen>-<state>.png`: each dev page state, `/dev/anchors/<screen>?state=<state>`, from a preview build at half size. Left to right: 360, 412, 600 px light, then 360, 412, 600 px dark. `*_412_text130.png` is the page at 130% zoom.
- `after/native/<name>.png`: the Roborazzi images (`AnchorScreenshotTest`) from CI for PR #26 at a third of their size, light then dark. They are also on the `ci-screenshots-pr-26` branch at full size.

All data is made up.
