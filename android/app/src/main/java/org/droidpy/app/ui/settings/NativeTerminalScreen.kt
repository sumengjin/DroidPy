package org.droidpy.app.ui.settings

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private suspend fun terminalPost(
    endpoint: String,
    token: String,
    path: String,
    body: JSONObject
): JSONObject = withContext(Dispatchers.IO) {
    val connection = (URL(endpoint.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 10000
        readTimeout = 15000
        setRequestProperty("X-DroidPy-Token", token)
        setRequestProperty("Content-Type", "application/json; charset=utf-8")
        doOutput = true
    }
    try {
        connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val raw = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
        if (code !in 200..299) {
            val detail = try { JSONObject(raw).optString("error") } catch (_: Exception) { raw }
            error("HTTP $code: ${detail.ifBlank { "Request failed" }}")
        }
        JSONObject(raw)
    } finally {
        connection.disconnect()
    }
}

@Composable
fun NativeTerminalScreen(
    endpoint: String,
    token: String,
    locale: String,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val zh = locale == "zh-TW" || locale == "zh-CN"
    val ja = locale == "ja"
    val title = when { zh -> "原生終端機"; ja -> "ネイティブ端末"; else -> "Native terminal" }
    val hint = when { zh -> "輸入 Shell 指令，使用內嵌 Termux 執行環境" ; ja -> "組み込み Termux 環境で Shell コマンドを実行"; else -> "Run shell commands in the embedded Termux environment" }
    val runLabel = when { zh -> "執行"; ja -> "実行"; else -> "Run" }
    val stopLabel = when { zh -> "停止"; ja -> "停止"; else -> "Stop" }
    val pauseLabel = when { zh -> "暫停"; ja -> "一時停止"; else -> "Pause" }
    val resumeLabel = when { zh -> "繼續"; ja -> "再開"; else -> "Resume" }
    val clearLabel = when { zh -> "清除"; ja -> "クリア"; else -> "Clear" }
    val closeLabel = when { zh -> "返回"; ja -> "戻る"; else -> "Back" }
    val commandHint = when { zh -> "輸入指令…"; ja -> "コマンドを入力…"; else -> "Enter command…" }
    val readyLabel = when { zh -> "就緒"; ja -> "待機中"; else -> "Ready" }
    val runningLabel = when { zh -> "執行中"; ja -> "実行中"; else -> "Running" }
    val scope = rememberCoroutineScope()
    var command by remember { mutableStateOf("") }
    var output by remember { mutableStateOf("DroidPy native terminal\n") }
    val outputScrollState = rememberScrollState()

    LaunchedEffect(output) {
        outputScrollState.animateScrollTo(outputScrollState.maxValue)
    }
    var running by remember { mutableStateOf(false) }
    var paused by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf(readyLabel) }
    var activeJob by remember { mutableStateOf<Job?>(null) }

    fun append(text: String) {
        output = (output + text).takeLast(90000)
    }

    suspend fun control(path: String) {
        try {
            terminalPost(endpoint, token, path, JSONObject())
            paused = path == "/pause"
        } catch (error: Exception) {
            append("\n[DroidPy] ${error.message ?: "Request failed"}\n")
        }
    }

    fun executeCommand() {
        val value = command.trim()
        if (value.isEmpty() || running) return
        command = ""
        append("\n$ $value\n")
        running = true
        paused = false
        status = runningLabel
        activeJob = scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    val connection = (URL(endpoint.trimEnd('/') + "/shell-stream").openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 10000
                        readTimeout = 0
                        setRequestProperty("X-DroidPy-Token", token)
                        setRequestProperty("Content-Type", "application/json; charset=utf-8")
                        doOutput = true
                    }
                    try {
                        connection.outputStream.use {
                            it.write(JSONObject().put("command", value).toString().toByteArray(Charsets.UTF_8))
                        }
                        val code = connection.responseCode
                        if (code !in 200..299) {
                            val errorText = connection.errorStream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                            error("HTTP $code: $errorText")
                        }
                        connection.inputStream.bufferedReader(Charsets.UTF_8).use { reader ->
                            while (true) {
                                val line = reader.readLine() ?: break
                                if (line.isBlank()) continue
                                val event = try { JSONObject(line) } catch (_: Exception) { null } ?: continue
                                when (event.optString("type")) {
                                    "stdout" -> {
                                        val chunk = event.optString("data")
                                        withContext(Dispatchers.Main) { append(chunk) }
                                    }
                                    "done" -> {
                                        val exit = event.optInt("exitCode", -1)
                                        withContext(Dispatchers.Main) {
                                            append("\n[Process finished: $exit]\n")
                                        }
                                    }
                                }
                            }
                        }
                    } finally {
                        connection.disconnect()
                    }
                }
            } catch (error: Exception) {
                append("\n[DroidPy] ${error.message ?: "Terminal request failed"}\n")
            } finally {
                running = false
                paused = false
                status = readyLabel
                activeJob = null
            }
        }
    }

    BackHandler(enabled = true) {
        if (!running) onClose()
        else append("\n[DroidPy] ${if (zh) "工作仍在執行；請先停止程序" else "Process is still running; stop it before leaving"}\n")
    }

    Surface(modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
        Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Column(Modifier.weight(1f)) {
                    Text(title, style = MaterialTheme.typography.titleLarge)
                    Text(hint, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                TextButton(onClick = onClose, enabled = !running) { Text(closeLabel) }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(status, modifier = Modifier.padding(horizontal = 8.dp, vertical = 10.dp), style = MaterialTheme.typography.labelLarge)
                TextButton(onClick = { scope.launch { control(if (paused) "/resume" else "/pause") } }, enabled = running) {
                    Text(if (paused) resumeLabel else pauseLabel)
                }
                TextButton(onClick = { scope.launch { control("/stop") } }, enabled = running) { Text(stopLabel) }
                Spacer(Modifier.weight(1f))
                TextButton(onClick = { if (!running) output = "" }, enabled = !running) { Text(clearLabel) }
            }
            Surface(
                Modifier.fillMaxWidth().weight(1f),
                color = MaterialTheme.colorScheme.surfaceVariant,
                shape = MaterialTheme.shapes.medium
            ) {
                Text(
                    output,
                    Modifier.fillMaxSize().verticalScroll(outputScrollState).padding(12.dp),
                    fontFamily = FontFamily.Monospace,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = command,
                    onValueChange = { command = it },
                    modifier = Modifier.weight(1f),
                    enabled = true,
                    singleLine = true,
                    placeholder = { Text(commandHint) },
                    textStyle = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace)
                )
                Button(onClick = {
                    if (running) {
                        val input = command
                        scope.launch {
                            try {
                                terminalPost(endpoint, token, "/stdin", JSONObject().put("data", input))
                                command = ""
                            } catch (error: Exception) {
                                append("\n[DroidPy] ${error.message ?: "Input failed"}\n")
                            }
                        }
                    } else executeCommand()
                }) {
                    Text(if (running) if (zh) "送出" else "Send" else runLabel)
                }
            }
            Text(
                if (zh) "執行中的程序可透過輸入框傳送標準輸入；停止、暫停與繼續會控制同一個 Termux 程序。" else "Input is sent to the active process. Stop, pause and resume control the same Termux process.",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
