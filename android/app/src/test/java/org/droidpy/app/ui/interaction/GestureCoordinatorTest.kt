package org.droidpy.app.ui.interaction

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GestureCoordinatorTest {
    @Test
    fun overlayPreemptsDividerAndDividerCannotReleaseOverlay() {
        val coordinator = GestureCoordinator()
        assertTrue(coordinator.tryAcquire(GestureOwner.DIVIDER))
        assertTrue(coordinator.tryAcquire(GestureOwner.OVERLAY))
        coordinator.release(GestureOwner.DIVIDER)
        assertEquals(GestureOwner.OVERLAY, coordinator.activeOwner)
    }

    @Test
    fun lowerPriorityGestureCannotStealEditorOwnership() {
        val coordinator = GestureCoordinator()
        assertTrue(coordinator.tryAcquire(GestureOwner.EDITOR))
        assertFalse(coordinator.tryAcquire(GestureOwner.WORKSPACE))
        assertEquals(GestureOwner.EDITOR, coordinator.activeOwner)
    }

    @Test
    fun cancellationAlwaysClearsOwnership() {
        val coordinator = GestureCoordinator()
        assertTrue(coordinator.tryAcquire(GestureOwner.SYMBOL_STRIP))
        coordinator.cancelAll()
        assertEquals(null, coordinator.activeOwner)
    }
}
