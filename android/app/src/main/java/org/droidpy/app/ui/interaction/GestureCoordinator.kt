package org.droidpy.app.ui.interaction

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

enum class GestureOwner(val priority: Int) {
    WORKSPACE(100),
    SYMBOL_STRIP(300),
    EDITOR(500),
    DIVIDER(600),
    OVERLAY(800),
    SYSTEM(1000),
}

@Stable
class GestureCoordinator {
    var activeOwner: GestureOwner? by mutableStateOf(null)
        private set

    fun tryAcquire(owner: GestureOwner): Boolean {
        val current = activeOwner
        if (current == null || current == owner || owner.priority > current.priority) {
            activeOwner = owner
            return true
        }
        return false
    }

    fun release(owner: GestureOwner) {
        if (activeOwner == owner) activeOwner = null
    }

    fun cancelAll() {
        activeOwner = null
    }
}
