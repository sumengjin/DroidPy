package org.droidpy.app.data.files

import java.io.File
import java.io.IOException

/**
 * First native workspace repository boundary.
 *
 * This milestone is deliberately read-only: the existing WebView snapshot
 * remains the source of truth until the native editor, file mutations and
 * recovery/rollback path have passed parity tests. No file is created,
 * overwritten, renamed or deleted by this repository.
 */
class NativeWorkspaceRepository(
    private val snapshotFile: File
) {
    sealed class LoadResult {
        data object Missing : LoadResult()
        data class Ready(val snapshot: NativeWorkspaceSnapshot) : LoadResult()
        data class Invalid(val reason: LegacyWorkspaceReadResult.Reason) : LoadResult()
        data class Unavailable(val cause: IOException) : LoadResult()
    }

    fun load(): LoadResult {
        if (!snapshotFile.exists()) return LoadResult.Missing
        val raw = try {
            snapshotFile.readText(Charsets.UTF_8)
        } catch (error: IOException) {
            return LoadResult.Unavailable(error)
        }
        return loadJson(raw)
    }

    fun loadJson(raw: String): LoadResult {
        if (raw.isBlank()) return LoadResult.Missing
        return when (val parsed = LegacyWorkspaceSnapshotReader.read(raw)) {
            LegacyWorkspaceReadResult.MissingWorkspace -> LoadResult.Missing
            is LegacyWorkspaceReadResult.Invalid -> LoadResult.Invalid(parsed.reason)
            is LegacyWorkspaceReadResult.Valid -> LoadResult.Ready(parsed.snapshot)
        }
    }

    fun findFile(snapshot: NativeWorkspaceSnapshot, fileId: String): NativePythonFile? =
        snapshot.files.firstOrNull { it.id == fileId }

    fun activeFile(snapshot: NativeWorkspaceSnapshot): NativePythonFile? =
        findFile(snapshot, snapshot.activeFileId)

    fun historyFiles(snapshot: NativeWorkspaceSnapshot): List<NativePythonFile> {
        val byId = snapshot.files.associateBy { it.id }
        return snapshot.editorHistoryIds.mapNotNull(byId::get)
    }
}
