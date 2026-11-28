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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.weight
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.consume
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import org.droidpy.app.ui.interaction.GestureCoordinator
import org.droidpy.app.ui.interaction.GestureOwner
import org.droidpy.app.ui.theme.DroidPySpace

enum class DroidPyWorkspacePane { EDITOR, TERMINAL }

@Composable
fun DroidPyAdaptiveWorkspace(
    activePane: DroidPyWorkspacePane,
    onPaneChange: (DroidPyWorkspacePane) -> Unit,
    editorContent: @Composable () -> Unit,
    terminalContent: @Composable () -> Unit,
    modifier: Modifier = Modifier,
) {
    val configuration = LocalConfiguration.current
    val gestures = remember { GestureCoordinator() }

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val isLandscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
        val useSplit = isLandscape && maxWidth >= 840.dp

        if (useSplit) {
            var splitRatio by rememberSaveable { mutableFloatStateOf(0.58f) }
            var committedRatio by rememberSaveable { mutableFloatStateOf(0.58f) }
            var dragStartRatio by remember { mutableFloatStateOf(splitRatio) }
            val widthPx = with(LocalDensity.current) { maxWidth.toPx() }

            Row(Modifier.fillMaxSize()) {
                Box(Modifier.weight(splitRatio).fillMaxHeight()) {
                    editorContent()
                }
                Box(
                    modifier = Modifier
                        .width(DroidPySpace.touchTarget)
                        .fillMaxHeight()
                        .pointerInput(widthPx, gestures) {
                            detectDragGestures(
                                onDragStart = {
                                    if (gestures.tryAcquire(GestureOwner.DIVIDER)) {
                                        dragStartRatio = splitRatio
                                    }
                                },
                                onDragEnd = {
                                    if (gestures.activeOwner == GestureOwner.DIVIDER) {
                                        committedRatio = splitRatio
                                        gestures.release(GestureOwner.DIVIDER)
                                    }
                                },
                                onDragCancel = {
                                    if (gestures.activeOwner == GestureOwner.DIVIDER) {
                                        splitRatio = committedRatio
                                        gestures.release(GestureOwner.DIVIDER)
                                    }
                                },
                                onDrag = { change, dragAmount ->
                                    if (gestures.activeOwner == GestureOwner.DIVIDER) {
                                        change.consume()
                                        splitRatio = (splitRatio + dragAmount.x / widthPx)
                                            .coerceIn(0.32f, 0.72f)
                                    }
                                },
                            )
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        Modifier
                            .fillMaxHeight(0.58f)
                            .width(2.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.outline),
                    )
                }
                Box(Modifier.weight(1f - splitRatio).fillMaxHeight()) {
                    terminalContent()
                }
            }
        } else {
            Box(Modifier.fillMaxSize()) {
                when (activePane) {
                    DroidPyWorkspacePane.EDITOR -> editorContent()
                    DroidPyWorkspacePane.TERMINAL -> terminalContent()
                }
            }
        }
    }
}
