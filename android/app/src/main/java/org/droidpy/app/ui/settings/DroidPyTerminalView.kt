package org.droidpy.app.ui.settings

import android.content.Context
import android.util.Log
import android.view.KeyEvent
import android.view.inputmethod.BaseInputConnection
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputMethodManager
import android.text.InputType
import com.termux.terminal.TerminalSession
import com.termux.view.TerminalView

/**
 * IME adapter for DroidPy's embedded Termux PTY.
 *
 * Termux 0.118's BaseInputConnection drops committed IME text when its emulator
 * has not been initialized yet. This adapter writes committed UTF-8 text directly
 * to the attached PTY session, while leaving composing text inside the IME until
 * commit. Hardware keys continue through TerminalView's normal key handling.
 */
class DroidPyTerminalView(context: Context) : TerminalView(context, null) {
    private fun writeToPty(text: String, source: String): Boolean {
        val session: TerminalSession = getCurrentSession() ?: run {
            Log.w(TAG, "input dropped: no attached terminal session source=$source")
            return false
        }
        val pid = session.getPid()
        if (pid <= 0) {
            Log.w(TAG, "input dropped: PTY not ready pid=$pid source=$source")
            return false
        }
        val normalized = text.replace("\r\n", "\n").replace('\n', '\r')
        val bytes = normalized.toByteArray(Charsets.UTF_8)
        if (bytes.isEmpty()) return true
        session.write(bytes, 0, bytes.size)
        Log.i(TAG, "PTY input accepted source=$source chars=${text.length} bytes=${bytes.size} pid=$pid")
        return true
    }

    override fun onCreateInputConnection(outAttrs: EditorInfo): InputConnection {
        outAttrs.inputType = InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        outAttrs.imeOptions = EditorInfo.IME_FLAG_NO_FULLSCREEN
        Log.i(TAG, "creating direct PTY input connection sessionReady=${getCurrentSession()?.getPid()?.let { it > 0 } == true}")
        return object : BaseInputConnection(this, true) {
            override fun commitText(text: CharSequence?, newCursorPosition: Int): Boolean {
                super.commitText(text, newCursorPosition)
                val accepted = writeToPty(text?.toString().orEmpty(), "commitText")
                getEditable().clear()
                return accepted
            }

            override fun finishComposingText(): Boolean {
                super.finishComposingText()
                return true
            }

            override fun deleteSurroundingText(beforeLength: Int, afterLength: Int): Boolean {
                super.deleteSurroundingText(beforeLength, afterLength)
                val count = beforeLength.coerceIn(0, 64)
                if (count > 0) writeToPty("\u007f".repeat(count), "deleteSurroundingText")
                return true
            }

            override fun sendKeyEvent(event: KeyEvent): Boolean {
                if (event.action != KeyEvent.ACTION_DOWN) return true
                val text = when (event.keyCode) {
                    KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER -> "\r"
                    KeyEvent.KEYCODE_DEL -> "\u007f"
                    KeyEvent.KEYCODE_FORWARD_DEL -> "\u0004"
                    KeyEvent.KEYCODE_TAB -> "\t"
                    KeyEvent.KEYCODE_ESCAPE -> "\u001b"
                    else -> null
                }
                if (text != null) return writeToPty(text, "sendKeyEvent:${event.keyCode}")
                return this@DroidPyTerminalView.dispatchKeyEvent(event)
            }
        }
    }

    companion object {
        private const val TAG = "DroidPyTerminalInput"
    }
}
