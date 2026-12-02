package org.droidpy.app.ui.terminal

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NativeTerminalProtocolTest {
    @Test
    fun parsesStdoutChunksWithoutLosingUnicode() {
        assertEquals(
            NativeTerminalEvent.Output("請輸入數字："),
            NativeTerminalEvent.parse("""{"type":"stdout","data":"請輸入數字："}""")
        )
    }

    @Test
    fun parsesCompletionExitCodeAndDuration() {
        assertEquals(
            NativeTerminalEvent.Finished(127, 45L),
            NativeTerminalEvent.parse("""{"type":"done","exitCode":127,"durationMs":45}""")
        )
    }

    @Test
    fun ignoresUnknownAndMalformedEvents() {
        assertNull(NativeTerminalEvent.parse("""{"type":"heartbeat"}"""))
        assertNull(NativeTerminalEvent.parse("not-json"))
        assertNull(NativeTerminalEvent.parse(""))
    }
}
