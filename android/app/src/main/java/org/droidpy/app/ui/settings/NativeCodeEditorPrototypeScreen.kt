package org.droidpy.app.ui.settings

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.droidpy.app.data.files.NativeEditorDraft
import org.droidpy.app.data.files.NativePythonFile
import org.droidpy.app.ui.theme.DroidPySpace
import org.droidpy.app.ui.theme.workspaceSurfaceColor

data class NativeEditorSaveUiState(
    val requestId: String,
    val status: String,
    val savedAtMillis: Long = 0L
)

@Composable
fun NativeCodeEditorPrototypeScreen(
    file: NativePythonFile,
    locale: String,
    saveStatus: NativeEditorSaveUiState?,
    initialDraft: NativeEditorDraft? = null,
    onDraftChanged: (NativeEditorDraft) -> Unit,
    onPersistDraft: (NativeEditorDraft) -> Unit,
    onSave: (NativeEditorDraft) -> Unit,
    onClose: () -> Unit,
    canSave: Boolean = true,
    readOnlyNotice: String? = null,
    modifier: Modifier = Modifier,
    fontSizeSp: Int = 14,
    tabSize: Int = 4,
    showSymbolBar: Boolean = true,
    wordWrap: Boolean = true,
    workspaceTransparency: Int = 35,
    enable3dBg: Boolean = true
) {
    val strings = NativeSettingsStrings(locale)
    var draft by remember(file.id, file.updatedAt, file.content, initialDraft) {
        mutableStateOf(initialDraft ?: NativeEditorDraft.from(file))
    }
    var selection by remember(file.id, file.updatedAt, file.content, initialDraft) {
        mutableStateOf(TextRange((initialDraft ?: NativeEditorDraft.from(file)).content.length))
    }
    // Mirror visual rows so soft-wrapped continuation rows stay aligned with source lines.
    var visualLineNumbers by remember(file.id) {
        mutableStateOf((1..draft.lineCount.coerceAtLeast(1)).joinToString("\n"))
    }
    var showDiscardDialog by remember { mutableStateOf(false) }
    var saveAndCloseRequested by remember { mutableStateOf(false) }

    fun insertAtCursor(insertText: String, cursorOffset: Int = insertText.length) {
        val start = selection.min.coerceIn(0, draft.content.length)
        val end = selection.max.coerceIn(start, draft.content.length)
        val updated = draft.content.replaceRange(start, end, insertText)
        val nextSelection = TextRange(start + cursorOffset.coerceIn(0, insertText.length))
        val nextDraft = draft.withContent(updated)
        draft = nextDraft
        selection = nextSelection
        onDraftChanged(nextDraft)
    }

    LaunchedEffect(draft) {
        delay(350L)
        onPersistDraft(draft)
    }

    LaunchedEffect(saveStatus?.requestId, saveStatus?.status, saveStatus?.savedAtMillis) {
        when (saveStatus?.status) {
            "saved" -> {
                if (saveStatus.savedAtMillis > 0L) {
                    draft = draft.markSaved(saveStatus.savedAtMillis)
                }
                // Close only after this screen explicitly requested a save and the
                // workspace has acknowledged that the save was committed.
                if (saveAndCloseRequested) {
                    saveAndCloseRequested = false
                    onClose()
                }
            }
            "conflict", "missing", "invalid", "failed" -> {
                saveAndCloseRequested = false
            }
        }
    }

    val savePending = saveStatus?.status == "pending"
    val requestClose = {
        if (savePending) Unit
        else if (draft.isDirty) showDiscardDialog = true else onClose()
    }
    BackHandler(enabled = true, onBack = requestClose)
    val statusKey = when (saveStatus?.status) {
        "pending" -> "native_editor_saving"
        "saved" -> "native_editor_saved"
        "restored" -> "native_editor_restored"
        "conflict" -> "native_editor_conflict"
        "missing" -> "native_editor_missing"
        "invalid" -> "native_editor_invalid"
        "failed" -> "native_editor_failed"
        else -> null
    }

    // Keep the save/status row above the Android IME; the editor body naturally
    // gives up height while the keyboard is visible instead of being covered.
    Column(modifier.fillMaxSize().imePadding().padding(horizontal = DroidPySpace.medium, vertical = DroidPySpace.compact)) {
        // Keep file identity and dirty state on one compact row.
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(strings.get("native_editor_title"), style = MaterialTheme.typography.titleMedium)
                Text(
                    file.name,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
                )
            }
            Surface(
                color = if (draft.isDirty) MaterialTheme.colorScheme.tertiaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                shape = MaterialTheme.shapes.small
            ) {
                Text(
                    strings.get(if (draft.isDirty) "native_editor_dirty" else "native_editor_clean"),
                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }

        if (showSymbolBar) {
            Row(
                Modifier.fillMaxWidth().padding(top = 2.dp).horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(2.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                listOf(
                    Triple("Tab", " ".repeat(tabSize.coerceIn(2, 8)), tabSize.coerceIn(2, 8)),
                    Triple("()", "()", 1),
                    Triple("[]", "[]", 1),
                    Triple("{}", "{}", 1),
                    Triple(":", ":", 1),
                    Triple("=", "=", 1),
                    Triple("#", "#", 1),
                    Triple("\"", "\"\"\"\"\"\"", 3)
                ).forEach { (label, insertion, cursorOffset) ->
                    TextButton(
                        onClick = { insertAtCursor(insertion, cursorOffset) },
                        enabled = !savePending
                    ) { Text(label) }
                }
            }
        }

        Surface(
            modifier = Modifier.fillMaxWidth().weight(1f).padding(top = 2.dp),
            shape = MaterialTheme.shapes.medium,
            color = workspaceSurfaceColor(MaterialTheme.colorScheme.surface, workspaceTransparency, enable3dBg),
            contentColor = MaterialTheme.colorScheme.onSurface,
        ) {
            val editorFontSize = fontSizeSp.coerceIn(11, 22).sp
            val editorLineHeight = (fontSizeSp.coerceIn(11, 22) * 1.45f).sp
            val editorTextStyle = MaterialTheme.typography.bodyLarge.copy(
                fontFamily = FontFamily.Monospace,
                fontSize = editorFontSize,
                lineHeight = editorLineHeight,
                color = MaterialTheme.colorScheme.onSurface
            )
            Row(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                verticalAlignment = Alignment.Top
            ) {
                Text(
                    text = visualLineNumbers,
                    modifier = Modifier.padding(start = 10.dp, top = 10.dp, end = 8.dp),
                    style = editorTextStyle,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = androidx.compose.ui.text.style.TextAlign.End
                )
                BasicTextField(
                    value = TextFieldValue(text = draft.content, selection = selection),
                    onValueChange = { fieldValue ->
                        selection = fieldValue.selection
                        val nextDraft = draft.withContent(fieldValue.text)
                        draft = nextDraft
                        onDraftChanged(nextDraft)
                    },
                    enabled = !savePending,
                    modifier = Modifier.weight(1f).padding(top = 10.dp, end = 10.dp, bottom = 10.dp).then(
                        if (wordWrap) Modifier else Modifier.horizontalScroll(rememberScrollState())
                    ),
                    textStyle = editorTextStyle,
                    onTextLayout = { layout: TextLayoutResult ->
                        val source = draft.content
                        var scannedUntil = 0
                        var logicalLine = 1
                        val nextGutter = buildString {
                            repeat(layout.lineCount) { visualLine ->
                                if (visualLine > 0) append('\n')
                                val lineStart = layout.getLineStart(visualLine).coerceIn(0, source.length)
                                while (scannedUntil < lineStart) {
                                    if (source[scannedUntil] == '\n') logicalLine += 1
                                    scannedUntil += 1
                                }
                                // Only the first visual row of a source line receives a number.
                                if (lineStart == 0 || source.getOrNull(lineStart - 1) == '\n') {
                                    append(logicalLine)
                                }
                            }
                        }
                        if (visualLineNumbers != nextGutter) visualLineNumbers = nextGutter
                    },
                    cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.None),
                    maxLines = Int.MAX_VALUE
                )
            }
        }

        val caretOffset = selection.end.coerceIn(0, draft.content.length)
        val caretPrefix = draft.content.substring(0, caretOffset)
        val caretLine = caretPrefix.count { it == '\n' } + 1
        val caretColumn = caretPrefix.substringAfterLast('\n').length + 1
        if (!readOnlyNotice.isNullOrBlank()) {
            Text(readOnlyNotice, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Row(
            Modifier.fillMaxWidth().padding(top = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(
                    strings.get("native_editor_metrics")
                        .replace("%1", draft.lineCount.toString())
                        .replace("%2", draft.characterCount.toString()) + " · Ln $caretLine, Col $caretColumn",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1
                )
                Text(
                    strings.get(statusKey ?: "native_editor_draft_notice"),
                    style = MaterialTheme.typography.labelSmall,
                    color = if (saveStatus?.status == "conflict" || saveStatus?.status == "failed" || saveStatus?.status == "invalid") {
                        MaterialTheme.colorScheme.error
                    } else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
                )
            }
            Button(
                onClick = {
                    saveAndCloseRequested = true
                    onSave(draft)
                },
                enabled = draft.isDirty && !savePending && canSave
            ) {
                Text(strings.get(if (savePending) "native_editor_saving" else "native_editor_save"))
            }
        }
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
