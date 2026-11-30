package org.droidpy.app.data.files

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class NativeScriptBackupRepositoryTest {
    private fun tempDirectory(): File =
        File(System.getProperty("java.io.tmpdir"), "droidpy-backups-test-${System.nanoTime()}").apply { mkdirs() }

    private fun sampleFiles() = listOf(
        NativePythonFile("file-1", "main.py", "print('繁體中文')", 42L, "DroidPy/main.py")
    )

    @Test
    fun createsAndReloadsNativeBackupWithLegacyCompatibleMetadata() {
        val directory = tempDirectory()
        try {
            val file = File(directory, "script_backups.json")
            val repository = NativeScriptBackupRepository(file)
            val created = repository.create(sampleFiles(), " 手動備份 ", NativeBackupReason.MANUAL, 100L)
            assertTrue(created is NativeScriptBackupRepository.MutationResult.Updated)

            val loaded = repository.load()
            assertTrue(loaded is NativeScriptBackupRepository.LoadResult.Ready)
            val backup = (loaded as NativeScriptBackupRepository.LoadResult.Ready).backups.single()
            assertEquals("手動備份", backup.label)
            assertEquals(100L, backup.createdAt)
            assertEquals(1, backup.fileCount)
            assertEquals(NativeWorkspaceDataContract.calculateUtf8Bytes(sampleFiles()), backup.totalBytes)
            assertEquals("print('繁體中文')", backup.files.single().content)
            assertEquals("DroidPy/main.py", backup.files.single().externalPath)
        } finally {
            directory.deleteRecursively()
        }
    }

    @Test
    fun importsCandidateAndDeletesOnlyTheRequestedBackup() {
        val directory = tempDirectory()
        try {
            val repository = NativeScriptBackupRepository(File(directory, "script_backups.json"))
            val candidate = NativeBackupImportCandidate("匯入備份", sampleFiles(), "legacy", 10L)
            val imported = repository.import(candidate, 200L)
            assertTrue(imported is NativeScriptBackupRepository.MutationResult.Updated)
            val backup = (imported as NativeScriptBackupRepository.MutationResult.Updated).backups.single()
            assertEquals(NativeBackupReason.IMPORT, backup.reason)

            val deleted = repository.delete(backup.id)
            assertTrue(deleted is NativeScriptBackupRepository.MutationResult.Updated)
            assertTrue((deleted as NativeScriptBackupRepository.MutationResult.Updated).backups.isEmpty())
        } finally {
            directory.deleteRecursively()
        }
    }

    @Test
    fun refusesToOverwriteCorruptStore() {
        val directory = tempDirectory()
        try {
            val file = File(directory, "script_backups.json")
            val corrupt = "{not-json"
            file.writeText(corrupt, Charsets.UTF_8)
            val result = NativeScriptBackupRepository(file).create(
                sampleFiles(), "新備份", NativeBackupReason.MANUAL, 300L
            )
            assertTrue(result is NativeScriptBackupRepository.MutationResult.InvalidStore)
            assertEquals(corrupt, file.readText(Charsets.UTF_8))
        } finally {
            directory.deleteRecursively()
        }
    }

    @Test
    fun rejectsEmptyBackupWithoutCreatingStore() {
        val directory = tempDirectory()
        try {
            val file = File(directory, "script_backups.json")
            val result = NativeScriptBackupRepository(file).create(
                emptyList(), "空備份", NativeBackupReason.MANUAL, 400L
            )
            assertEquals(
                NativeScriptBackupRepository.MutationResult.Rejected(
                    NativeScriptBackupRepository.Rejection.EMPTY_FILES
                ),
                result
            )
            assertTrue(!file.exists())
        } finally {
            directory.deleteRecursively()
        }
    }
}
