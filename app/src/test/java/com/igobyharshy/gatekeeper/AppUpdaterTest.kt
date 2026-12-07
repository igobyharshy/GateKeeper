package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.update.AppUpdater
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AppUpdaterTest {
    private fun release(vararg names: String) =
        """{"tag_name":"latest","assets":[${names.joinToString(",") { """{"name":"$it","browser_download_url":"https://github.com/x/releases/download/latest/$it","size":1}""" }}]}"""

    @Test fun the_numbered_apk_gives_the_build() {
        val u = AppUpdater.parse(release("Gatekeeper-build-37-abc1234.apk", "Gatekeeper.apk"))
        assertEquals(37, u?.build)
        assertEquals("https://github.com/x/releases/download/latest/Gatekeeper-build-37-abc1234.apk", u?.url)
    }

    @Test fun order_of_assets_does_not_matter() {
        assertEquals(41, AppUpdater.parse(release("Gatekeeper.apk", "Gatekeeper-build-41-0f0f0f0.apk"))?.build)
    }

    @Test fun no_numbered_apk_means_no_update() {
        assertNull(AppUpdater.parse(release("Gatekeeper.apk")))
        assertNull(AppUpdater.parse(release("screenshots.zip")))
        assertNull(AppUpdater.parse("""{"assets":[]}"""))
    }

    @Test fun not_a_release_means_no_update() {
        assertNull(AppUpdater.parse(""))
        assertNull(AppUpdater.parse("""{"message":"Not Found"}"""))
        assertNull(AppUpdater.parse("<html>rate limited</html>"))
    }
}
