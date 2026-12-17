package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.cloud.LockedMerge
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.KeywordTargets
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.SectionRule
import com.igobyharshy.gatekeeper.model.SiteRule
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.TimeRange
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Strict Mode on this phone (the P0 bug): while it is locked a sync may add blocking and may not
 * remove any. Every kind of loosening is a row here and must not reach the phone; every tightening
 * and every new profile must; after an unlock (or inside an "unlocked for a while" window) the next
 * sync takes the account as it is.
 */
class StrictSyncTest {
    private val now = 1_700_000_000_000L
    private val weekdays = setOf(1, 2, 3, 4, 5)
    private val allDays = (1..7).toSet()
    private val locked = StrictMode(enabled = true)

    private fun profile(
        id: String = "a",
        items: List<Item> = listOf(Item.Apps(listOf("com.one", "com.two"))),
        conditions: List<Condition> = emptyList(),
        mode: Mode = Mode.BLOCK,
        pausedUntil: Long? = null,
        name: String = "Profile",
    ) = Profile(id = id, name = name, mode = mode, items = items, conditions = conditions, pausedUntil = pausedUntil, createdAt = 0)

    private fun time(from: Int, to: Int, days: Set<Int> = allDays) = Condition.Time(listOf(TimeRange(from, to)), days)

    /** What a sync does on a phone whose Strict Mode is [strict], holding [old] and [adult], when the account says [incoming]. */
    private fun sync(old: List<Profile>, incoming: List<Profile>, hide: Profile? = null, adult: Boolean = false, held: Boolean = false, strict: StrictMode = locked): AppState =
        LockedMerge.applyPull(AppState(profiles = old, adult = held, strict = strict), incoming, hide, adult, now)

    private fun one(old: Profile, incoming: Profile?) = sync(listOf(old), listOfNotNull(incoming)).profiles.associateBy { it.id }["a"]

    private fun apps(p: Profile?) = p?.items?.filterIsInstance<Item.Apps>()?.flatMap { it.packages }?.toSet().orEmpty()
    private fun active(p: Profile?) = p != null && !p.isPaused(now)

    // The account's side of a change, applied while the phone is locked ---------------------------

    @Test fun aProfileDeletedElsewhereKeepsBlocking() {
        val out = sync(listOf(profile()), emptyList()).profiles
        assertEquals(listOf("a"), out.map { it.id })
        assertTrue(active(out.single()))
    }

    @Test fun aProfileTurnedOffElsewhereKeepsBlocking() {
        assertTrue(active(one(profile(), profile(pausedUntil = Long.MAX_VALUE))))
    }

    @Test fun aProfilePausedElsewhereKeepsBlocking() {
        assertTrue(active(one(profile(), profile(pausedUntil = now + 3_600_000))))
    }

    @Test fun aProfileScopedAwayFromThisPhoneKeepsBlocking() {
        // toProfile turns a profile meant only for other devices into a paused one.
        assertTrue(active(one(profile(), profile(pausedUntil = Long.MAX_VALUE, name = "Work only"))))
    }

    @Test fun aRuleRemovedElsewhereStaysEveryItemKind() {
        val old = profile(items = listOf(
            Item.Keywords(listOf("drama", "gossip")), Item.Apps(listOf("com.one", "com.two")), Item.Websites(listOf("a.com", "b.com")),
            Item.Sites(listOf(SiteRule("domain", "equals", "a.com"), SiteRule("domain", "equals", "b.com"))),
            Item.Channels(listOf("x", "y")), Item.Communities(listOf("r/x", "r/y")),
            Item.Sections(listOf(SectionRule("ig_reels"), SectionRule("yt_shorts"))),
        ))
        val fewer = profile(items = listOf(
            Item.Keywords(listOf("drama")), Item.Apps(listOf("com.one")), Item.Websites(listOf("a.com")),
            Item.Sites(listOf(SiteRule("domain", "equals", "a.com"))),
            Item.Channels(listOf("x")), Item.Communities(listOf("r/x")), Item.Sections(listOf(SectionRule("ig_reels"))),
        ))
        val out = one(old, fewer)!!
        assertEquals(setOf("drama", "gossip"), out.items.filterIsInstance<Item.Keywords>().single().words.toSet())
        assertEquals(setOf("com.one", "com.two"), apps(out))
        assertEquals(setOf("a.com", "b.com"), out.items.filterIsInstance<Item.Websites>().single().entries.toSet())
        assertEquals(2, out.items.filterIsInstance<Item.Sites>().single().rules.size)
        assertEquals(setOf("x", "y"), out.items.filterIsInstance<Item.Channels>().single().names.toSet())
        assertEquals(setOf("r/x", "r/y"), out.items.filterIsInstance<Item.Communities>().single().names.toSet())
        assertEquals(setOf("ig_reels", "yt_shorts"), out.items.filterIsInstance<Item.Sections>().single().sections.map { it.sectionId }.toSet())
    }

    @Test fun aWholeRuleKindRemovedElsewhereStays() {
        val old = profile(items = listOf(Item.Apps(listOf("com.one")), Item.Keywords(listOf("drama")), Item.Sections(listOf(SectionRule("ig_reels")))))
        val out = one(old, profile(items = listOf(Item.Apps(listOf("com.one")))))!!
        assertEquals(3, out.items.size)
    }

    @Test fun aSectionTurnedIntoASofterRedirectStaysAsItWas() {
        val old = profile(items = listOf(Item.Sections(listOf(SectionRule("ig_home", Redirect.BLOCK_SCREEN)))))
        val soft = profile(items = listOf(Item.Sections(listOf(SectionRule("ig_home", Redirect.OPEN_MESSAGES)))))
        assertEquals(Redirect.BLOCK_SCREEN, one(old, soft)!!.items.filterIsInstance<Item.Sections>().single().sections.single().redirect)
        // …and the other way round is a tightening.
        assertEquals(Redirect.BLOCK_SCREEN, one(soft, old)!!.items.filterIsInstance<Item.Sections>().single().sections.single().redirect)
    }

    @Test fun keywordPlacesSwitchedOffElsewhereStayOn() {
        val old = profile(items = listOf(Item.Keywords(listOf("w"), KeywordTargets(browsersOn = true, socialOn = true, disabledSocial = emptySet(), customApps = setOf("com.c")))))
        val off = profile(items = listOf(Item.Keywords(listOf("w"), KeywordTargets(browsersOn = false, socialOn = false, disabledSocial = setOf("com.instagram.android"), customApps = emptySet()))))
        val t = one(old, off)!!.items.filterIsInstance<Item.Keywords>().single().targets
        assertTrue(t.browsersOn)
        assertTrue(t.socialOn)
        assertTrue(t.disabledSocial.isEmpty())
        assertEquals(setOf("com.c"), t.customApps)
    }

    @Test fun anAllowanceRaisedElsewhereStaysAsItWas() {
        val old = profile(conditions = listOf(Condition.UsageLimit(30)))
        val out = one(old, profile(conditions = listOf(Condition.UsageLimit(60))))!!
        assertEquals(30, out.conditions.filterIsInstance<Condition.UsageLimit>().single().minutes)
    }

    @Test fun anAllowanceLoweredElsewhereIsTaken() {
        val out = one(profile(conditions = listOf(Condition.UsageLimit(60))), profile(conditions = listOf(Condition.UsageLimit(20))))!!
        assertEquals(20, out.conditions.filterIsInstance<Condition.UsageLimit>().single().minutes)
    }

    @Test fun anAllowanceAddedElsewhereIsALooseningSoItWaits() {
        // No allowance means "blocks as soon as its hours begin"; adding one gives free time.
        val out = one(profile(), profile(conditions = listOf(Condition.UsageLimit(45))))!!
        assertTrue(out.conditions.none { it is Condition.UsageLimit })
    }

    @Test fun anAllowanceRemovedElsewhereIsTaken() {
        val out = one(profile(conditions = listOf(Condition.UsageLimit(45))), profile())!!
        assertTrue(out.conditions.none { it is Condition.UsageLimit })
    }

    @Test fun opensRaisedStayAndOpensLoweredAreTaken() {
        assertEquals(3, one(profile(conditions = listOf(Condition.LaunchCount(3))), profile(conditions = listOf(Condition.LaunchCount(9))))!!.conditions.filterIsInstance<Condition.LaunchCount>().single().opens)
        assertEquals(2, one(profile(conditions = listOf(Condition.LaunchCount(3))), profile(conditions = listOf(Condition.LaunchCount(2))))!!.conditions.filterIsInstance<Condition.LaunchCount>().single().opens)
    }

    @Test fun hoursNarrowedElsewhereStayAsTheyWere() {
        val out = one(profile(conditions = listOf(time(9 * 60, 18 * 60))), profile(conditions = listOf(time(10 * 60, 17 * 60))))!!
        val t = out.conditions.filterIsInstance<Condition.Time>().single()
        assertTrue(t.ranges.any { it.startMinute <= 9 * 60 && it.endMinute >= 18 * 60 })
    }

    @Test fun hoursWidenedElsewhereAreTaken() {
        val out = one(profile(conditions = listOf(time(9 * 60, 18 * 60))), profile(conditions = listOf(time(8 * 60, 20 * 60))))!!
        val t = out.conditions.filterIsInstance<Condition.Time>().single()
        assertTrue(t.ranges.any { it.startMinute <= 8 * 60 && it.endMinute >= 20 * 60 })
    }

    @Test fun daysDroppedElsewhereStayAndDaysAddedAreTaken() {
        val old = profile(conditions = listOf(time(9 * 60, 18 * 60, weekdays)))
        assertEquals(weekdays, one(old, profile(conditions = listOf(time(9 * 60, 18 * 60, setOf(1, 2)))))!!.conditions.filterIsInstance<Condition.Time>().single().days)
        assertEquals(allDays, one(old, profile(conditions = listOf(time(9 * 60, 18 * 60, allDays))))!!.conditions.filterIsInstance<Condition.Time>().single().days)
    }

    @Test fun aScheduleChangedElsewhereKeepsTheOldTimesAndAddsTheNew() {
        val out = one(profile(conditions = listOf(time(9 * 60, 12 * 60, setOf(1)))), profile(conditions = listOf(time(9 * 60, 12 * 60, setOf(2)))))!!
        assertEquals(setOf(1, 2), out.conditions.filterIsInstance<Condition.Time>().single().days)
    }

    @Test fun aHoursLimitAddedElsewhereIsALooseningSoItWaits() {
        // No hours means "always"; adding hours blocks less.
        val out = one(profile(), profile(conditions = listOf(time(9 * 60, 18 * 60))))!!
        assertTrue(out.conditions.none { it is Condition.Time })
    }

    @Test fun hoursRemovedElsewhereAreTaken() {
        assertTrue(one(profile(conditions = listOf(time(9 * 60, 18 * 60))), profile())!!.conditions.none { it is Condition.Time })
    }

    @Test fun aWifiConditionChangedElsewhereKeepsTheOldNetworks() {
        val out = one(profile(conditions = listOf(Condition.Wifi(setOf("Home")))), profile(conditions = listOf(Condition.Wifi(setOf("Work")))))!!
        assertEquals(setOf("Home", "Work"), out.conditions.filterIsInstance<Condition.Wifi>().single().ssids)
    }

    @Test fun aWifiConditionAddedElsewhereWaitsAndOneRemovedIsTaken() {
        assertTrue(one(profile(), profile(conditions = listOf(Condition.Wifi(setOf("Home")))))!!.conditions.none { it is Condition.Wifi })
        assertTrue(one(profile(conditions = listOf(Condition.Wifi(setOf("Home")))), profile())!!.conditions.none { it is Condition.Wifi })
    }

    @Test fun aReelsLimitRaisedOrRemovedElsewhereWaitsAndOneLoweredIsTaken() {
        fun scrolled(p: Profile?) = p!!.conditions.filterIsInstance<Condition.Scrolled>().single()
        val old = profile(conditions = listOf(Condition.Scrolled(reels = 20)))
        assertEquals(20, scrolled(one(old, profile(conditions = listOf(Condition.Scrolled(reels = 50))))).reels)
        assertEquals(10, scrolled(one(old, profile(conditions = listOf(Condition.Scrolled(reels = 10))))).reels)
        // Taking the Reels limit away while adding posts: both limits hold.
        val both = scrolled(one(old, profile(conditions = listOf(Condition.Scrolled(posts = 40)))))
        assertEquals(20, both.reels); assertEquals(40, both.posts)
    }

    @Test fun anAllowOnlyProfileSwitchedToBlockingStaysAllowOnly() {
        val old = profile(mode = Mode.ALLOW_ONLY, items = listOf(Item.Apps(listOf("com.ok"))))
        val out = one(old, profile(mode = Mode.BLOCK, items = listOf(Item.Apps(listOf("com.ok")))))!!
        assertEquals(Mode.ALLOW_ONLY, out.mode)
    }

    @Test fun anAllowOnlyListGrowingIsALooseningAndShrinkingIsATightening() {
        val old = profile(mode = Mode.ALLOW_ONLY, items = listOf(Item.Apps(listOf("com.ok", "com.also"))))
        assertEquals(setOf("com.ok", "com.also"), apps(one(old, profile(mode = Mode.ALLOW_ONLY, items = listOf(Item.Apps(listOf("com.ok", "com.also", "com.new")))))))
        assertEquals(setOf("com.ok"), apps(one(old, profile(mode = Mode.ALLOW_ONLY, items = listOf(Item.Apps(listOf("com.ok")))))))
    }

    @Test fun aBlockingProfileSwitchedToAllowOnlyWaitsForTheUnlock() {
        val old = profile(items = listOf(Item.Apps(listOf("com.one"))))
        val out = one(old, profile(mode = Mode.ALLOW_ONLY, items = listOf(Item.Apps(listOf("com.one")))))!!
        assertEquals(Mode.BLOCK, out.mode)
        assertEquals(setOf("com.one"), apps(out))
    }

    // Hide distractions and adult content ---------------------------------------------------------

    private val hideOld = Profile(id = LockedMerge.HIDE_ID, name = "Hide distractions", items = listOf(Item.Sections(listOf(SectionRule("yt_shorts", Redirect.QUIET_BACK), SectionRule("ig_reels", Redirect.QUIET_BACK)))), createdAt = 0)

    @Test fun hideDistractionsTurnedOffElsewhereKeepsHiding() {
        val st = AppState(profiles = listOf(hideOld), strict = locked)
        val out = LockedMerge.applyPull(st, emptyList(), null, false, now)
        assertEquals(setOf("yt_shorts", "ig_reels"), out.profiles.single { it.id == LockedMerge.HIDE_ID }.items.filterIsInstance<Item.Sections>().single().sections.map { it.sectionId }.toSet())
    }

    @Test fun oneHideSwitchTurnedOffElsewhereStaysAndOneTurnedOnIsTaken() {
        val st = AppState(profiles = listOf(hideOld), strict = locked)
        val incoming = Profile(id = LockedMerge.HIDE_ID, name = "Hide distractions", items = listOf(Item.Sections(listOf(SectionRule("yt_shorts", Redirect.QUIET_BACK), SectionRule("tw_foryou", Redirect.OPEN_FOLLOWING)))), createdAt = 0)
        val ids = LockedMerge.applyPull(st, emptyList(), incoming, false, now).profiles.single { it.id == LockedMerge.HIDE_ID }.items.filterIsInstance<Item.Sections>().single().sections.map { it.sectionId }.toSet()
        assertEquals(setOf("yt_shorts", "ig_reels", "tw_foryou"), ids)
    }

    @Test fun adultContentTurnedOffElsewhereStaysOnAndTurnedOnIsTaken() {
        assertTrue(sync(emptyList(), emptyList(), adult = false, held = true).adult)
        assertTrue(sync(emptyList(), emptyList(), adult = true, held = false).adult)
    }

    // New things and tightenings arrive ---------------------------------------------------------

    @Test fun aNewProfileIsTakenWhileLocked() {
        val out = sync(listOf(profile()), listOf(profile(), profile(id = "new", items = listOf(Item.Keywords(listOf("x")))))).profiles
        assertEquals(setOf("a", "new"), out.map { it.id }.toSet())
    }

    @Test fun aRuleAddedElsewhereIsTakenWhileLocked() {
        assertEquals(setOf("com.one", "com.two", "com.three"), apps(one(profile(), profile(items = listOf(Item.Apps(listOf("com.one", "com.two", "com.three")))))))
    }

    @Test fun aProfileTurnedOnElsewhereIsTakenWhileLocked() {
        assertTrue(active(one(profile(pausedUntil = Long.MAX_VALUE), profile())))
    }

    @Test fun aProfileThatWasOffHereTakesTheAccountsVersionAsItIs() {
        val out = one(profile(pausedUntil = Long.MAX_VALUE, items = listOf(Item.Apps(listOf("com.old")))), profile(items = listOf(Item.Apps(listOf("com.fresh")))))!!
        assertEquals(setOf("com.fresh"), apps(out))
        assertTrue(active(out))
    }

    @Test fun aRenameIsTaken() {
        assertEquals("Evenings", one(profile(), profile(name = "Evenings"))!!.name)
    }

    // After the unlock ------------------------------------------------------------------------

    private val everything = listOf(
        Triple("a profile deleted", listOf(profile()), emptyList<Profile>()),
        Triple("a profile turned off", listOf(profile()), listOf(profile(pausedUntil = Long.MAX_VALUE))),
        Triple("a rule removed", listOf(profile()), listOf(profile(items = listOf(Item.Apps(listOf("com.one")))))),
        Triple("an allowance raised", listOf(profile(conditions = listOf(Condition.UsageLimit(30)))), listOf(profile(conditions = listOf(Condition.UsageLimit(90))))),
        Triple("hours narrowed", listOf(profile(conditions = listOf(time(540, 1080)))), listOf(profile(conditions = listOf(time(600, 1000))))),
        Triple("allow-only switched off", listOf(profile(mode = Mode.ALLOW_ONLY)), listOf(profile(mode = Mode.BLOCK))),
    )

    @Test fun afterTheUnlockTheNextSyncTakesTheAccountAsItIs() {
        for ((what, old, incoming) in everything) {
            val st = AppState(profiles = old, adult = true, strict = StrictMode(enabled = false))
            val out = LockedMerge.applyPull(st, incoming, null, false, now)
            assertEquals("$what: profiles", incoming, out.profiles)
            assertEquals("$what: adult", false, out.adult)
        }
    }

    @Test fun insideAnUnlockedForAWhileWindowTheNextSyncTakesTheAccountAsItIs() {
        for ((what, old, incoming) in everything) {
            val window = StrictMode(enabled = true, unlockedUntil = now + 15 * 60_000)
            val out = LockedMerge.applyPull(AppState(profiles = old, adult = true, strict = window), incoming, null, false, now)
            assertEquals("$what: profiles", incoming, out.profiles)
            assertEquals("$what: adult", false, out.adult)
        }
    }

    @Test fun whenTheWindowHasRunOutTheSyncHoldsAgain() {
        val over = StrictMode(enabled = true, unlockedUntil = now - 1)
        val out = LockedMerge.applyPull(AppState(profiles = listOf(profile()), strict = over), emptyList(), null, false, now)
        assertEquals(listOf("a"), out.profiles.map { it.id })
    }

    @Test fun whenStrictModeIsOffNothingIsHeld() {
        val out = LockedMerge.applyPull(AppState(profiles = listOf(profile()), strict = StrictMode(enabled = false)), emptyList(), null, false, now)
        assertTrue(out.profiles.isEmpty())
        assertNull(out.profiles.firstOrNull())
    }

    // Holding must never be a way to block less: whatever comes in, the result blocks everything the old one did.
    @Test fun lockedResultsAlwaysKeepTheOldApps() {
        val incoming = listOf(profile(items = listOf(Item.Apps(listOf("com.other"))), conditions = listOf(Condition.UsageLimit(5))))
        val out = one(profile(), incoming.single())!!
        assertTrue(apps(out).containsAll(setOf("com.one", "com.two")))
    }
}
