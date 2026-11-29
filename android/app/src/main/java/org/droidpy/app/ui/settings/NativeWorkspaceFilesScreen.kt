package org.droidpy.app.ui.settings

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.droidpy.app.data.files.NativeWorkspaceRepository
import java.io.File

@Composable
fun NativeWorkspaceFilesScreen(
    snapshotFile: File,
    liveSnapshotJson: String?,
    liveSnapshotRevision: Long,
    selectionStatus: String?,
    onSelectFile: (String) -> Unit,
    onOpenNativeEditor: (org.droidpy.app.data.files.NativePythonFile) -> Unit,
    locale: String,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val strings = NativeSettingsStrings(locale)
    var refreshKey by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var result by remember { mutableStateOf<NativeWorkspaceRepository.LoadResult?>(null) }

    BackHandler(enabled = true, onBack = onClose)

    LaunchedEffect(snapshotFile.absolutePath, liveSnapshotRevision, refreshKey) {
        loading = true
        result = withContext(Dispatchers.IO) {
            val repository = NativeWorkspaceRepository(snapshotFile)
            if (liveSnapshotJson != null) repository.loadJson(liveSnapshotJson)
            else repository.load()
        }
        loading = false
    }

    Column(modifier.fillMaxSize()) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(strings.get("native_project_files"), style = MaterialTheme.typography.titleLarge)
                Text(
                    strings.get("native_project_files_summary"),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            TextButton(onClick = { refreshKey++ }, enabled = !loading) {
                Text(strings.get("refresh"))
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

        when {
            loading -> {
                Column(
                    Modifier.fillMaxSize().padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    CircularProgressIndicator()
                    Text(strings.get("loading"))
                }
            }
            result == null -> EmptyWorkspaceMessage(strings.get("workspace_unavailable"))
            result is NativeWorkspaceRepository.LoadResult.Missing ->
                EmptyWorkspaceMessage(strings.get("workspace_snapshot_missing"))
            result is NativeWorkspaceRepository.LoadResult.Invalid ->
                EmptyWorkspaceMessage(strings.get("workspace_snapshot_invalid"))
            result is NativeWorkspaceRepository.LoadResult.Unavailable ->
                EmptyWorkspaceMessage(strings.get("workspace_snapshot_unavailable"))
            result is NativeWorkspaceRepository.LoadResult.Ready -> {
                val snapshot = (result as NativeWorkspaceRepository.LoadResult.Ready).snapshot
                val repository = remember(snapshotFile.absolutePath) { NativeWorkspaceRepository(snapshotFile) }
                val activeFile = repository.activeFile(snapshot)
                val history = repository.historyFiles(snapshot)
                var selectedFileId by remember(snapshot.activeFileId, refreshKey) {
                    mutableStateOf(snapshot.activeFileId)
                }
                val selectedFile = snapshot.files.firstOrNull { it.id == selectedFileId }
                    ?: activeFile ?: snapshot.files.firstOrNull()
                LazyColumn(
                    Modifier.fillMaxSize().padding(horizontal = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item {
                        Card(Modifier.fillMaxWidth()) {
                            Column(
                                Modifier.fillMaxWidth().padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(strings.get("workspace_snapshot_read_only"), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                                Text(
                                    strings.get("workspace_file_count").replace("%s", snapshot.files.size.toString()),
                                    style = MaterialTheme.typography.bodyMedium
                                )
                                Text(
                                    strings.get("workspace_history_count").replace("%s", history.size.toString()),
                                    style = MaterialTheme.typography.bodyMedium
                                )
                                Text(
                                    strings.get("workspace_active_file") + ": " + (activeFile?.name ?: strings.get("none")),
                                    style = MaterialTheme.typography.bodyMedium
                                )
                            }
                        }
                    }
                    if (history.isNotEmpty()) {
                        item {
                            Text(
                                strings.get("workspace_recent_files"),
                                style = MaterialTheme.typography.titleMedium,
                                modifier = Modifier.padding(top = 4.dp)
                            )
                        }
                        items(history, key = { "history-${it.id}" }) { file ->
                            WorkspaceFileRow(
                                name = file.name,
                                path = file.externalPath,
                                active = file.id == snapshot.activeFileId,
                                selected = file.id == selectedFileId,
                                onSelect = { selectedFileId = file.id },
                                strings = strings
                            )
                        }
                    }
                    item {
                        Text(
                            strings.get("workspace_all_files"),
                            style = MaterialTheme.typography.titleMedium,
                            modifier = Modifier.padding(top = 6.dp)
                        )
                    }
                    items(snapshot.files, key = { "file-${it.id}" }) { file ->
                        WorkspaceFileRow(
                            name = file.name,
                            path = file.externalPath,
                            active = file.id == snapshot.activeFileId,
                            selected = file.id == selectedFileId,
                            onSelect = { selectedFileId = file.id },
                            strings = strings
                        )
                    }
                    selectedFile?.let { file ->
                        item {
                            Card(Modifier.fillMaxWidth()) {
                                Column(
                                    Modifier.fillMaxWidth().padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(strings.get("workspace_preview"), style = MaterialTheme.typography.titleMedium)
                                    Text(file.name, style = MaterialTheme.typography.labelLarge)
                                    Text(
                                        file.content.ifBlank { strings.get("none") },
                                        style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 14,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Button(
                                        onClick = { onSelectFile(file.id) },
                                        enabled = file.id != snapshot.activeFileId && selectionStatus != "pending",
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(strings.get("workspace_open_in_editor"))
                                    }
                                    TextButton(
                                        onClick = { onOpenNativeEditor(file) },
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(strings.get("workspace_try_native_editor"))
                                    }
                                }
                            }
                        }
                    }
                    item { Spacer(Modifier.padding(bottom = 12.dp)) }
                }
            }
        }
    }
}

@Composable
private fun WorkspaceFileRow(
    name: String,
    path: String?,
    active: Boolean,
    selected: Boolean,
    onSelect: () -> Unit,
    strings: NativeSettingsStrings
) {
    Surface(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onSelect),
        shape = MaterialTheme.shapes.large,
        color = if (selected) MaterialTheme.colorScheme.tertiaryContainer
            else if (active) MaterialTheme.colorScheme.secondaryContainer
            else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.42f)
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 13.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(name, style = MaterialTheme.typography.bodyLarge)
                if (!path.isNullOrBlank()) {
                    Text(path, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            if (active) {
                Text(
                    strings.get("workspace_active_badge"),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }
    }
}

@Composable
private fun EmptyWorkspaceMessage(message: String) {
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(message, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
