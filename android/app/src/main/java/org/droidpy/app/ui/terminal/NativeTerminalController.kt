package org.droidpy.app.ui.terminal

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class NativeTerminalSnapshot(
    val output: String = "DroidPy 原生終端機已就緒。\n",
    val running: Boolean = false,
    val paused: Boolean = false,
    val exitCode: Int? = null,
    val error: String? = null
)

/** Compose terminal client; the authenticated bridge remains the process owner. */
class NativeTerminalController(
    private val endpoint: String,
    private val token: String
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mutableState = MutableStateFlow(NativeTerminalSnapshot())
    val state: StateFlow<NativeTerminalSnapshot> = mutableState.asStateFlow()

    fun runCommand(command: String) {
        val safeCommand = command.trim()
        if (safeCommand.isEmpty()) return
        startExecution("$ $safeCommand\n") {
            streamCommand(safeCommand)
        }
    }

    /** Runs the editor's current project snapshot through the same PTY stream used by the IDE. */
    fun runProject(entry: String, filesJson: String): Boolean {
        val safeEntry = entry.trim()
        if (safeEntry.isEmpty() || safeEntry.length > 1024 || filesJson.isBlank() || filesJson.length > 7 * 1024 * 1024) {
            return false
        }
        val files = try { JSONArray(filesJson) } catch (_: Exception) { return false }
        if (files.length() == 0 || files.length() > 512) return false
        val payload = JSONObject().put("entry", safeEntry).put("files", files)
        return startExecution("$ python $safeEntry\n") {
            streamRequest("/run-stream", payload)
        }
    }

    private fun startExecution(commandLine: String, execute: () -> Unit): Boolean {
        if (mutableState.value.running) return false
        mutableState.update {
            it.copy(
                output = appendBounded(it.output, commandLine),
                running = true,
                paused = false,
                exitCode = null,
                error = null
            )
        }
        scope.launch {
            try {
                withContext(Dispatchers.IO) { execute() }
            } catch (error: Exception) {
                mutableState.update {
                    it.copy(
                        output = appendBounded(it.output, "\n[DroidPy] ${error.message ?: "終端連線失敗"}\n"),
                        running = false,
                        paused = false,
                        error = error.message ?: "Terminal request failed"
                    )
                }
            }
        }
        return true
    }

    fun sendInput(value: String) {
        if (!mutableState.value.running) return
        // Keep submitted stdin visible as part of the same terminal transcript.
        mutableState.update { it.copy(output = it.output + value + "\n") }
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    postJson("/stdin", JSONObject().put("data", value + "\n"))
                }
            } catch (error: Exception) {
                mutableState.update {
                    it.copy(error = error.message ?: "Input forwarding failed")
                }
            }
        }
    }

    fun stop() {
        if (!mutableState.value.running) return
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    postJson("/stop", JSONObject().put("source", "native-terminal").put("operation", "stop"))
                }
                mutableState.update { it.copy(paused = false) }
            } catch (error: Exception) {
                mutableState.update { it.copy(error = error.message ?: "Stop failed") }
            }
        }
    }

    fun togglePause() {
        val shouldPause = !mutableState.value.paused
        if (!mutableState.value.running) return
        scope.launch {
            try {
                val response = withContext(Dispatchers.IO) {
                    postJson(if (shouldPause) "/pause" else "/resume", JSONObject())
                }
                val accepted = response.optBoolean("ok", false)
                mutableState.update {
                    it.copy(
                        paused = if (accepted) shouldPause else it.paused,
                        error = if (accepted) null else response.optString("error", "操作未完成")
                    )
                }
            } catch (error: Exception) {
                mutableState.update { it.copy(error = error.message ?: "Pause/resume failed") }
            }
        }
    }

    fun clearOutput() {
        mutableState.update { it.copy(output = "", error = null) }
    }

    private fun streamCommand(command: String) =
        streamRequest("/terminal-stream", JSONObject().put("command", command))

    private fun streamRequest(path: String, request: JSONObject) {
        val connection = openConnection(path, readTimeout = 0)
        try {
            val payload = request.toString().toByteArray(Charsets.UTF_8)
            connection.doOutput = true
            connection.setFixedLengthStreamingMode(payload.size)
            connection.outputStream.use { it.write(payload) }
            val status = connection.responseCode
            if (status !in 200..299) {
                val message = connection.errorStream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                error("HTTP $status ${message.take(300)}")
            }
            var receivedDone = false
            connection.inputStream.bufferedReader(Charsets.UTF_8).useLines { lines ->
                lines.forEach { line ->
                    when (val event = NativeTerminalEvent.parse(line)) {
                        is NativeTerminalEvent.Output -> mutableState.update {
                            it.copy(output = appendBounded(it.output, stripAnsi(event.text)))
                        }
                        is NativeTerminalEvent.Finished -> {
                            receivedDone = true
                            mutableState.update {
                                it.copy(running = false, paused = false, exitCode = event.exitCode, error = null)
                            }
                        }
                        null -> Unit
                    }
                }
            }
            if (!receivedDone) {
                mutableState.update {
                    it.copy(running = false, paused = false, error = "終端串流提前結束，請確認執行狀態")
                }
            }
        } finally {
            connection.disconnect()
        }
    }

    private fun postJson(path: String, payload: JSONObject): JSONObject {
        val connection = openConnection(path, readTimeout = 15000)
        try {
            val bytes = payload.toString().toByteArray(Charsets.UTF_8)
            connection.doOutput = true
            connection.setFixedLengthStreamingMode(bytes.size)
            connection.outputStream.use { it.write(bytes) }
            val status = connection.responseCode
            val body = (if (status in 200..299) connection.inputStream else connection.errorStream)
                ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (status !in 200..299) error("HTTP $status ${body.take(300)}")
            return if (body.isBlank()) JSONObject() else JSONObject(body)
        } finally {
            connection.disconnect()
        }
    }

    private fun openConnection(path: String, readTimeout: Int): HttpURLConnection =
        (URL(endpoint.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10000
            this.readTimeout = readTimeout
            setRequestProperty("X-DroidPy-Token", token)
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Accept", "application/x-ndjson, application/json")
            doInput = true
        }

    private fun appendBounded(current: String, next: String): String =
        (current + next).takeLast(MAX_OUTPUT_CHARS)

    private fun stripAnsi(value: String): String =
        value.replace(Regex("""\u001B\[[0-?]*[ -/]*[@-~]"""), "")
            .replace(Regex("""\u001B\][^\u0007]*(?:\u0007|\u001B\\)"""), "")

    private companion object {
        const val MAX_OUTPUT_CHARS = 90000
    }
}
