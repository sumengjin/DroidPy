package org.droidpy.app.ui.settings

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import org.droidpy.app.data.files.NativeEditorDraft
import org.droidpy.app.data.files.NativePythonFile

@Composable
fun NativeCodeEditorPrototypeScreen(
    file: NativePythonFile,
    locale: String,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val strings = NativeSettingsStrings(locale)
    var draft by remember(file.id, file.updatedAt, file.content) {
        mutableStateOf(NativeEditorDraft.from(file))
    }
    var showDiscardDialog by remember { mutableStateOf(false) }

    val requestClose = {
        if (draft.isDirty) showDiscardDialog = true else onClose()
    }
    BackHandler(enabled = true, onBack = requestClose)

    Column(modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 10.dp)) {
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(strings.get("native_editor_title"), style = MaterialTheme.typography.titleLarge)
                Text(file.name, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            TextButton(onClick = requestClose) {
                Text(strings.get("back"))
            }
        }

        Surface(
            Modifier.fillMaxWidth().padding(vertical = 8.dp),
            color = if (draft.isDirty) MaterialTheme.colorScheme.tertiaryContainer else MaterialTheme.colorScheme.surfaceVariant,
            shape = MaterialTheme.shapes.medium
        ) {
            Text(
                strings.get(if (draft.isDirty) "native_editor_dirty" else "native_editor_clean"),
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurface
            )
        }

        OutlinedTextField(
            value = draft.content,
            onValueChange = { draft = draft.withContent(it) },
            modifier = Modifier.fillMaxWidth().weight(1f),
            textStyle = MaterialTheme.typography.bodyLarge.copy(fontFamily = FontFamily.Monospace),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.None),
            maxLines = Int.MAX_VALUE,
            label = { Text(file.name) }
        )

        Text(
            strings.get("native_editor_metrics").replace("%1", draft.lineCount.toString()).replace("%2", draft.characterCount.toString()),
            modifier = Modifier.padding(top = 8.dp),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            strings.get("native_editor_draft_notice"),
            modifier = Modifier.padding(top = 6.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            strings.get("native_editor_save_unavailable"),
            modifier = Modifier.align(Alignment.End).padding(top = 8.dp),
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }

    if (showDiscardDialog) {
        AlertDialog(
            onDismissRequest = { showDiscardDialog = false },
            title = { Text(strings.get("native_editor_discard_title")) },
            text = { Text(strings.get("native_editor_discard_message")) },
            confirmButton = {
                TextButton(onClick = onClose) { Text(strings.get("native_editor_discard")) }
            },
            dismissButton = {
                TextButton(onClick = { showDiscardDialog = false }) {
                    Text(strings.get("native_editor_keep_editing"))
                }
            }
        )
    }
}
