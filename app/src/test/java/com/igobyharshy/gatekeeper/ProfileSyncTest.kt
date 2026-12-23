package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.cloud.ProfileSync
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.SiteRule
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Build 26: the account's profiles (`block_sets`, the same JSON the web writes) as the phone enforces them. */
class ProfileSyncTest {

    private fun obj(s: String) = Store.json.parseToJsonElement(s).jsonObject

    private val youtube = obj(
        """
        {"id":"p1","name":"YouTube rabbit holes","enabled":true,"config":{
          "days":[true,true,true,true,true,false,false],"from":540,"to":1080,"allowanceMinutes":30,
          "block":[
            {"field":"ytChannel","op":"equals","value":"UCX6OQ3DkcsbYNE6H8uQQuVA","label":"MrBeast"},
            {"field":"ytChannel","op":"contains","value":"@AsmonTV"},
            {"field":"reddit","op":"equals","value":"/r/Drama/"},
            {"field":"domain","op":"equals","value":"reddit.com"},
            {"field":"url","op":"prefix","value":"youtube.com/shorts"},
            {"field":"page","op":"contains","value":"drama"},
            {"field":"app","op":"equals","value":"victory.exe","label":"Victory"},
            {"field":"app","op":"equals","value":"com.instagram.android","label":"Instagram"},
            {"field":"domain","op":"contains","value":"pinterest","and":[{"field":"page","op":"contains","value":"anime"}]},
            {"field":"ytCategory","op":"equals","value":"Gaming"}
          ],
          "phone":{"sections":["ig_reels"],"opens":5,"wifi":["Home"]}}}
        """,
    )

    @Test fun everyRuleThePhoneCanEnforce() {
        val p = ProfileSync.toProfile(youtube)!!
        assertEquals("YouTube rabbit holes", p.name)
        assertEquals(listOf("mrbeast", "@asmontv"), p.items.filterIsInstance<Item.Channels>().single().names)
        assertEquals(listOf("r/drama"), p.items.filterIsInstance<Item.Communities>().single().names)
        assertEquals(listOf(SiteRule("domain", "equals", "reddit.com"), SiteRule("url", "prefix", "youtube.com/shorts")), p.items.filterIsInstance<Item.Sites>().single().rules)
        assertEquals(listOf("drama"), p.items.filterIsInstance<Item.Keywords>().single().words)
        // Windows apps stay on the computer; "and" rules and YouTube categories need a browser extension.
        assertEquals(listOf("com.instagram.android"), p.items.filterIsInstance<Item.Apps>().single().packages)
        assertEquals("ig_reels", p.items.filterIsInstance<Item.Sections>().single().sections.single().sectionId)
        val time = p.conditions.filterIsInstance<Condition.Time>().single()
        assertEquals(setOf(1, 2, 3, 4, 5), time.days)
        assertEquals(540, time.ranges.single().startMinute)
        assertEquals(30, p.conditions.filterIsInstance<Condition.UsageLimit>().single().minutes)
        assertEquals(5, p.conditions.filterIsInstance<Condition.LaunchCount>().single().opens)
        assertEquals(setOf("Home"), p.conditions.filterIsInstance<Condition.Wifi>().single().ssids)
        assertNull(p.pausedUntil)
    }

    @Test fun reelsAndPostsLimitsAndTheirCounter() {
        val p = ProfileSync.toProfile(obj("""{"id":"r","name":"Reels","enabled":true,"config":{"block":[],"days":[true,true,true,true,true,false,false],"phone":{"sections":["ig_reels"],"reels":30,"posts":100,"counter":false}}}"""))!!
        val c = p.conditions.filterIsInstance<Condition.Scrolled>().single()
        assertEquals(30, c.reels); assertEquals(100, c.posts); assertEquals(false, c.counter); assertEquals((1..5).toSet(), c.days)
        val none = ProfileSync.toProfile(obj("""{"id":"n","name":"None","enabled":true,"config":{"block":[],"phone":{"reels":0}}}"""))!!
        assertTrue(none.conditions.none { it is Condition.Scrolled })
        val shown = ProfileSync.toProfile(obj("""{"id":"s","name":"Shown","enabled":true,"config":{"block":[],"phone":{"posts":50}}}"""))!!
        assertEquals(true, shown.conditions.filterIsInstance<Condition.Scrolled>().single().counter)
    }

    @Test fun offIsPausedAndAllowOnlyIsTheMode() {
        val p = ProfileSync.toProfile(obj("""{"id":"x","name":"Focus","enabled":false,"config":{"block":[],"phone":{"allowOnly":true,"allSites":true}}}"""))!!
        assertEquals(Long.MAX_VALUE, p.pausedUntil)
        assertEquals(Mode.ALLOW_ONLY, p.mode)
        assertTrue(p.items.any { it is Item.Websites && "*" in it.entries })
        assertTrue(p.conditions.isEmpty())
    }

    @Test fun aProfileForOtherDevicesIsOffOnThisPhone() {
        val b = obj("""{"id":"x","name":"Work","enabled":true,"config":{"block":[],"devices":["pc1","phone2"]}}""")
        assertEquals(Long.MAX_VALUE, ProfileSync.toProfile(b, "phone1")!!.pausedUntil)
        assertNull(ProfileSync.toProfile(b, "phone2")!!.pausedUntil)
        val everywhere = obj("""{"id":"y","name":"All","enabled":true,"config":{"block":[],"devices":[]}}""")
        assertNull(ProfileSync.toProfile(everywhere, "phone1")!!.pausedUntil)
    }

    @Test fun hideDistractionsBecomeQuietBacksAndFeedSwitches() {
        val d = obj("""{"youtube":{"on":true,"feed":true,"shorts":true},"instagram":{"on":false,"reels":true},"twitter":{"following":true}}""")
        val rules = ProfileSync.hideProfile(d)!!.items.filterIsInstance<Item.Sections>().single().sections.associate { it.sectionId to it.redirect }
        assertEquals(Redirect.OPEN_SUBSCRIPTIONS, rules["yt_home"])
        assertEquals(Redirect.QUIET_BACK, rules["yt_shorts"])
        assertNull(rules["ig_reels"]) // Instagram is switched off as a whole
        assertEquals(Redirect.OPEN_FOLLOWING, rules["tw_foryou"])
        assertNull(ProfileSync.hideProfile(JsonObject(emptyMap())))
    }

    @Test fun whileLockedNothingIsGivenUp() {
        val old = listOf(
            Profile(id = "a", name = "A", items = listOf(Item.Keywords(listOf("drama", "gossip")))),
            Profile(id = "b", name = "B", items = listOf(Item.Apps(listOf("com.x")))),
        )
        val incoming = listOf(
            Profile(id = "a", name = "A", items = listOf(Item.Keywords(listOf("drama", "prank"))), pausedUntil = Long.MAX_VALUE),
            Profile(id = "c", name = "New", items = listOf(Item.Apps(listOf("com.y")))),
        )
        val out = ProfileSync.keepWhileLocked(old, incoming).associateBy { it.id }
        assertEquals(setOf("drama", "prank", "gossip"), out["a"]!!.items.filterIsInstance<Item.Keywords>().single().words.toSet())
        assertNull(out["a"]!!.pausedUntil) // turned off elsewhere: stays on here
        assertTrue("b" in out) // deleted elsewhere: kept here
        assertTrue("c" in out) // new: taken
    }

    @Test fun redditNamesAndPhoneApps() {
        assertEquals("r/askreddit", ProfileSync.normReddit("https://www.reddit.com/r/AskReddit/"))
        assertEquals("u/spez", ProfileSync.normReddit("user/spez"))
        assertNull(ProfileSync.normReddit("just words"))
        assertTrue(ProfileSync.isPhoneApp("com.instagram.android"))
        assertTrue(!ProfileSync.isPhoneApp("victory.exe"))
        assertTrue(!ProfileSync.isPhoneApp("uwp:Microsoft.Photos"))
    }

    /** Quick blocks: one profile each, blocking all day until its end; ended ones are dropped even while locked. */
    @Test fun quickBlocksAreProfilesUntilTheirEnd() {
        val now = 1_000_000L
        val list = Store.json.parseToJsonElement(
            """[{"kind":"app","id":"com.instagram.android","name":"Instagram","until":2000000},
               {"kind":"site","id":"reddit.com","name":"reddit.com","until":2000000},
               {"kind":"site","id":"x.com","name":"x.com","until":500000},
               {"kind":"app","id":"steam.exe","name":"Steam","until":2000000}]"""
        ) as kotlinx.serialization.json.JsonArray
        val ps = ProfileSync.quickProfiles(list, now)
        assertEquals(2, ps.size)
        assertEquals(Item.Apps(listOf("com.instagram.android")), ps[0].items.single())
        assertEquals(Item.Sites(listOf(SiteRule("domain", "equals", "reddit.com"))), ps[1].items.single())
        assertTrue(ps.all { it.conditions.isEmpty() && it.pausedUntil == null && it.name == "Blocked for now" })
        assertTrue(com.igobyharshy.gatekeeper.cloud.LockedMerge.quickEnded(ps[0].id, 2_000_000L))
        assertTrue(!com.igobyharshy.gatekeeper.cloud.LockedMerge.quickEnded(ps[0].id, now))
        assertTrue(!com.igobyharshy.gatekeeper.cloud.LockedMerge.quickEnded("p1", now))
    }
}
