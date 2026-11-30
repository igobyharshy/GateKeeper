package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.cloud.ProfileSync
import com.igobyharshy.gatekeeper.cloud.RemoteProfile
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Profile
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** The JSON the phone and the web (shared/phone.ts) exchange through `phone_profiles`. */
class ProfileSyncTest {

    @Test fun pausedForeverTravelsAsASafeNumber() {
        val p = Profile(id = "a", name = "Games", pausedUntil = Long.MAX_VALUE, updatedAt = 5)
        val wire = ProfileSync.toWire(p).jsonObject
        assertEquals(ProfileSync.PAUSED_FOREVER, wire["pausedUntil"]!!.jsonPrimitive.long)
        val back = ProfileSync.fromWire(RemoteProfile("a", wire, updated_ms = 9, updated_by = "web"))!!
        assertEquals(Long.MAX_VALUE, back.pausedUntil)
        assertEquals(9, back.updatedAt)
    }

    @Test fun roundTripKeepsEverything() {
        val p = Profile(
            id = "b",
            name = "Creators",
            items = listOf(Item.Keywords(listOf("drama")), Item.Apps(listOf("com.instagram.android"))),
            conditions = listOf(Condition.UsageLimit(45), Condition.Time(emptyList())),
            updatedAt = 42,
        )
        val back = ProfileSync.fromWire(RemoteProfile("b", ProfileSync.toWire(p).jsonObject, updated_ms = 42))
        assertEquals(p, back)
    }

    @Test fun readsWhatTheWebWrites() {
        // newPhoneProfile() + an edit in the web editor, as JSON.stringify writes it.
        val web = """
            {"id":"c","name":"Shorts","mode":"BLOCK","icon":"folder",
             "items":[{"type":"sections","sections":[{"sectionId":"yt_shorts","redirect":"BLOCK_SCREEN"}]},
                      {"type":"keywords","words":["anime"],"targets":{"browsersOn":true,"disabledBrowsers":[],"socialOn":false,"disabledSocial":[],"customApps":[],"disabledCustomApps":[]}}],
             "conditions":[{"type":"usage_limit","minutes":30,"perHour":false,"days":[1,2,3,4,5,6,7],"warnMinutesBefore":null},
                           {"type":"time","ranges":[{"startMinute":540,"endMinute":1080}],"days":[1,2,3,4,5]}],
             "pausedUntil":null,"createdAt":1764460800000,"updatedAt":1764460900000}
        """.trimIndent()
        val obj = Store.json.parseToJsonElement(web) as JsonObject
        val p = ProfileSync.fromWire(RemoteProfile("c", obj, updated_ms = 1764460900000, updated_by = "web"))
        assertNotNull(p)
        p!!
        assertNull(p.pausedUntil)
        assertEquals(2, p.items.size)
        assertEquals(false, (p.items[1] as Item.Keywords).targets.socialOn)
        assertEquals(setOf(1, 2, 3, 4, 5), (p.conditions[1] as Condition.Time).days)
        assertEquals(null, (p.conditions[0] as Condition.UsageLimit).warnMinutesBefore)
    }

    @Test fun brokenRowsAreSkipped() {
        assertNull(ProfileSync.fromWire(RemoteProfile("d", null)))
        val bad = Store.json.parseToJsonElement("""{"name":"x","items":[{"type":"nope"}]}""") as JsonObject
        assertNull(ProfileSync.fromWire(RemoteProfile("d", bad)))
    }
}
