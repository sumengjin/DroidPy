package org.droidpy.app.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/** Native representation of EditorSettings. Defaults match src/App.tsx. */
data class NativeEditorPreferences(
    val fontSize: Int = 14,
    val tabSize: Int = 4,
    val wordWrap: Boolean = true,
    val showSymbolBar: Boolean = true,
    val theme: String = "dark",
    val locale: String = "zh-TW",
    val enable3dBg: Boolean = true,
    val atmosphere3dMode: String = "auto",
    val workspaceTransparency: Int = 35
)

private data class NativeChoice(val id: String, val label: String)

private val nativeThemes = listOf(
    NativeChoice("rose", "櫻花蜜桃"),
    NativeChoice("peony", "胭脂牡丹"),
    NativeChoice("champagne", "香檳珍珠"),
    NativeChoice("lavender", "薰衣草霧紫"),
    NativeChoice("matcha", "抹茶生乳捲"),
    NativeChoice("milktea", "焦糖厚奶茶"),
    NativeChoice("sky", "海鹽蘇打糖"),
    NativeChoice("berry", "絲絨莓果夜"),
    NativeChoice("rosegold", "黑曜玫瑰金"),
    NativeChoice("moonrose", "月影薔薇"),
    NativeChoice("aurorapink", "極光粉霧"),
    NativeChoice("starry", "星夜紫羅蘭"),
    NativeChoice("dark", "極夜深灰"),
    NativeChoice("light", "晨光純白")
)

@Composable
fun NativeSettingsCategoryContent(
    category: NativeSettingsCategory,
    preferences: NativeEditorPreferences,
    onPreferencesChange: (NativeEditorPreferences) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(0.dp)) {
        when (category) {
            NativeSettingsCategory.APPEARANCE -> {
                PreferenceSectionTitle("介面主題", "選擇 DroidPy 的整體配色")
                nativeThemes.forEach { option ->
                    RadioPreference(
                        title = option.label,
                        selected = preferences.theme == option.id,
                        onClick = { onPreferencesChange(preferences.copy(theme = option.id)) }
                    )
                }
            }
            NativeSettingsCategory.EDITOR -> {
                PreferenceSectionTitle("字體大小", "目前 " + preferences.fontSize + " sp")
                SliderPreference(
                    value = preferences.fontSize.toFloat(),
                    valueRange = 11f..22f,
                    steps = 10,
                    valueLabel = preferences.fontSize.toString() + " sp",
                    onValueChange = { onPreferencesChange(preferences.copy(fontSize = it.toInt().coerceIn(11, 22))) }
                )
                HorizontalDivider()
                PreferenceSectionTitle("縮排寬度", "Python 程式碼的 Tab 空格數")
                listOf(2, 4).forEach { size ->
                    RadioPreference(
                        title = "$size 個空格",
                        selected = preferences.tabSize == size,
                        onClick = { onPreferencesChange(preferences.copy(tabSize = size)) }
                    )
                }
                HorizontalDivider()
                SwitchPreference(
                    title = "自動換行",
                    summary = "長行內容在編輯區內自動折行",
                    checked = preferences.wordWrap,
                    onCheckedChange = { onPreferencesChange(preferences.copy(wordWrap = it)) }
                )
                SwitchPreference(
                    title = "符號快捷列",
                    summary = "在編輯區顯示常用程式符號",
                    checked = preferences.showSymbolBar,
                    onCheckedChange = { onPreferencesChange(preferences.copy(showSymbolBar = it)) }
                )
            }
            NativeSettingsCategory.WORKSPACE -> {
                SwitchPreference(
                    title = "3D 動態背景",
                    summary = "依時間與季節呈現動態背景",
                    checked = preferences.enable3dBg,
                    onCheckedChange = { onPreferencesChange(preferences.copy(enable3dBg = it)) }
                )
                PreferenceSectionTitle("工作區透明度", "目前 " + preferences.workspaceTransparency.coerceIn(0, 100) + "%")
                SliderPreference(
                    value = preferences.workspaceTransparency.coerceIn(0, 100).toFloat(),
                    valueRange = 0f..100f,
                    steps = 99,
                    valueLabel = preferences.workspaceTransparency.coerceIn(0, 100).toString() + "%",
                    enabled = preferences.enable3dBg,
                    onValueChange = { onPreferencesChange(preferences.copy(workspaceTransparency = it.toInt().coerceIn(0, 100))) }
                )
                HorizontalDivider(Modifier.padding(vertical = 12.dp))
                PreferenceSectionTitle("背景效果", "自動模式會依時間與季節調整")
                listOf(
                    NativeChoice("auto", "自動"),
                    NativeChoice("petals", "花瓣"),
                    NativeChoice("snow", "雪"),
                    NativeChoice("rain", "雨"),
                    NativeChoice("starlight", "星光")
                ).forEach { option ->
                    RadioPreference(
                        title = option.label,
                        selected = preferences.atmosphere3dMode == option.id,
                        enabled = preferences.enable3dBg,
                        onClick = { onPreferencesChange(preferences.copy(atmosphere3dMode = option.id)) }
                    )
                }
            }
            NativeSettingsCategory.PYTHON -> {
                PreferenceSectionTitle("Python 執行環境", "執行引擎仍由現有執行環境管理流程負責。")
                PreferenceInfoRow("Pyodide", "沙盒 Python 執行環境")
                PreferenceInfoRow("Termux", "Android 原生 Python 與系統套件環境")
            }
            NativeSettingsCategory.PACKAGES -> {
                PreferenceSectionTitle("套件管理", "保留獨立的套件管理流程")
                PreferenceInfoRow("APT / pkg", "使用 Termux 官方及預編譯套件來源")
                PreferenceInfoRow("PyPI / pip", "依 Android ARM64、Python ABI 與 wheel 相容性安裝")
            }
            NativeSettingsCategory.STORAGE -> {
                PreferenceSectionTitle("檔案與儲存", "檔案瀏覽、備份及外部儲存權限由原生檔案管理頁處理。")
            }
            NativeSettingsCategory.LANGUAGE -> {
                PreferenceSectionTitle("介面語言", "切換操作介面與提示文字")
                listOf(
                    NativeChoice("zh-TW", "繁體中文"),
                    NativeChoice("zh-CN", "简体中文"),
                    NativeChoice("en", "English"),
                    NativeChoice("ja", "日本語")
                ).forEach { option ->
                    RadioPreference(
                        title = option.label,
                        selected = preferences.locale == option.id,
                        onClick = { onPreferencesChange(preferences.copy(locale = option.id)) }
                    )
                }
            }
            NativeSettingsCategory.ABOUT -> {
                PreferenceSectionTitle("關於 DroidPy", "版本資訊與更新管理將整合到此分類。")
            }
        }
    }
}

@Composable
private fun PreferenceSectionTitle(title: String, summary: String? = null) {
    Column(Modifier.fillMaxWidth().padding(top = 16.dp, bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        if (summary != null) Text(summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun RadioPreference(
    title: String,
    selected: Boolean,
    summary: String? = null,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    Row(Modifier.fillMaxWidth().clickable(enabled = enabled, onClick = onClick).padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(vertical = 8.dp)) {
            Text(title, style = MaterialTheme.typography.bodyLarge)
            if (summary != null) Text(summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        RadioButton(selected = selected, onClick = null, enabled = enabled)
    }
}

@Composable
private fun SwitchPreference(
    title: String,
    summary: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(end = 16.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, style = MaterialTheme.typography.bodyLarge)
            Text(summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
}

@Composable
private fun SliderPreference(
    value: Float,
    valueRange: ClosedFloatingPointRange<Float>,
    steps: Int,
    valueLabel: String,
    enabled: Boolean = true,
    onValueChange: (Float) -> Unit
) {
    Column(Modifier.fillMaxWidth().padding(bottom = 12.dp)) {
        Text(valueLabel, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
        Slider(value = value, onValueChange = onValueChange, valueRange = valueRange, steps = steps, enabled = enabled)
    }
}

@Composable
private fun PreferenceInfoRow(title: String, summary: String) {
    Column(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(title, style = MaterialTheme.typography.bodyLarge)
        Text(summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
}
