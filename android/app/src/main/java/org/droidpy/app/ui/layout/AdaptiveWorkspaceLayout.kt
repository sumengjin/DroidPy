package org.droidpy.app.ui.layout

import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import org.droidpy.app.ui.interaction.GestureCoordinator
import org.droidpy.app.ui.interaction.GestureOwner
import org.droidpy.app.ui.theme.DroidPySpace

enum class DroidPyWorkspacePane { EDITOR, TERMINAL, FILES }

/**
 * Divider movement is measured against the width actually shared by the panes.
 * The divider's touch target occupies its own fixed width and is not part of
 * either pane's weight, so it must be excluded from the ratio denominator.
 */
internal fun adjustedWorkspaceSplitRatio(
    currentRatio: Float,
    dragDeltaPx: Float,
    availablePaneWidthPx: Float,
): Float {
    if (!availablePaneWidthPx.isFinite() || availablePaneWidthPx <= 0f) return currentRatio.coerceIn(0.32f, 0.72f)
    return (currentRatio + dragDeltaPx / availablePaneWidthPx).coerceIn(0.32f, 0.72f)
}

@Composable
fun DroidPyAdaptiveWorkspace(
    activePane: DroidPyWorkspacePane,
    editorContent: @Composable () -> Unit,
    terminalContent: @Composable () -> Unit,
    filesContent: @Composable () -> Unit = {},
    splitEnabled: Boolean = true,
    splitRatio: Float = 0.58f,
    onSplitRatioChange: (Float) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val configuration = LocalConfiguration.current
    val gestures = remember { GestureCoordinator() }

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val isLandscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
        // File browsing is a focused single-pane task; editor/terminal retain
        // the tablet split workspace without squeezing the file list.
        val useSplit = splitEnabled && activePane != DroidPyWorkspacePane.FILES &&
            isLandscape && maxWidth >= 840.dp
        val workspaceHeight = maxHeight
        var localSplitRatio by rememberSaveable { mutableFloatStateOf(splitRatio.coerceIn(0.32f, 0.72f)) }
        var committedRatio by rememberSaveable { mutableFloatStateOf(splitRatio.coerceIn(0.32f, 0.72f)) }
        val latestOnSplitRatioChange by rememberUpdatedState(onSplitRatioChange)
        LaunchedEffect(splitRatio) {
            localSplitRatio = splitRatio.coerceIn(0.32f, 0.72f)
        }

        if (useSplit) {
            val availablePaneWidthPx = with(LocalDensity.current) {
                (maxWidth - DroidPySpace.touchTarget).toPx().coerceAtLeast(1f)
            }

            Row(Modifier.fillMaxSize()) {
                Box(Modifier.weight(localSplitRatio).fillMaxHeight()) {
                    editorContent()
                }
                Box(
                    modifier = Modifier
                        .width(DroidPySpace.touchTarget)
                        .fillMaxHeight()
                        .pointerInput(availablePaneWidthPx, gestures) {
                            detectDragGestures(
                                onDragStart = {
                                    if (gestures.tryAcquire(GestureOwner.DIVIDER)) {
                                        committedRatio = localSplitRatio
                                    }
                                },
                                onDragEnd = {
                                    if (gestures.activeOwner == GestureOwner.DIVIDER) {
                                        committedRatio = localSplitRatio
                                        gestures.release(GestureOwner.DIVIDER)
                                    }
                                },
                                onDragCancel = {
                                    if (gestures.activeOwner == GestureOwner.DIVIDER) {
                                        localSplitRatio = committedRatio
                                        latestOnSplitRatioChange(committedRatio)
                                        gestures.release(GestureOwner.DIVIDER)
                                    }
                                },
                                onDrag = { change, dragAmount ->
                                    if (gestures.activeOwner == GestureOwner.DIVIDER) {
                                        localSplitRatio = adjustedWorkspaceSplitRatio(
                                            currentRatio = localSplitRatio,
                                            dragDeltaPx = dragAmount.x,
                                            availablePaneWidthPx = availablePaneWidthPx,
                                        )
                                        latestOnSplitRatioChange(localSplitRatio)
                                    }
                                },
                            )
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    // Keep the divider lane transparent so the shared 3D backdrop
                    // remains visible. Only the short frosted handle is rendered.
                    Box(
                        Modifier
                            .align(Alignment.Center)
                            .offset(y = workspaceHeight * 0.16f)
                            .width(4.dp)
                            .height(40.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.82f)),
                    )
                }
                Box(Modifier.weight(1f - localSplitRatio).fillMaxHeight()) {
                    terminalContent()
                }
            }
        } else {
            Box(Modifier.fillMaxSize()) {
                when (activePane) {
                    DroidPyWorkspacePane.EDITOR -> editorContent()
                    DroidPyWorkspacePane.TERMINAL -> terminalContent()
                    DroidPyWorkspacePane.FILES -> filesContent()
                }
            }
        }
    }
}
