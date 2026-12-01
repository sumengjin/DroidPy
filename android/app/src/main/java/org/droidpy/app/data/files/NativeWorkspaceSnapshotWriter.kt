package org.droidpy.app.data.files

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/**
 * Validated, crash-safe writer for the legacy-compatible workspace snapshot.
 *
 * The full document is intentionally retained: settings, runtime configuration,
 * crawler state and unknown legacy fields are not reconstructed or discarded.
 */
object NativeWorkspaceSnapshotWriter {
    const val MAX_SNAPSHOT_BYTES = 8 * 1024 * 1024

    fun write(target: File, rawJson: String): Boolean {
        val bytes = rawJson.toByteArray(Charsets.UTF_8)
        if (bytes.isEmpty() || bytes.size > MAX_SNAPSHOT_BYTES) return false
        if (LegacyWorkspaceSnapshotReader.read(rawJson) !is LegacyWorkspaceReadResult.Valid) return false

        val parent = target.parentFile ?: return false
        if (!parent.exists() && !parent.mkdirs()) return false
        val temporary = File(parent, ".${target.name}.${System.nanoTime()}.tmp")
        return try {
            FileOutputStream(temporary).use { output ->
                output.write(bytes)
                output.flush()
                output.fd.sync()
            }
            try {
                Files.move(
                    temporary.toPath(),
                    target.toPath(),
                    StandardCopyOption.ATOMIC_MOVE,
                    StandardCopyOption.REPLACE_EXISTING
                )
            } catch (_: java.nio.file.AtomicMoveNotSupportedException) {
                // Some Android 11 filesystems do not expose atomic rename through NIO.
                try {
                    Files.move(temporary.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
                } catch (_: Exception) {
                    if (!temporary.renameTo(target)) throw IOException("Unable to replace workspace snapshot")
                }
            }
            true
        } catch (error: Exception) {
            android.util.Log.e("DroidPyStorage", "Workspace snapshot write failed: ${target.absolutePath}", error)
            false
        } finally {
            if (temporary.exists()) temporary.delete()
        }
    }
}
