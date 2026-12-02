package org.droidpy.app.ui.terminal

import org.json.JSONObject

sealed class NativeTerminalEvent {
    data class Output(val text: String) : NativeTerminalEvent()
    data class Finished(val exitCode: Int, val durationMs: Long) : NativeTerminalEvent()

    companion object {
        fun parse(line: String): NativeTerminalEvent? {
            if (line.isBlank()) return null
            return try {
                val json = JSONObject(line)
                when (json.optString("type")) {
                    "stdout" -> Output(json.optString("data", ""))
                    "done" -> Finished(
                        exitCode = json.optInt("exitCode", -1),
                        durationMs = json.optLong("durationMs", 0L).coerceAtLeast(0L)
                    )
                    else -> null
                }
            } catch (_: Exception) {
                null
            }
        }
    }
}
