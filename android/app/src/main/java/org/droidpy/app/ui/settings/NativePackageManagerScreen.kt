package org.droidpy.app.ui.settings

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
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
                error("HTTP " + code + ": " + detail)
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
            if (code !in 200..299) error("HTTP " + code + ": " + raw)
            JSONObject(raw)
        } finally { c.disconnect() }
    }

private fun quotePackage(value: String) = "'" + value.replace("'", "'\\''") + "'"

private fun normalizePackageName(value: String) = value.trim().lowercase().replace(Regex("[-_.]+"), "-")

private val protectedAptPackages = setOf("apt", "dpkg", "bash", "dash", "coreutils", "python", "python-pip", "busybox", "termux-tools", "libandroid-support", "libc++")
private val protectedPipPackages = setOf("pip", "setuptools", "wheel")

private val packageNamePattern = Regex("[A-Za-z0-9][A-Za-z0-9_.+:-]{0,127}")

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
    var category by remember { mutableStateOf("all") }
    var tierFilter by remember { mutableStateOf("all") }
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
    var showOutput by remember { mutableStateOf(true) }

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
            output = (if (zh) "環境讀取失敗：" else "Environment read failed: ") +
                (e.message ?: "Unknown error")
            showOutput = true
        } finally { loading = false }
    }

    suspend fun runOperation(path: String, body: JSONObject, label: String) {
        if (busy) return
        busy = true
        showOutput = true
        try {
            output = label + "\n" + packagePost(endpoint, token, path, body)
            refreshInventory()
        } catch (e: Exception) {
            output = (if (zh) "操作失敗：" else "Operation failed: ") +
                (e.message ?: "Unknown error")
        } finally { busy = false }
    }

    LaunchedEffect(endpoint, token) { refreshInventory() }
    BackHandler(onBack = onClose)

    val installed = if (source == "apt") aptPackages else pipPackages
    val filteredInstalled = remember(installed, search) {
        if (search.isBlank()) installed
        else installed.filter { it.contains(search.trim(), ignoreCase = true) }
    }
    val validPackage = packageName.trim().matches(packageNamePattern)
    val catalogMatches = remember(search, category, tierFilter) {
        searchNativePackageCatalog(search, category).filter { tierFilter == "all" || it.tier == tierFilter }
    }

    Surface(modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize()) {
            // Native app bar: a clear back action and a single, predictable refresh action.
            Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 2.dp) {
                Row(
                    Modifier.fillMaxWidth().statusBarsPadding().heightIn(min = 60.dp)
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(onClick = onClose, enabled = !busy) {
                        Text(if (zh) "返回" else "Back")
                    }
                    Column(Modifier.weight(1f).padding(start = 8.dp)) {
                        Text(
                            if (zh) "套件管理" else "Package manager",
                            style = MaterialTheme.typography.titleLarge,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            if (zh) "管理 Android 執行環境中的套件" else "Manage packages in the Android runtime",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1
                        )
                    }
                    TextButton(
                        enabled = !busy && !loading,
                        onClick = { scope.launch { refreshInventory() } }
                    ) { Text(if (loading) "…" else if (zh) "重新整理" else "Refresh") }
                }
            }

            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                // Compact runtime status card, using the active theme's native Material surface.
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                    shape = RoundedCornerShape(20.dp)
                ) {
                    Column(
                        Modifier.fillMaxWidth().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                if (zh) "執行環境" else "Runtime",
                                style = MaterialTheme.typography.titleMedium,
                                modifier = Modifier.weight(1f)
                            )
                            AssistChip(
                                onClick = {},
                                enabled = false,
                                label = {
                                    Text(
                                        if (hasPython) {
                                            if (zh) "Python 就緒" else "Python ready"
                                        } else {
                                            if (zh) "尚未就緒" else "Not ready"
                                        }
                                    )
                                }
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                            Column(Modifier.weight(1f)) {
                                Text("Python", style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(pythonVersion, style = MaterialTheme.typography.bodyLarge)
                            }
                            Column(Modifier.weight(1f)) {
                                Text(if (zh) "裝置架構" else "Architecture",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(arch, style = MaterialTheme.typography.bodyLarge)
                            }
                            Column(Modifier.weight(1f)) {
                                Text(if (zh) "已安裝" else "Installed",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(installed.size.toString(), style = MaterialTheme.typography.bodyLarge)
                            }
                        }
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (zh) "套件來源" else "Package source",
                        style = MaterialTheme.typography.titleMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = source == "apt",
                            onClick = { if (!busy) { source = "apt"; search = "" } },
                            label = { Text("APT / pkg") }
                        )
                        FilterChip(
                            selected = source == "pip",
                            onClick = { if (!busy) { source = "pip"; search = "" } },
                            label = { Text("PyPI / pip") }
                        )
                    }
                    Text(
                        if (source == "apt") {
                            if (zh) "使用 Termux 官方套件來源。" else "Uses the Termux package repositories."
                        } else {
                            if (zh) "使用 PyPI，並套用 DroidPy 的 Android／Python 相容性規則。" else
                                "Uses PyPI with DroidPy Android/Python compatibility rules."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (zh) "搜尋套件" else "Find packages",
                        style = MaterialTheme.typography.titleMedium)
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !busy,
                        singleLine = true,
                        shape = RoundedCornerShape(16.dp),
                        label = { Text(if (zh) "套件名稱或關鍵字" else "Package name or keyword") },
                        trailingIcon = {
                            if (search.isNotEmpty()) {
                                TextButton(onClick = { search = "" }, enabled = !busy) {
                                    Text(if (zh) "清除" else "Clear")
                                }
                            }
                        }
                    )
                    Button(
                        enabled = !busy && search.trim().matches(packageNamePattern),
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        onClick = {
                            val name = search.trim()
                            scope.launch {
                                busy = true
                                showOutput = true
                                output = if (zh) "正在搜尋套件…" else "Searching packages…"
                                try {
                                    val command = if (source == "apt") {
                                        "pkg search " + quotePackage(name)
                                    } else {
                                        "python -m pip index versions " + quotePackage(name)
                                    }
                                    output = packagePost(endpoint, token, "/shell",
                                        JSONObject().put("command", command))
                                } catch (e: Exception) {
                                    output = e.message ?: "Request failed"
                                } finally { busy = false }
                            }
                        }
                    ) { Text(if (zh) "搜尋來源套件庫" else "Search repository") }
                }

                Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(if (zh) "套件目錄" else "Package catalog",
                            style = MaterialTheme.typography.titleMedium,
                            modifier = Modifier.weight(1f))
                        Text("${catalogMatches.size}" + (if (zh) " 項" else " items"),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Row(
                        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(7.dp)
                    ) {
                        listOf("all", "popular", "niche").forEach { tier ->
                            FilterChip(
                                selected = tierFilter == tier,
                                onClick = { tierFilter = tier },
                                label = { Text(when (tier) {
                                    "all" -> if (zh) "全部等級" else "All tiers"
                                    "popular" -> if (zh) "常用" else "Popular"
                                    else -> if (zh) "進階" else "Advanced"
                                }) }
                            )
                        }
                    }
                    Row(
                        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(7.dp)
                    ) {
                        nativePackageCategories.forEach { id ->
                            val label = when (id) {
                                "all" -> if (zh) "全部" else "All"
                                "crawler" -> if (zh) "爬蟲網路" else "Crawler"
                                "data" -> if (zh) "科學數據" else "Data"
                                "media" -> if (zh) "影音文件" else "Media"
                                "web" -> if (zh) "Web API" else "Web/API"
                                "niche" -> if (zh) "進階套件" else "Advanced"
                                else -> if (zh) "系統工具" else "System"
                            }
                            FilterChip(
                                selected = category == id,
                                onClick = { category = id },
                                label = { Text(label) }
                            )
                        }
                    }
                    if (catalogMatches.isEmpty()) {
                        Text(
                            if (zh) "沒有符合條件的目錄套件，可直接搜尋來源套件庫。" else
                                "No catalog matches. You can still search the package repository.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    } else {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                            shape = RoundedCornerShape(18.dp)
                        ) {
                            Column {
                                catalogMatches.forEachIndexed { index, item ->
                                    val isPolars = item.name.equals("polars", true)
                                    val polarsAptInstalled = isPolars && aptPackages.any { normalizePackageName(it.substringBefore("==")) == "python-polars" }
                                    val targetInstalled = if (item.mode == "pkg") {
                                        aptPackages.any { normalizePackageName(it.substringBefore("==")) == normalizePackageName(item.target) }
                                    } else {
                                        pipPackages.any { normalizePackageName(it.substringBefore("==")) == normalizePackageName(item.target) } || polarsAptInstalled
                                    }
                                    val actionMode = if (polarsAptInstalled) "apt" else if (item.mode == "pkg") "apt" else "pip"
                                    val actionTarget = if (polarsAptInstalled) "python-polars" else item.target
                                    val protectedTarget = if (actionMode == "apt") actionTarget.lowercase() in protectedAptPackages else actionTarget.lowercase() in protectedPipPackages
                                    Column(
                                        Modifier.fillMaxWidth()
                                            .clickable(enabled = !busy) {
                                                packageName = item.target
                                                source = if (item.mode == "pkg") "apt" else "pip"
                                                output = item.runtimeHint
                                                showOutput = true
                                            }
                                            .padding(horizontal = 14.dp, vertical = 12.dp),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Text(
                                                item.name,
                                                modifier = Modifier.weight(1f),
                                                style = MaterialTheme.typography.titleSmall
                                            )
                                            Text(
                                                if (item.tier == "popular") {
                                                    if (zh) "常用" else "Popular"
                                                } else {
                                                    if (zh) "進階" else "Advanced"
                                                },
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        Text(
                                            item.description,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Text(
                                            (if (zh) "建議來源：" else "Suggested source: ") +
                                                (if (item.mode == "pkg") "Termux APT · " else "PyPI · ") +
                                                item.target,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.secondary
                                        )
                                        Text(
                                            item.runtimeHint,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                                            if (targetInstalled) {
                                                OutlinedButton(
                                                    enabled = !busy && !protectedTarget,
                                                    onClick = {
                                                        packageName = actionTarget
                                                        source = actionMode
                                                        confirmRemove = true
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 18.dp, vertical = 8.dp)
                                                ) { Text(if (zh) "移除" else "Remove") }
                                            } else {
                                                Button(
                                                    enabled = !busy && !loading,
                                                    onClick = {
                                                        source = if (item.mode == "pkg") "apt" else "pip"
                                                        packageName = item.target
                                                        scope.launch {
                                                            runOperation(
                                                                "/install-stream",
                                                                JSONObject().put("mode", item.mode)
                                                                    .put("target", item.target)
                                                                    .put("trustedHost", trustedHost),
                                                                (if (zh) "安裝 " else "Installing ") + item.name
                                                            )
                                                        }
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 18.dp, vertical = 8.dp)
                                                ) { Text(if (zh) "一鍵安裝" else "Install") }
                                            }
                                        }
                                    }
                                    if (index != catalogMatches.lastIndex) {
                                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f))
                                    }
                                }
                            }
                        }
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            if (zh) "已安裝套件" else "Installed packages",
                            style = MaterialTheme.typography.titleMedium,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            filteredInstalled.size.toString() + (if (zh) " 項" else " items"),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    if (loading && installed.isEmpty()) {
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                    } else if (filteredInstalled.isEmpty()) {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Text(
                                if (installed.isEmpty()) {
                                    if (zh) "尚無已安裝套件，或清單仍在載入。" else "No installed packages, or inventory is still loading."
                                } else {
                                    if (zh) "沒有符合搜尋條件的套件。" else "No installed packages match this search."
                                },
                                Modifier.fillMaxWidth().padding(16.dp),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    } else {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                            shape = RoundedCornerShape(18.dp)
                        ) {
                            Column {
                                filteredInstalled.take(120).forEachIndexed { index, item ->
                                    Row(
                                        Modifier.fillMaxWidth()
                                            .clickable(enabled = !busy) {
                                                packageName = item.substringBefore("==").trim()
                                            }
                                            .padding(horizontal = 14.dp, vertical = 11.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(Modifier.weight(1f)) {
                                            Text(
                                                item.substringBefore("=="),
                                                style = MaterialTheme.typography.bodyMedium,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            if (item.contains("==")) {
                                                Text(
                                                    item.substringAfter("=="),
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }
                                        val installedName = item.substringBefore("==").trim()
                                        val protected = if (source == "apt") installedName.lowercase() in protectedAptPackages else installedName.lowercase() in protectedPipPackages
                                        TextButton(
                                            enabled = !busy && !protected,
                                            onClick = {
                                                packageName = installedName
                                                confirmRemove = true
                                            }
                                        ) { Text(if (zh) "移除" else "Remove") }
                                    }
                                    if (index != filteredInstalled.lastIndex && index != 119) {
                                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f))
                                    }
                                }
                            }
                        }
                        if (filteredInstalled.size > 120) {
                            Text(
                                if (zh) "目前顯示前 120 項；可使用上方搜尋縮小範圍。" else
                                    "Showing the first 120 entries. Use search to narrow the list.",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (zh) "套件操作" else "Package actions",
                        style = MaterialTheme.typography.titleMedium)
                    OutlinedTextField(
                        value = packageName,
                        onValueChange = { packageName = it },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !busy,
                        singleLine = true,
                        shape = RoundedCornerShape(16.dp),
                        label = { Text(if (zh) "套件名稱" else "Package name") },
                        supportingText = {
                            Text(if (zh) "可從已安裝清單點選，也可直接輸入套件名稱。" else
                                "Select an installed package above or enter a package name.")
                        }
                    )
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            enabled = !busy && validPackage,
                            modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                            onClick = {
                                val name = packageName.trim()
                                scope.launch {
                                    runOperation(
                                        "/install-stream",
                                        JSONObject().put("mode", if (source == "apt") "pkg" else "pip")
                                            .put("target", name).put("trustedHost", trustedHost),
                                        if (zh) "安裝結果" else "Install result"
                                    )
                                }
                            }
                        ) { Text(if (zh) "安裝" else "Install") }
                        OutlinedButton(
                            enabled = !busy && validPackage,
                            modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                            onClick = {
                                val name = packageName.trim()
                                scope.launch {
                                    runOperation(
                                        "/install-stream",
                                        JSONObject().put("mode", if (source == "apt") "pkg-upgrade" else "pip-upgrade")
                                            .put("target", name).put("trustedHost", trustedHost),
                                        if (zh) "更新結果" else "Upgrade result"
                                    )
                                }
                            }
                        ) { Text(if (zh) "更新" else "Upgrade") }
                    }
                    OutlinedButton(
                        enabled = !busy && validPackage,
                        modifier = Modifier.fillMaxWidth().heightIn(min = 46.dp),
                        onClick = { confirmRemove = true }
                    ) { Text(if (zh) "移除所選套件" else "Remove selected package") }
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            if (zh) "操作結果" else "Operation details",
                            style = MaterialTheme.typography.titleMedium,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = { showOutput = !showOutput }) {
                            Text(if (showOutput) (if (zh) "收合" else "Hide") else (if (zh) "展開" else "Show"))
                        }
                    }
                    if (busy) {
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                        Row(verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                            Text(if (zh) "套件操作進行中，請稍候…" else "Package operation in progress…",
                                style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    if (showOutput) {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Text(
                                output.ifBlank { if (zh) "尚無操作記錄。" else "No operation output yet." },
                                Modifier.fillMaxWidth().padding(14.dp),
                                style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
            }
        }
    }

    if (confirmRemove) {
        AlertDialog(
            onDismissRequest = { confirmRemove = false },
            title = { Text(if (zh) "確認移除套件" else "Confirm package removal") },
            text = {
                Text(
                    if (zh) "確定要移除「" + packageName.trim() + "」嗎？這可能影響其他套件的相依關係。"
                    else "Remove '" + packageName.trim() + "'? This may affect dependent packages."
                )
            },
            confirmButton = {
                TextButton(
                    enabled = !busy,
                    onClick = {
                        confirmRemove = false
                        val safeName = quotePackage(packageName.trim())
                        val command = if (source == "apt") "pkg uninstall -y " + safeName
                            else "python -m pip uninstall -y " + safeName
                        scope.launch {
                            runOperation("/shell", JSONObject().put("command", command),
                                if (zh) "移除結果" else "Removal result")
                        }
                    }
                ) { Text(if (zh) "確認移除" else "Remove") }
            },
            dismissButton = {
                TextButton(onClick = { confirmRemove = false }) {
                    Text(if (zh) "取消" else "Cancel")
                }
            }
        )
    }
}
