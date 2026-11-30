package org.droidpy.app.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.selection.toggleable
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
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
    val workspaceTransparency: Int = 35,
    val autoUpdatePackages: Boolean = false,
    val pipTrustedHostEmergency: Boolean = false
)

private data class NativeChoice(val id: String, val labelKey: String)

private val nativeThemes = listOf(
    NativeChoice("rose", "theme_rose"),
    NativeChoice("peony", "theme_peony"),
    NativeChoice("champagne", "theme_champagne"),
    NativeChoice("lavender", "theme_lavender"),
    NativeChoice("matcha", "theme_matcha"),
    NativeChoice("milktea", "theme_milktea"),
    NativeChoice("sky", "theme_sky"),
    NativeChoice("berry", "theme_berry"),
    NativeChoice("rosegold", "theme_rosegold"),
    NativeChoice("moonrose", "theme_moonrose"),
    NativeChoice("aurorapink", "theme_aurorapink"),
    NativeChoice("starry", "theme_starry"),
    NativeChoice("dark", "theme_dark"),
    NativeChoice("light", "theme_light")
)

@Composable
fun NativeSettingsCategoryContent(
    category: NativeSettingsCategory,
    preferences: NativeEditorPreferences,
    onPreferencesChange: (NativeEditorPreferences) -> Unit,
    modifier: Modifier = Modifier,
    locale: String = preferences.locale,
    onOpenManager: (String) -> Unit = {}
) {
    val strings = NativeSettingsStrings(locale)
    Column(modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(0.dp)) {
        when (category) {
            NativeSettingsCategory.APPEARANCE -> {
                PreferenceSectionTitle(strings.get("theme_section"), strings.get("theme_summary"))
                nativeThemes.forEach { option ->
                    RadioPreference(
                        title = strings.get(option.labelKey),
                        selected = preferences.theme == option.id,
                        highlightSelected = true,
                        onClick = { onPreferencesChange(preferences.copy(theme = option.id)) }
                    )
                }
            }
            NativeSettingsCategory.EDITOR -> {
                PreferenceSectionTitle(strings.get("font_size"), strings.get("current") + " " + preferences.fontSize + " sp")
                SliderPreference(
                    value = preferences.fontSize.toFloat(),
                    valueRange = 11f..22f,
                    steps = 10,
                    valueLabel = preferences.fontSize.toString() + " sp",
                    onValueChange = { onPreferencesChange(preferences.copy(fontSize = it.toInt().coerceIn(11, 22))) }
                )
                HorizontalDivider()
                PreferenceSectionTitle(strings.get("indent_size"), strings.get("indent_summary"))
                listOf(2, 4).forEach { size ->
                    RadioPreference(
                        title = "$size" + strings.get("spaces"),
                        selected = preferences.tabSize == size,
                        onClick = { onPreferencesChange(preferences.copy(tabSize = size)) }
                    )
                }
                HorizontalDivider()
                SwitchPreference(
                    title = strings.get("word_wrap"),
                    summary = strings.get("word_wrap_summary"),
                    checked = preferences.wordWrap,
                    onCheckedChange = { onPreferencesChange(preferences.copy(wordWrap = it)) }
                )
                SwitchPreference(
                    title = strings.get("symbol_bar"),
                    summary = strings.get("symbol_bar_summary"),
                    checked = preferences.showSymbolBar,
                    onCheckedChange = { onPreferencesChange(preferences.copy(showSymbolBar = it)) }
                )
            }
            NativeSettingsCategory.WORKSPACE -> {
                PreferenceActionRow(
                    title = strings.get("open_native_project_files"),
                    summary = strings.get("open_native_project_files_summary"),
                    onClick = { onOpenManager("workspace") }
                )
                HorizontalDivider()
                PreferenceActionRow(
                    title = strings.get("open_native_terminal"),
                    summary = strings.get("open_native_terminal_summary"),
                    onClick = { onOpenManager("terminal") }
                )
                HorizontalDivider()
                SwitchPreference(
                    title = strings.get("dynamic_bg"),
                    summary = strings.get("dynamic_bg_summary"),
                    checked = preferences.enable3dBg,
                    onCheckedChange = { onPreferencesChange(preferences.copy(enable3dBg = it)) }
                )
                PreferenceSectionTitle(strings.get("transparency"), strings.get("current") + " " + preferences.workspaceTransparency.coerceIn(0, 100) + "%")
                SliderPreference(
                    value = preferences.workspaceTransparency.coerceIn(0, 100).toFloat(),
                    valueRange = 0f..100f,
                    steps = 99,
                    valueLabel = preferences.workspaceTransparency.coerceIn(0, 100).toString() + "%",
                    enabled = preferences.enable3dBg,
                    onValueChange = { onPreferencesChange(preferences.copy(workspaceTransparency = it.toInt().coerceIn(0, 100))) }
                )
                HorizontalDivider(Modifier.padding(vertical = 12.dp))
                PreferenceSectionTitle(strings.get("background_effects"), strings.get("background_effects_summary"))
                listOf("auto", "petals", "snow", "rain", "starlight").forEach { key ->
                    RadioPreference(
                        title = strings.get(key),
                        selected = preferences.atmosphere3dMode == key,
                        enabled = preferences.enable3dBg,
                        onClick = { onPreferencesChange(preferences.copy(atmosphere3dMode = key)) }
                    )
                }
            }
            NativeSettingsCategory.PYTHON -> {
                PreferenceSectionTitle(strings.get("python_env"), strings.get("python_env_summary"))
                SwitchPreference(
                    title = strings.get("auto_update_packages"),
                    summary = strings.get("auto_update_packages_summary"),
                    checked = preferences.autoUpdatePackages,
                    onCheckedChange = { onPreferencesChange(preferences.copy(autoUpdatePackages = it)) }
                )
                PreferenceInfoRow("Termux", strings.get("termux"))
                PreferenceActionRow(
                    title = strings.get("open_python_manager"),
                    summary = strings.get("open_python_manager_summary"),
                    onClick = { onOpenManager("termux") }
                )
            }
            NativeSettingsCategory.PACKAGES -> {
                PreferenceSectionTitle(strings.get("package_management"), strings.get("package_summary"))
                PreferenceInfoRow("APT / pkg", strings.get("apt_summary"))
                PreferenceInfoRow("PyPI / pip", strings.get("pypi_summary"))
                SwitchPreference(
                    title = strings.get("pip_trusted_host"),
                    summary = strings.get("pip_trusted_host_summary"),
                    checked = preferences.pipTrustedHostEmergency,
                    onCheckedChange = { onPreferencesChange(preferences.copy(pipTrustedHostEmergency = it)) }
                )
                PreferenceActionRow(
                    title = strings.get("open_package_manager"),
                    summary = strings.get("open_package_manager_summary"),
                    onClick = { onOpenManager("packages") }
                )
            }
            NativeSettingsCategory.STORAGE -> {
                PreferenceSectionTitle(strings.get("storage"), strings.get("storage_summary_detail"))
                PreferenceActionRow(
                    title = strings.get("open_storage_manager"),
                    summary = strings.get("open_storage_manager_summary"),
                    onClick = { onOpenManager("files") }
                )
            }
            NativeSettingsCategory.LANGUAGE -> {
                PreferenceSectionTitle(strings.get("interface_language"), strings.get("language_summary_detail"))
                listOf(
                    NativeChoice("zh-TW", "traditional"),
                    NativeChoice("zh-CN", "simplified"),
                    NativeChoice("en", "english"),
                    NativeChoice("ja", "japanese")
                ).forEach { option ->
                    RadioPreference(
                        title = strings.get(option.labelKey),
                        selected = preferences.locale == option.id,
                        onClick = { onPreferencesChange(preferences.copy(locale = option.id)) }
                    )
                }
            }
            NativeSettingsCategory.ABOUT -> {
                PreferenceSectionTitle(strings.get("about"), strings.get("about_detail"))
                PreferenceActionRow(
                    title = strings.get("open_update_manager"),
                    summary = strings.get("open_update_manager_summary"),
                    onClick = { onOpenManager("settings") }
                )
            }
        }
    }
}


@Composable
private fun PreferenceActionRow(
    title: String,
    summary: String,
    onClick: () -> Unit
) {
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 12.dp, horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.primary)
            Text(summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text("›", style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
    highlightSelected: Boolean = false,
    onClick: () -> Unit
) {
    Row(
        Modifier.fillMaxWidth()
            .background(
                if (selected && highlightSelected) MaterialTheme.colorScheme.secondaryContainer
                else Color.Transparent
            )
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f).padding(vertical = 8.dp)) {
            Text(
                title,
                style = MaterialTheme.typography.bodyLarge,
                color = if (selected && highlightSelected) MaterialTheme.colorScheme.primary
                    else MaterialTheme.colorScheme.onSurface
            )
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
    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(value = checked, role = Role.Switch, onValueChange = onCheckedChange)
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f).padding(end = 16.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, style = MaterialTheme.typography.bodyLarge)
            Text(summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        // The entire preference row is the touch target; the Switch is a visual
        // indicator and must not install a second competing click handler.
        Switch(checked = checked, onCheckedChange = null)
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
