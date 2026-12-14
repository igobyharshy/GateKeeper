# The "Adult content" category rule

A built-in rule kind you can add to **any** category (Categories › a category › Rules › Adult content).
Nothing is forced into a category of ours; you choose where that time goes and how it's rated.

## What it catches

It runs the same detector as Blocking › Block adult content (`shared/adult.ts`), on what was tracked:

1. **The site** is on the built-in list of adult sites (`shared/adult-domains.ts` plus `EXTRA_DOMAINS`),
   matched as the domain or a parent of it (never as a piece of another name).
2. **The site's name** has an adult word (`HOST`: "porn", "xxx", "hentai"…).
3. **The address or the title** has an explicit word (`STRONG`), an adult site's or performer's name,
   or two different milder words (`SOFT`) in the title, three in the address.

Apps have no address, so for an app only its window or screen title can tell.

## Sources

The word and site lists started from NopoX 1.0.73's built-in list, minus what over-blocks there
(cnet.com, etsy.com, reddit.com, "bikini", ordinary names…) and its machine-translated words, extended
with our own research. Recovery and safe-for-work uses are allowed (`ALLOW`: "quit porn", r/EarthPorn…).
The header of `shared/adult.ts` has the details.

## Limits

- **Conservative.** One mild word is never enough. Expect misses (a new site, an image host, a
  page whose title says nothing) rather than false hits.
- **No page text.** Categories see what was tracked (site, address, title), not the page's text,
  so it is weaker than blocking in the browser, which also reads the page.
- **Rare false hits** (a title that quotes an explicit word): in *Where would this go?*, type it and
  press **This isn't adult**. That site (and its subdomains), app or title is remembered on that
  category's rule as "Not adult"; remove it there to count it again.
- **Where it runs.** On your devices when the dashboard sorts your time, and in your account's own
  server function (`share-events`) when a partner views it. Nothing is sent to another service.
  The "Not adult" list is stored with the category's rules in your account, like any rule.
- Ranked between a whole-site rule and a title rule: it beats "Site is reddit.com", but a title or
  channel rule you wrote still wins.
