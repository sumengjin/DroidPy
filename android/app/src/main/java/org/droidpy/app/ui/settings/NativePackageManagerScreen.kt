package org.droidpy.app.ui.settings

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private suspend fun packageApi(endpoint: String, token: String, path: String, body: JSONObject): String =
    withContext(Dispatchers.IO) {
        val c = (URL(endpoint.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"; connectTimeout = 10000; readTimeout = 120000
            setRequestProperty("X-DroidPy-Token", token)
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            doOutput = true
        }
        try {
            c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val stream = if (c.responseCode in 200..299) c.inputStream else c.errorStream
            stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "HTTP ${c.responseCode}"
        } finally { c.disconnect() }
    }

private fun quotePackage(value: String) = "'" + value.replace("'", "'\\''") + "'"

@Composable
fun NativePackageManagerScreen(
    endpoint: String,
    token: String,
    locale: String,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val zh = locale == "zh-TW" || locale == "zh-CN"
    val scope = rememberCoroutineScope()
    var source by remember { mutableStateOf("apt") }
    var query by remember { mutableStateOf("") }
    var installName by remember { mutableStateOf("") }
    var output by remember { mutableStateOf(if (zh) "選擇套件來源並搜尋套件。" else "Choose a package source and search.") }
    var busy by remember { mutableStateOf(false) }
    BackHandler(onBack = onClose)
    Surface(modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(if (zh) "原生套件管理" else "Native package manager", style = MaterialTheme.typography.titleLarge)
                TextButton(onClick = onClose) { Text(if (zh) "返回" else "Back") }
            }
            Text(if (zh) "APT 使用 Termux 官方套件來源；PyPI 安裝透過現有 Android ARM64／Python 相容性檢查。" else "APT uses official Termux repositories. PyPI installs use the existing Android ARM64 and Python compatibility checks.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(enabled = !busy, onClick = { source = "apt" }) { Text("APT / pkg") }
                Button(enabled = !busy, onClick = { source = "pip" }) { Text("PyPI / pip") }
            }
            OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), singleLine = true, label = { Text(if (zh) "搜尋套件" else "Search packages") })
            Button(enabled = !busy && query.matches(Regex("[A-Za-z0-9][A-Za-z0-9_.+:-]{0,127}")), onClick = {
                busy = true
                scope.launch {
                    output = try {
                        val cmd = if (source == "apt") "pkg search ${quotePackage(query.trim())}" else "python -m pip index versions ${quotePackage(query.trim())}"
                        packageApi(endpoint, token, "/shell", JSONObject().put("command", cmd))
                    } catch (e: Exception) { e.message ?: "Request failed" }
                    busy = false
                }
            }) { Text(if (zh) "搜尋" else "Search") }
            OutlinedTextField(installName, { installName = it }, Modifier.fillMaxWidth(), singleLine = true, label = { Text(if (zh) "安裝套件名稱" else "Package name to install") })
            Button(enabled = !busy && installName.matches(Regex("[A-Za-z0-9][A-Za-z0-9_.+:-]{0,127}")), onClick = {
                busy = true
                scope.launch {
                    output = try {
                        packageApi(endpoint, token, "/install-stream", JSONObject().put("mode", if (source == "apt") "pkg" else "pip").put("target", installName.trim()))
                    } catch (e: Exception) { e.message ?: "Request failed" }
                    busy = false
                }
            }) { Text(if (zh) "安裝" else "Install") }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(enabled = !busy && installName.matches(Regex("[A-Za-z0-9][A-Za-z0-9_.+:-]{0,127}")), onClick = {
                    busy = true
                    scope.launch {
                        output = try {
                            val name = quotePackage(installName.trim())
                            val cmd = if (source == "apt") "pkg upgrade -y $name" else "python -m pip install --upgrade $name"
                            packageApi(endpoint, token, "/shell", JSONObject().put("command", cmd))
                        } catch (e: Exception) { e.message ?: "Request failed" }
                        busy = false
                    }
                }) { Text(if (zh) "更新" else "Upgrade") }
                OutlinedButton(enabled = !busy && installName.matches(Regex("[A-Za-z0-9][A-Za-z0-9_.+:-]{0,127}")), onClick = {
                    busy = true
                    scope.launch {
                        output = try {
                            val name = quotePackage(installName.trim())
                            val cmd = if (source == "apt") "pkg uninstall -y $name" else "python -m pip uninstall -y $name"
                            packageApi(endpoint, token, "/shell", JSONObject().put("command", cmd))
                        } catch (e: Exception) { e.message ?: "Request failed" }
                        busy = false
                    }
                }) { Text(if (zh) "移除" else "Remove") }
            }
            if (busy) CircularProgressIndicator()
            Text(if (zh) "執行結果" else "Output", style = MaterialTheme.typography.titleMedium)
            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = MaterialTheme.shapes.medium) {
                Text(output, Modifier.fillMaxWidth().padding(12.dp), style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}
