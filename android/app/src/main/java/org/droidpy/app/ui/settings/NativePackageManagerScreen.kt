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

private suspend fun packagePost(endpoint: String, token: String, path: String, body: JSONObject): String =
    withContext(Dispatchers.IO) {
        val c = (URL(endpoint.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10000
            readTimeout = 180000
            setRequestProperty("X-DroidPy-Token", token)
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            doOutput = true
        }
        try {
            c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            val raw = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val detail = try {
                    JSONObject(raw).optString("error").takeIf { it.isNotBlank() }
                } catch (_: Exception) {
                    null
                } ?: raw.takeIf { it.isNotBlank() } ?: "Request failed"
                error("HTTP $code: $detail")
            }
            raw
        } finally { c.disconnect() }
    }

private suspend fun packageHealth(endpoint: String, token: String): JSONObject =
    withContext(Dispatchers.IO) {
        val c = (URL(endpoint.trimEnd('/') + "/health").openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 10000
            readTimeout = 30000
            setRequestProperty("X-DroidPy-Token", token)
        }
        try {
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            val raw = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "{}"
            if (code !in 200..299) error("HTTP $code: $raw")
            JSONObject(raw)
        } finally { c.disconnect() }
    }

private fun quotePackage(value: String) = "'" + value.replace("'", "'\\''") + "'"

private fun JSONObject.readNames(key: String): List<String> {
    val array = optJSONArray(key) ?: return emptyList()
    return (0 until array.length()).mapNotNull { array.optString(it).takeIf(String::isNotBlank) }
}

@Composable
fun NativePackageManagerScreen(
    endpoint: String,
    token: String,
    locale: String,
    trustedHost: Boolean = false,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val zh = locale == "zh-TW" || locale == "zh-CN"
    val scope = rememberCoroutineScope()
    var source by remember { mutableStateOf("apt") }
    var search by remember { mutableStateOf("") }
    var packageName by remember { mutableStateOf("") }
    var output by remember { mutableStateOf(if (zh) "正在讀取套件環境…" else "Loading package environment…") }
    var busy by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    var hasPython by remember { mutableStateOf(false) }
    var pythonVersion by remember { mutableStateOf("—") }
    var arch by remember { mutableStateOf("—") }
    var aptPackages by remember { mutableStateOf(emptyList<String>()) }
    var pipPackages by remember { mutableStateOf(emptyList<String>()) }
    var confirmRemove by remember { mutableStateOf(false) }

    suspend fun refreshInventory() {
        loading = true
        try {
            val info = packageHealth(endpoint, token)
            hasPython = info.optBoolean("hasPython", false)
            pythonVersion = info.optString("pythonVersion", "—")
            arch = info.optString("arch", "—")
            aptPackages = info.readNames("installedPkgPackages").sortedBy { it.lowercase() }
            pipPackages = info.readNames("installedPipPackages").sortedBy { it.lowercase() }
        } catch (e: Exception) {
            output = (if (zh) "環境讀取失敗：" else "Environment read failed: ") + (e.message ?: "Unknown error")
        } finally { loading = false }
    }

    suspend fun runOperation(path: String, body: JSONObject, label: String) {
        if (busy) return
        busy = true
        try {
            output = packagePost(endpoint, token, path, body)
            output = label + "\n" + output
            refreshInventory()
        } catch (e: Exception) {
            output = (if (zh) "操作失敗：" else "Operation failed: ") + (e.message ?: "Unknown error")
        } finally { busy = false }
    }

    LaunchedEffect(endpoint, token) { refreshInventory() }
    BackHandler(onBack = onClose)

    Surface(modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(if (zh) "原生套件管理" else "Native package manager", style = MaterialTheme.typography.titleLarge)
            Text(
                if (zh) "APT 使用 Termux 套件來源；PyPI 安裝與更新使用 DroidPy 的 Android／Python 相容性規則。"
                else "APT uses Termux repositories. PyPI installs and upgrades use DroidPy Android/Python compatibility rules.",
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = MaterialTheme.shapes.medium) {
                Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(if (zh) "執行環境" else "Runtime", style = MaterialTheme.typography.titleMedium)
                    Text("Python: " + pythonVersion + "  ·  " + (if (zh) "架構" else "Architecture") + ": " + arch)
                    Text(
                        if (hasPython) (if (zh) "Python 已就緒" else "Python is ready")
                        else (if (zh) "尚未偵測到可執行的 Python" else "Executable Python was not detected"),
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedButton(enabled = !busy && !loading, onClick = { scope.launch { refreshInventory() } }) {
                        Text(if (loading) (if (zh) "讀取中…" else "Loading…") else (if (zh) "重新整理清單" else "Refresh list"))
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = source == "apt", onClick = { if (!busy) source = "apt" }, label = { Text("APT / pkg") })
                FilterChip(selected = source == "pip", onClick = { if (!busy) source = "pip" }, label = { Text("PyPI / pip") })
            }
            OutlinedTextField(
                value = search, onValueChange = { search = it }, modifier = Modifier.fillMaxWidth(),
                enabled = !busy, singleLine = true, label = { Text(if (zh) "搜尋套件" else "Search packages") }
            )
            Button(
                enabled = !busy && search.trim().matches(Regex("[A-Za-z0-9][A-Za-z0-9_.+:-]{0,127}")),
                onClick = {
                    val name = search.trim()
                    scope.launch {
                        busy = true
                        output = try {
                            val command = if (source == "apt") "pkg search " + quotePackage(name)
                                else "python -m pip index versions " + quotePackage(name)
                            packagePost(endpoint, token, "/shell", JSONObject().put("command", command))
                        } catch (e: Exception) { e.message ?: "Request failed" }
                        busy = false
                    }
                }
            ) { Text(if (zh) "搜尋" else "Search") }

            Text(if (zh) "已安裝套件" else "Installed packages", style = MaterialTheme.typography.titleMedium)
            val installed = if (source == "apt") aptPackages else pipPackages
            Text((if (zh) "共 " else "Total: ") + installed.size + (if (zh) " 個" else ""))
            if (loading && installed.isEmpty()) {
                LinearProgressIndicator(Modifier.fillMaxWidth())
            } else if (installed.isEmpty()) {
                Text(if (zh) "目前沒有可顯示的套件，或清單尚未載入。" else "No packages to display, or inventory is not loaded.")
            } else {
                installed.take(120).forEach { item ->
                    TextButton(enabled = !busy, onClick = { packageName = item.substringBefore("==").trim() }) {
                        Text(item, modifier = Modifier.fillMaxWidth(), style = MaterialTheme.typography.bodyMedium)
                    }
                }
                if (installed.size > 120) Text(if (zh) "僅顯示前 120 項。" else "Showing first 120 entries.")
            }

            OutlinedTextField(
                value = packageName, onValueChange = { packageName = it }, modifier = Modifier.fillMaxWidth(),
                enabled = !busy, singleLine = true, label = { Text(if (zh) "套件名稱" else "Package name") }
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    enabled = !busy && packageName.trim().matches(Regex("[A-Za-z0-9][A-Za-z0-9_.+:-]{0,127}")),
                    onClick = {
                        val name = packageName.trim()
                        scope.launch {
                            runOperation(
                                "/install-stream",
                                JSONObject().put("mode", if (source == "apt") "pkg" else "pip").put("target", name).put("trustedHost", trustedHost),
                                if (zh) "安裝結果" else "Install result"
                            )
                        }
                    }
                ) { Text(if (zh) "安裝" else "Install") }
                OutlinedButton(
                    enabled = !busy && packageName.trim().matches(Regex("[A-Za-z0-9][A-Za-z0-9_.+:-]{0,127}")),
                    onClick = {
                        val name = packageName.trim()
                        scope.launch {
                            runOperation(
                                "/install-stream",
                                JSONObject().put("mode", if (source == "apt") "pkg-upgrade" else "pip-upgrade").put("target", name).put("trustedHost", trustedHost),
                                if (zh) "更新結果" else "Upgrade result"
                            )
                        }
                    }
                ) { Text(if (zh) "更新" else "Upgrade") }
                OutlinedButton(
                    enabled = !busy && packageName.trim().matches(Regex("[A-Za-z0-9][A-Za-z0-9_.+:-]{0,127}")),
                    onClick = { confirmRemove = true }
                ) { Text(if (zh) "移除" else "Remove") }
            }
            if (busy) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CircularProgressIndicator()
                Text(if (zh) "套件操作進行中…" else "Package operation in progress…")
            }
            Text(if (zh) "操作輸出" else "Operation output", style = MaterialTheme.typography.titleMedium)
            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = MaterialTheme.shapes.medium) {
                Text(output, Modifier.fillMaxWidth().padding(12.dp), style = MaterialTheme.typography.bodySmall)
            }
        }
    }

    if (confirmRemove) {
        AlertDialog(
            onDismissRequest = { confirmRemove = false },
            title = { Text(if (zh) "確認移除套件" else "Confirm package removal") },
            text = { Text(if (zh) "確定要移除「" + packageName + "」嗎？這可能影響相依套件。" else "Remove '" + packageName + "'? This may affect dependent packages.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmRemove = false
                    val safeName = quotePackage(packageName.trim())
                    val command = if (source == "apt") "pkg uninstall -y " + safeName
                        else "python -m pip uninstall -y " + safeName
                    scope.launch {
                        runOperation("/shell", JSONObject().put("command", command), if (zh) "移除結果" else "Removal result")
                    }
                }) { Text(if (zh) "確認移除" else "Remove") }
            },
            dismissButton = {
                TextButton(onClick = { confirmRemove = false }) { Text(if (zh) "取消" else "Cancel") }
            }
        )
    }
}
