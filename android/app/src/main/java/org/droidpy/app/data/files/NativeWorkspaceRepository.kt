package org.droidpy.app.data.files

import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * Native workspace repository.
 *
 * The legacy snapshot remains the compatibility format, but native code can
 * now commit a single editor draft without asking the WebView to perform the
 * write. Unknown root/file fields are preserved so older app state is not
 * discarded during the staged ownership migration.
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

    sealed class SaveDraftResult {
        data class Saved(
            val snapshot: NativeWorkspaceSnapshot,
            val rawJson: String,
            val updatedFile: NativePythonFile
        ) : SaveDraftResult()
        data class Unchanged(
            val snapshot: NativeWorkspaceSnapshot,
            val rawJson: String
        ) : SaveDraftResult()
        data class Rejected(val decision: NativeEditorSaveDecision) : SaveDraftResult()
        data class InvalidSnapshot(val reason: LegacyWorkspaceReadResult.Reason) : SaveDraftResult()
        data class Unavailable(val cause: IOException) : SaveDraftResult()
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

    /**
     * Applies an editor draft only when its original file revision still
     * matches. The complete legacy JSON document is retained, with only the
     * selected file's content and updatedAt fields changed.
     */
    fun saveDraft(draft: NativeEditorDraft, savedAtMillis: Long): SaveDraftResult =
        synchronized(snapshotFile.absolutePath.intern()) {
            if (!snapshotFile.exists()) {
                return@synchronized SaveDraftResult.Rejected(NativeEditorSaveDecision.Missing)
            }

            val raw = try {
                snapshotFile.readText(Charsets.UTF_8)
            } catch (error: IOException) {
                return@synchronized SaveDraftResult.Unavailable(error)
            }

            val current = when (val loaded = loadJson(raw)) {
                is LoadResult.Ready -> loaded.snapshot
                is LoadResult.Invalid -> return@synchronized SaveDraftResult.InvalidSnapshot(loaded.reason)
                is LoadResult.Unavailable -> return@synchronized SaveDraftResult.Unavailable(loaded.cause)
                LoadResult.Missing -> return@synchronized SaveDraftResult.Rejected(NativeEditorSaveDecision.Missing)
            }

            when (val decision = NativeEditorSaveContract.evaluate(draft, current.files, savedAtMillis)) {
                NativeEditorSaveDecision.Unchanged ->
                    return@synchronized SaveDraftResult.Unchanged(current, raw)
                is NativeEditorSaveDecision.Ready -> {
                    val root = try {
                        JSONObject(raw)
                    } catch (_: JSONException) {
                        return@synchronized SaveDraftResult.InvalidSnapshot(
                            LegacyWorkspaceReadResult.Reason.INVALID_JSON
                        )
                    }
                    val jsonFiles = root.optJSONArray("files")
                        ?: return@synchronized SaveDraftResult.InvalidSnapshot(
                            LegacyWorkspaceReadResult.Reason.MISSING_FILES
                        )
                    var matchingIndex = -1
                    for (index in 0 until jsonFiles.length()) {
                        val item = jsonFiles.optJSONObject(index) ?: continue
                        if (item.optString("id") == decision.updatedFile.id) {
                            if (matchingIndex >= 0) {
                                return@synchronized SaveDraftResult.Rejected(NativeEditorSaveDecision.Conflict)
                            }
                            matchingIndex = index
                        }
                    }
                    if (matchingIndex < 0) {
                        return@synchronized SaveDraftResult.Rejected(NativeEditorSaveDecision.Missing)
                    }

                    jsonFiles.getJSONObject(matchingIndex)
                        .put("content", decision.updatedFile.content)
                        .put("updatedAt", decision.updatedFile.updatedAt)
                    root.put("files", jsonFiles)
                    val nextJson = root.toString()
                    val nextSnapshot = when (val verified = loadJson(nextJson)) {
                        is LoadResult.Ready -> verified.snapshot
                        is LoadResult.Invalid -> return@synchronized SaveDraftResult.InvalidSnapshot(verified.reason)
                        is LoadResult.Unavailable -> return@synchronized SaveDraftResult.Unavailable(verified.cause)
                        LoadResult.Missing -> return@synchronized SaveDraftResult.InvalidSnapshot(
                            LegacyWorkspaceReadResult.Reason.MISSING_FILES
                        )
                    }

                    try {
                        writeAtomically(nextJson)
                    } catch (error: IOException) {
                        return@synchronized SaveDraftResult.Unavailable(error)
                    }
                    SaveDraftResult.Saved(nextSnapshot, nextJson, decision.updatedFile)
                }
                else -> SaveDraftResult.Rejected(decision)
            }
        }

    private fun writeAtomically(content: String) {
        val parent = snapshotFile.parentFile
            ?: throw IOException("Workspace snapshot has no parent directory")
        if (!parent.exists() && !parent.mkdirs()) {
            throw IOException("Unable to create workspace snapshot directory")
        }
        val temporary = File(parent, ".${snapshotFile.name}.${System.nanoTime()}.tmp")
        try {
            FileOutputStream(temporary).use { output ->
                output.write(content.toByteArray(Charsets.UTF_8))
                output.flush()
                output.fd.sync()
            }
            if (!temporary.renameTo(snapshotFile)) {
                throw IOException("Unable to atomically replace workspace snapshot")
            }
        } finally {
            if (temporary.exists()) temporary.delete()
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
