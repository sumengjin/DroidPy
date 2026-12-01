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

    // Android's android.jar logger throws in plain JVM unit tests. Keep diagnostics
    // available on-device while allowing the same rejection paths to be tested locally.
    private fun logError(message: String, error: Throwable? = null) {
        try {
            if (error == null) logError("DroidPyStorage", message)
            else logError("DroidPyStorage", message, error)
        } catch (_: RuntimeException) {
            System.err.println("DroidPyStorage: $message")
            error?.printStackTrace(System.err)
        }
    }

    fun write(target: File, rawJson: String): Boolean {
        val bytes = rawJson.toByteArray(Charsets.UTF_8)
        if (bytes.isEmpty()) {
            logError("DroidPyStorage", "Workspace snapshot rejected: empty payload (${target.absolutePath})")
            return false
        }
        if (bytes.size > MAX_SNAPSHOT_BYTES) {
            logError(
                "DroidPyStorage",
                "Workspace snapshot rejected: size=${bytes.size} limit=$MAX_SNAPSHOT_BYTES (${target.absolutePath})"
            )
            return false
        }
        when (val validation = LegacyWorkspaceSnapshotReader.read(rawJson)) {
            is LegacyWorkspaceReadResult.Valid -> Unit
            is LegacyWorkspaceReadResult.Invalid -> {
                logError(
                    "DroidPyStorage",
                    "Workspace snapshot rejected: validation=${validation.reason} bytes=${bytes.size} (${target.absolutePath})"
                )
                return false
            }
            LegacyWorkspaceReadResult.MissingWorkspace -> {
                logError(
                    "DroidPyStorage",
                    "Workspace snapshot rejected: missing workspace files bytes=${bytes.size} (${target.absolutePath})"
                )
                return false
            }
        }

        val parent = target.parentFile
        if (parent == null) {
            logError("DroidPyStorage", "Workspace snapshot rejected: target has no parent (${target.absolutePath})")
            return false
        }
        if (!parent.exists() && !parent.mkdirs()) {
            logError("DroidPyStorage", "Workspace snapshot directory could not be created: ${parent.absolutePath}")
            return false
        }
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
            } catch (_: Exception) {
                // Some Android 11 filesystems do not expose atomic rename through NIO.
                try {
                    Files.move(temporary.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
                } catch (_: Exception) {
                    if (!temporary.renameTo(target)) throw IOException("Unable to replace workspace snapshot")
                }
            }
            true
        } catch (error: Exception) {
            logError("DroidPyStorage", "Workspace snapshot write failed: ${target.absolutePath}", error)
            false
        } finally {
            if (temporary.exists()) temporary.delete()
        }
    }
}
