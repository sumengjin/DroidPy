package org.droidpy.app.ui.terminal

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Stop
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.alpha
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import org.droidpy.app.ui.theme.workspaceSurfaceColor

@Composable
fun NativeTermuxConsoleScreen(
    controller: NativeTerminalController,
    locale: String,
    reserveBottomBar: Boolean,
    imeVisible: Boolean,
    workspaceTransparency: Int,
    enable3dBg: Boolean,
    onOpenLogs: () -> Unit,
    onRun: () -> Unit,
    modifier: Modifier = Modifier
) {
    val state by controller.state.collectAsState()
    var input by remember { mutableStateOf("") }
    var terminalFieldValue by remember { mutableStateOf(TextFieldValue()) }
    val clipboardManager = LocalClipboardManager.current
    val scrollState = rememberScrollState()
    val chinese = locale.startsWith("zh")
    val terminalSurface = workspaceSurfaceColor(
        MaterialTheme.colorScheme.surface,
        workspaceTransparency,
        enable3dBg
    )
    val prompt = if (state.running) "› " else "\\$ "
    val terminalText = state.output + prompt + input
    // Keep selection/cursor state across recompositions so long-press selection and Copy
    // work on the output instead of forcing the caret to the end on every frame.
    LaunchedEffect(terminalText) {
        val previous = terminalFieldValue
        val wasAtEnd = previous.selection.collapsed && previous.selection.end >= previous.text.length
        val nextSelection = if (wasAtEnd) {
            TextRange(terminalText.length)
        } else {
            TextRange(
                previous.selection.start.coerceAtMost(terminalText.length),
                previous.selection.end.coerceAtMost(terminalText.length)
            )
        }
        terminalFieldValue = TextFieldValue(terminalText, nextSelection)
    }
    val submit = {
        val value = input
        if (state.running) {
            // Echo stdin in the same terminal transcript before forwarding it to the PTY.
            controller.sendInput(value)
            input = ""
        } else if (value.isNotBlank()) {
            controller.runCommand(value.trim())
            input = ""
        }
    }

    LaunchedEffect(terminalText.length, state.error, imeVisible) {
        // adjustResize shortens the Compose viewport when the keyboard opens. Wait for
        // that resize to be measured before reading maxValue, otherwise the last output
        // line remains below the keyboard until another line is printed.
        withFrameNanos { }
        withFrameNanos { }
        scrollState.animateScrollTo(scrollState.maxValue)
    }

    val statusLabel = when {
        state.running && state.paused -> if (chinese) "已暫停" else "Paused"
        state.running -> if (chinese) "執行中" else "Running"
        state.error != null -> if (chinese) "連線異常" else "Connection issue"
        state.exitCode != null -> if (chinese) "已結束" else "Finished"
        else -> if (chinese) "已就緒" else "Ready"
    }
    val statusColor = when {
        state.running && state.paused -> MaterialTheme.colorScheme.tertiary
        state.running -> MaterialTheme.colorScheme.primary
        state.error != null -> MaterialTheme.colorScheme.error
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }

    Box(modifier = modifier.fillMaxSize().background(terminalSurface)) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            // The native terminal is drawn edge-to-edge over the WebView; keep both toolbar rows below the system status bar.
            .statusBarsPadding()
            .navigationBarsPadding()
            // Explicitly consume the IME inset. With edge-to-edge enabled, adjustResize
            // alone does not reliably shrink this Compose overlay on Android 11.
            .imePadding()
            .padding(bottom = if (reserveBottomBar) 39.dp else 0.dp),
        verticalArrangement = Arrangement.spacedBy(0.dp)
    ) {
        // Match the phone editor header: status-bar inset + a 44dp content row.
        // This keeps the Run control and the second toolbar row on the same baselines as the editor.
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(44.dp)
                .background(terminalSurface)
                .padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = if (chinese) "終端機" else "Terminal",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface
            )
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Box(
                    Modifier
                        .size(7.dp)
                        .clip(CircleShape)
                        .background(statusColor)
                )
                Text(
                    text = statusLabel + (state.exitCode?.let { " · $it" } ?: ""),
                    style = MaterialTheme.typography.labelSmall,
                    color = statusColor,
                    maxLines = 1
                )
            }
            // Pause/Resume is a separate left-side icon; Run/Stop shares one far-right button.
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (state.running) {
                    TextButton(
                        onClick = controller::togglePause,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                        modifier = Modifier
                            .size(40.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.045f))
                    ) {
                        Icon(
                            imageVector = if (state.paused) Icons.Filled.PlayArrow else Icons.Filled.Pause,
                            contentDescription = if (state.paused) {
                                if (chinese) "繼續" else "Resume"
                            } else {
                                if (chinese) "暫停" else "Pause"
                            },
                            tint = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }

                // A single button changes action, icon and label with the running state.
                Row(
                    modifier = Modifier
                        .height(40.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.045f))
                        .clickable { if (state.running) controller.stop() else onRun() }
                        .semantics {
                            this.contentDescription = if (state.running) {
                                if (chinese) "停止" else "Stop"
                            } else {
                                if (chinese) "執行" else "Run"
                            }
                        }
                        .padding(horizontal = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = if (state.running) Icons.Filled.Stop else Icons.Filled.PlayArrow,
                        contentDescription = null,
                        tint = if (state.running) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        if (state.running) {
                            if (chinese) "停止" else "Stop"
                        } else {
                            if (chinese) "執行" else "Run"
                        },
                        color = if (state.running) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                        style = MaterialTheme.typography.labelMedium
                    )
                }
            }
        }

        // Row 2 shares the editor toolbar's 40dp vertical alignment.
        // 36dp outlined actions mirror the tablet terminal, with only a faint glass tint.
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(40.dp)
                .background(terminalSurface)
                .padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Spacer(Modifier.weight(1f))
            TerminalUtilityButton(
                contentDescription = if (chinese) "複製" else "Copy",
                enabled = state.output.isNotEmpty(),
                onClick = {
                    val selection = terminalFieldValue.selection
                    val selectedText = if (!selection.collapsed) {
                        terminalFieldValue.text.substring(
                            selection.min.coerceAtLeast(0),
                            selection.max.coerceAtMost(terminalFieldValue.text.length)
                        )
                    } else {
                        state.output
                    }
                    if (selectedText.isNotEmpty()) clipboardManager.setText(AnnotatedString(selectedText))
                }
            ) {
                Icon(
                    imageVector = Icons.Outlined.ContentCopy,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(16.dp)
                )
            }
            TerminalUtilityButton(
                contentDescription = if (chinese) "日誌" else "Logs",
                onClick = onOpenLogs
            ) {
                Icon(
                    imageVector = Icons.Outlined.Description,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(16.dp)
                )
            }
            TerminalUtilityButton(
                contentDescription = if (chinese) "清除" else "Clear",
                enabled = state.output.isNotEmpty(),
                onClick = controller::clearOutput
            ) {
                Icon(
                    imageVector = Icons.Outlined.Delete,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(16.dp)
                )
            }
        }

        // A single editable terminal surface: stdout/stderr and the live prompt are one text
        // document. There is no second input row, input card, or detached composer.
        BasicTextField(
            value = terminalFieldValue,
            onValueChange = { changed ->
                // Parse against the prefix that was actually on screen when this
                // edit began, not the newest asynchronous PTY output. Interactive
                // scripts can print while the user types; using state.output here
                // would reject that keystroke and make digits/letters disappear.
                val displayedPrefix = terminalFieldValue.text.removeSuffix(input)
                if (changed.text.startsWith(displayedPrefix)) {
                    terminalFieldValue = changed
                    input = changed.text.removePrefix(displayedPrefix)
                } else if (changed.text == terminalFieldValue.text) {
                    // Selection-only updates must be retained for native copy handles.
                    terminalFieldValue = changed
                }
            },
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .background(terminalSurface)
                .verticalScroll(scrollState)
                .padding(horizontal = 14.dp, vertical = 12.dp),
            textStyle = MaterialTheme.typography.bodySmall.copy(
                color = MaterialTheme.colorScheme.onSurface,
                fontFamily = FontFamily.Monospace
            ),
            cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
            keyboardActions = KeyboardActions(onSend = { submit() }),
            decorationBox = { innerTextField ->
                Box {
                    if (state.output.isEmpty() && input.isEmpty()) {
                        Text(
                            text = if (chinese) "終端機已就緒，直接在這裡輸入指令…" else "Terminal ready. Type a command here…",
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            fontFamily = FontFamily.Monospace,
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                    innerTextField()
                    state.error?.let { message ->
                        Text(
                            text = "\n$message",
                            modifier = Modifier.align(Alignment.BottomStart),
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.labelSmall
                        )
                    }
                }
            }
        )
    }
    }
}


@Composable
private fun TerminalUtilityButton(
    contentDescription: String,
    enabled: Boolean = true,
    onClick: () -> Unit,
    icon: @Composable () -> Unit,
) {
    Box(
        modifier = Modifier
            .size(36.dp)
            .clip(RoundedCornerShape(11.dp))
            .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.045f))
            .alpha(if (enabled) 1f else 0.38f)
            .semantics { this.contentDescription = contentDescription }
            .clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        icon()
    }
}