package org.droidpy.app.data.files

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class NativeWorkspaceRepositoryTest {
    @Test
    fun loadsExistingSnapshotWithoutChangingSourceBytes() {
        val source = """{"files":[{"id":"a","name":"main.py","content":"print('hi')","updatedAt":7,"externalPath":"Documents/main.py"}],"activeFileId":"a","editorHistoryIds":["a"]}"""
        val file = Files.createTempFile("droidpy-workspace", ".json").toFile()
        try {
            file.writeText(source, Charsets.UTF_8)
            val before = file.readBytes()

            val result = NativeWorkspaceRepository(file).load()

            assertTrue(result is NativeWorkspaceRepository.LoadResult.Ready)
            val snapshot = (result as NativeWorkspaceRepository.LoadResult.Ready).snapshot
            assertEquals("main.py", snapshot.files.single().name)
            assertEquals("Documents/main.py", snapshot.files.single().externalPath)
            assertEquals("a", snapshot.activeFileId)
            assertTrue(before.contentEquals(file.readBytes()))
        } finally {
            file.delete()
        }
    }

    @Test
    fun reportsMissingSnapshotWithoutCreatingOne() {
        val directory = Files.createTempDirectory("droidpy-workspace-missing").toFile()
        val file = File(directory, "missing.json")
        try {
            assertEquals(NativeWorkspaceRepository.LoadResult.Missing, NativeWorkspaceRepository(file).load())
            assertFalse(file.exists())
        } finally {
            directory.deleteRecursively()
        }
    }

    @Test
    fun invalidSnapshotIsNotSilentlyTreatedAsEmpty() {
        val file = Files.createTempFile("droidpy-workspace-invalid", ".json").toFile()
        try {
            file.writeText("{not-json", Charsets.UTF_8)
            val result = NativeWorkspaceRepository(file).load()
            assertTrue(result is NativeWorkspaceRepository.LoadResult.Invalid)
            assertEquals(
                LegacyWorkspaceReadResult.Reason.INVALID_JSON,
                (result as NativeWorkspaceRepository.LoadResult.Invalid).reason
            )
        } finally {
            file.delete()
        }
    }

    @Test
    fun loadsLiveJsonWithoutCreatingOrChangingSnapshotFile() {
        val directory = Files.createTempDirectory("droidpy-workspace-live").toFile()
        val file = File(directory, "snapshot.json")
        val liveJson = """{"files":[{"id":"live","name":"live.py","content":"print('live')","updatedAt":9}],"activeFileId":"live","editorHistoryIds":["live"]}"""
        try {
            val result = NativeWorkspaceRepository(file).loadJson(liveJson)
            assertTrue(result is NativeWorkspaceRepository.LoadResult.Ready)
            assertEquals("live.py", (result as NativeWorkspaceRepository.LoadResult.Ready).snapshot.files.single().name)
            assertFalse(file.exists())
        } finally {
            directory.deleteRecursively()
        }
    }

    @Test
    fun invalidLiveJsonRemainsAnExplicitError() {
        val file = Files.createTempFile("droidpy-workspace-live-invalid", ".json").toFile()
        try {
            val before = file.readBytes()
            val result = NativeWorkspaceRepository(file).loadJson("{broken")
            assertTrue(result is NativeWorkspaceRepository.LoadResult.Invalid)
            assertEquals(
                LegacyWorkspaceReadResult.Reason.INVALID_JSON,
                (result as NativeWorkspaceRepository.LoadResult.Invalid).reason
            )
            assertTrue(before.contentEquals(file.readBytes()))
        } finally {
            file.delete()
        }
    }

    @Test
    fun resolvesActiveFileAndHistoryWithoutReorderingSourceFiles() {
        val snapshot = NativeWorkspaceSnapshot(
            files = listOf(
                NativePythonFile("one", "one.py", "1", 1),
                NativePythonFile("two", "two.py", "2", 2),
                NativePythonFile("three", "three.py", "3", 3)
            ),
            activeFileId = "two",
            editorHistoryIds = listOf("three", "two")
        )
        val repository = NativeWorkspaceRepository(File("unused"))

        assertEquals("two.py", repository.activeFile(snapshot)?.name)
        assertEquals(listOf("three.py", "two.py"), repository.historyFiles(snapshot).map { it.name })
        assertNull(repository.findFile(snapshot, "missing"))
        assertEquals(listOf("one", "two", "three"), snapshot.files.map { it.id })
    }
}
