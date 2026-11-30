package org.droidpy.app.data.files

import org.json.JSONArray
import org.json.JSONObject

/**
 * JSON transport codec for the native-owned workspace portion only.
 *
 * This is intentionally not a full-app backup: settings, Termux state,
 * browser sessions and package state remain outside this contract.
 */
object NativeWorkspaceSnapshotCodec {
    const val FORMAT = "droidpy-workspace-snapshot-v1"

    fun encode(snapshot: NativeWorkspaceSnapshot): String {
        val validation = NativeWorkspaceDataContract.validate(snapshot)
        require(validation.isValid) {
            "Invalid workspace snapshot: ${validation.issues.joinToString()}"
        }

        val files = JSONArray()
        snapshot.files.forEach { file ->
            val item = JSONObject()
                .put("id", file.id)
                .put("name", file.name)
                .put("content", file.content)
                .put("updatedAt", file.updatedAt)
            file.externalPath?.let { item.put("externalPath", it) }
            files.put(item)
        }

        val history = JSONArray()
        snapshot.editorHistoryIds.forEach(history::put)

        return JSONObject()
            .put("format", FORMAT)
            .put("schemaVersion", snapshot.schemaVersion)
            .put("files", files)
            .put("activeFileId", snapshot.activeFileId)
            .put("editorHistoryIds", history)
            .toString(2)
    }

    fun decode(rawJson: String): LegacyWorkspaceReadResult {
        if (rawJson.isBlank()) {
            return LegacyWorkspaceReadResult.Invalid(
                LegacyWorkspaceReadResult.Reason.INVALID_JSON
            )
        }
        return LegacyWorkspaceSnapshotReader.read(rawJson)
    }
}
