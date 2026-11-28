package org.droidpy.app.ui.navigation

/**
 * Platform-neutral navigation state used while the legacy React workspace is
 * being migrated. It deliberately contains navigation only; editor, terminal,
 * file and crawler data remain owned by their existing repositories/runtime.
 */
enum class WorkspaceDestination { EDITOR, TERMINAL, FILES, BROWSER }
enum class WorkspaceProfile { PHONE_SINGLE, TABLET_PORTRAIT, TABLET_LANDSCAPE }
enum class WorkspaceOverlay { NONE, SETTINGS, SCRIPT_EXAMPLES, HELP, LOGS, UPDATE }
enum class BackDisposition { CLOSE_OVERLAY, POP_PHONE_HISTORY, RETURN_TO_EDITOR, NOT_HANDLED }

data class WorkspaceNavigationSnapshot(
    val profile: WorkspaceProfile = WorkspaceProfile.PHONE_SINGLE,
    val phoneDestination: WorkspaceDestination = WorkspaceDestination.EDITOR,
    val tabletDestination: WorkspaceDestination = WorkspaceDestination.EDITOR,
    val splitEnabled: Boolean = true,
    val splitRatio: Float = 0.58f,
    val overlay: WorkspaceOverlay = WorkspaceOverlay.NONE,
    val phoneHistory: List<WorkspaceDestination> = emptyList()
)

/**
 * Single reducer/owner for navigation transitions. Callers publish immutable
 * snapshots to UI; all mutation is synchronized so bridge and lifecycle events
 * cannot corrupt the Back history.
 */
class WorkspaceNavigationState(initial: WorkspaceNavigationSnapshot = WorkspaceNavigationSnapshot()) {
    @Volatile
    private var current = initial.normalized()

    val snapshot: WorkspaceNavigationSnapshot
        get() = current

    /** Restore a previously saved snapshot without creating navigation history. */
    @Synchronized
    fun restore(snapshot: WorkspaceNavigationSnapshot): WorkspaceNavigationSnapshot {
        current = snapshot.normalized()
        return current
    }

    @Synchronized
    fun navigatePhone(destination: WorkspaceDestination): WorkspaceNavigationSnapshot {
        val old = current
        if (old.phoneDestination == destination) return old
        val history = (old.phoneHistory + old.phoneDestination).takeLast(MAX_HISTORY)
        return old.copy(phoneDestination = destination, phoneHistory = history).publish()
    }

    /** Apply a profile/rotation restoration without adding a Back-history entry. */
    @Synchronized
    fun synchronizePhone(destination: WorkspaceDestination): WorkspaceNavigationSnapshot =
        current.copy(phoneDestination = destination).publish()

    @Synchronized
    fun navigateTablet(destination: WorkspaceDestination): WorkspaceNavigationSnapshot =
        current.copy(tabletDestination = destination).publish()

    @Synchronized
    fun setProfile(profile: WorkspaceProfile): WorkspaceNavigationSnapshot {
        val old = current
        // Reapplying the current profile must be idempotent. The JS bridge
        // synchronizes on UI changes, and a same-profile call must not rewrite
        // the active phone destination from a stale tablet destination.
        if (old.profile == profile) return old
        val next = when (profile) {
            WorkspaceProfile.TABLET_LANDSCAPE -> old.copy(
                profile = profile,
                tabletDestination = old.phoneDestination
                    .takeIf { it != WorkspaceDestination.TERMINAL }
                    ?: WorkspaceDestination.TERMINAL
            )
            WorkspaceProfile.PHONE_SINGLE, WorkspaceProfile.TABLET_PORTRAIT -> old.copy(
                profile = profile,
                phoneDestination = old.tabletDestination
            )
        }
        return next.publish()
    }

    @Synchronized
    fun setSplitEnabled(enabled: Boolean): WorkspaceNavigationSnapshot =
        current.copy(splitEnabled = enabled).publish()

    @Synchronized
    fun setSplitRatio(ratio: Float): WorkspaceNavigationSnapshot =
        current.copy(splitRatio = ratio).publish()

    @Synchronized
    fun showOverlay(overlay: WorkspaceOverlay): WorkspaceNavigationSnapshot =
        current.copy(overlay = overlay).publish()

    @Synchronized
    fun handleBack(): BackDisposition {
        val old = current
        if (old.overlay != WorkspaceOverlay.NONE) {
            current = old.copy(overlay = WorkspaceOverlay.NONE)
            return BackDisposition.CLOSE_OVERLAY
        }
        if (old.profile != WorkspaceProfile.TABLET_LANDSCAPE && old.phoneHistory.isNotEmpty()) {
            val previous = old.phoneHistory.last()
            current = old.copy(
                phoneDestination = previous,
                phoneHistory = old.phoneHistory.dropLast(1)
            )
            return BackDisposition.POP_PHONE_HISTORY
        }
        if (old.profile != WorkspaceProfile.TABLET_LANDSCAPE &&
            old.phoneDestination != WorkspaceDestination.EDITOR
        ) {
            current = old.copy(
                phoneDestination = WorkspaceDestination.EDITOR,
                phoneHistory = emptyList()
            )
            return BackDisposition.RETURN_TO_EDITOR
        }
        return BackDisposition.NOT_HANDLED
    }

    private fun WorkspaceNavigationSnapshot.publish(): WorkspaceNavigationSnapshot {
        current = normalized()
        return current
    }

    private fun WorkspaceNavigationSnapshot.normalized(): WorkspaceNavigationSnapshot =
        copy(
            splitRatio = splitRatio.coerceIn(MIN_SPLIT_RATIO, MAX_SPLIT_RATIO),
            phoneHistory = phoneHistory.takeLast(MAX_HISTORY)
        )

    private companion object {
        const val MAX_HISTORY = 12
        const val MIN_SPLIT_RATIO = 0.32f
        const val MAX_SPLIT_RATIO = 0.72f
    }
}
