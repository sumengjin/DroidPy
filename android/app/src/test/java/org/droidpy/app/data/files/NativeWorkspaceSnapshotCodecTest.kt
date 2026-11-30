package org.droidpy.app.data.files

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeWorkspaceSnapshotCodecTest {
    @Test
    fun encodeDecodeRoundTripsEditorStateAndUtf8Content() {
        val snapshot = NativeWorkspaceSnapshot(
            files = listOf(
                NativePythonFile(
                    id = "one",
                    name = "main.py",
                    content = "print('繁體中文')",
                    updatedAt = 123L,
                    externalPath = "DroidPy/main.py"
                ),
                NativePythonFile(
                    id = "two",
                    name = "helper.py",
                    content = "value = 42",
                    updatedAt = 456L
                )
            ),
            activeFileId = "two",
            editorHistoryIds = listOf("one", "two")
        )

        val encoded = NativeWorkspaceSnapshotCodec.encode(snapshot)
        val root = JSONObject(encoded)
        val decoded = NativeWorkspaceSnapshotCodec.decode(encoded)

        assertEquals(NativeWorkspaceSnapshotCodec.FORMAT, root.getString("format"))
        assertTrue(decoded is LegacyWorkspaceReadResult.Valid)
        val actual = (decoded as LegacyWorkspaceReadResult.Valid).snapshot
        assertEquals(snapshot.schemaVersion, actual.schemaVersion)
        assertEquals(snapshot.files, actual.files)
        assertEquals(snapshot.activeFileId, actual.activeFileId)
        assertEquals(snapshot.editorHistoryIds, actual.editorHistoryIds)
    }

    @Test
    fun rejectsInvalidWorkspaceReferencesInsteadOfExporting() {
        val invalid = NativeWorkspaceSnapshot(
            files = listOf(NativePythonFile("one", "main.py", "", 1L)),
            activeFileId = "missing",
            editorHistoryIds = listOf("one")
        )

        try {
            NativeWorkspaceSnapshotCodec.encode(invalid)
            throw AssertionError("Invalid workspace references must not be exported")
        } catch (_: IllegalArgumentException) {
            // Expected: invalid workspace state must not be serialized.
        }
    }

    @Test
    fun rejectsUnknownSchemaVersion() {
        val encoded = JSONObject()
            .put("format", NativeWorkspaceSnapshotCodec.FORMAT)
            .put("schemaVersion", NativeWorkspaceSnapshot.CURRENT_SCHEMA_VERSION + 1)
            .put("files", org.json.JSONArray().put(
                JSONObject()
                    .put("id", "one")
                    .put("name", "main.py")
                    .put("content", "")
                    .put("updatedAt", 1L)
            ))
            .put("activeFileId", "one")
            .put("editorHistoryIds", org.json.JSONArray().put("one"))
            .toString()

        val decoded = NativeWorkspaceSnapshotCodec.decode(encoded)

        assertTrue(decoded is LegacyWorkspaceReadResult.Invalid)
        assertEquals(
            LegacyWorkspaceReadResult.Reason.UNSUPPORTED_SCHEMA,
            (decoded as LegacyWorkspaceReadResult.Invalid).reason
        )
    }
}
