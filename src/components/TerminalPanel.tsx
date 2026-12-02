import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Trash2, Copy, Check, AlertCircle, Download, Maximize2, X, FileText, Send } from 'lucide-react';
import { ExecutionEngine, PyodideStatus, TerminalEntry } from '../types/ide';
import { renderAnsiText, stripAnsi } from '../utils/ansiParser';
import { useI18n } from '../services/i18n';
import { downloadDataUrl } from '../utils/downloadBlob';
import { formatDurationHMS } from '../utils/formatDuration';
import { copyTextReliable, getSelectedTextWithin } from '../utils/clipboard';

interface TerminalPanelProps {
  entries: TerminalEntry[];
  status: PyodideStatus;
  engine: ExecutionEngine;
  onChangeEngine: (engine: ExecutionEngine) => void;
  termuxConnected: boolean;
  termuxPythonReady?: boolean;
  embeddedMissingPython?: boolean;
  lastDurationMs: number | null;
  runStartedAt?: number | null;
  pendingInputPrompt: string | null;
  inputSessionActive?: boolean;
  onSubmitInput: (value: string) => void;
  onRunRepl: (statement: string) => Promise<void>;
  onSendTermuxStdin?: (text: string) => Promise<void>;
  executionBusy?: boolean;
  onOpenLogs?: () => void;
  enableSandboxAddon?: boolean;
  isDark?: boolean;
  onClear: () => void;
}

const LiveElapsedTimer: React.FC<{ runStartedAt: number }> = ({ runStartedAt }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [runStartedAt]);

  return (
    <span className="font-mono tabular-nums whitespace-nowrap text-[var(--ide-accent-text)] font-semibold">
      {formatDurationHMS(Math.max(0, nowMs - runStartedAt))}
    </span>
  );
};

interface TerminalEntryRowProps {
  entry: TerminalEntry;
  plotTitle: string;
  plotZoomLabel: string;
  errTitle: string;
  isDark?: boolean;
  onExpandPlot: (url: string) => void;
}

const TerminalEntryRow = React.memo<TerminalEntryRowProps>(
  ({ entry, plotTitle, plotZoomLabel, errTitle, isDark, onExpandPlot }) => {
    const renderedAnsi = useMemo(() => {
      if (entry.type === 'plot' || entry.type === 'system' || entry.type === 'repl-in') {
        return null;
      }
      return renderAnsiText(entry.content, false, isDark);
    }, [entry.type, entry.content, isDark]);

    const cleanSystemText = useMemo(() => {
      if (entry.type !== 'system') return '';
      return stripAnsi(entry.content);
    }, [entry.type, entry.content]);

    if (entry.type === 'plot' && entry.imageDataUrl) {
      return (
        <div className="my-2 dp-panel p-3 font-sans">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-medium text-[var(--ide-text-muted)]">
              {plotTitle}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onExpandPlot(entry.imageDataUrl!)}
                className="min-h-[44px] px-2 flex items-center gap-1 rounded-md text-xs text-[var(--ide-text-muted)] hover:bg-[var(--ide-accent-soft)]"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{plotZoomLabel}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadDataUrl(
                    entry.imageDataUrl!,
                    `droidpy-plot-${entry.timestamp.replace(/:/g, '')}.png`,
                    'image/png'
                  )
                }
                className="min-h-[44px] px-2 flex items-center gap-1 rounded-md text-xs text-[var(--ide-accent-text)] hover:bg-[var(--ide-accent-soft)]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PNG</span>
              </button>
            </div>
          </div>
          <img
            src={entry.imageDataUrl}
            alt={plotTitle}
            referrerPolicy="no-referrer"
            className="w-full max-w-md rounded-lg bg-white"
          />
        </div>
      );
    }

    if (entry.type === 'stderr') {
      return (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-3 py-2 text-red-700 dark:text-red-300">
          <div className="flex items-center gap-1.5 text-xs font-sans font-semibold mb-1 text-red-600 dark:text-red-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errTitle}</span>
          </div>
          <pre className="whitespace-pre-wrap break-words text-xs">{renderedAnsi}</pre>
        </div>
      );
    }

    if (entry.type === 'system') {
      return (
        <div className="text-xs text-[var(--ide-text-muted)] font-sans break-words">
          <span className="font-mono tabular-nums mr-2 opacity-75">
            [{entry.timestamp}]
          </span>
          {cleanSystemText}
        </div>
      );
    }

    if (entry.type === 'repl-in') {
      return (
        <div className="text-[var(--ide-accent-text)] whitespace-pre-wrap break-words">
          {entry.content.startsWith('$ ') ? entry.content : `>>> ${entry.content}`}
        </div>
      );
    }

    if (entry.type === 'repl-out') {
      return (
        <div className="text-amber-600 dark:text-amber-300 whitespace-pre-wrap break-words">
          {renderedAnsi}
        </div>
      );
    }

    return (
      <pre className="whitespace-pre-wrap break-words text-[var(--ide-text)]">
        {renderedAnsi}
      </pre>
    );
  }
);

TerminalEntryRow.displayName = 'TerminalEntryRow';

export const TerminalPanel: React.FC<TerminalPanelProps> = ({
  entries,
  status,
  engine,
  onChangeEngine,
  termuxConnected,
  termuxPythonReady = false,
  embeddedMissingPython,
  lastDurationMs,
  runStartedAt,
  pendingInputPrompt,
  inputSessionActive = false,
  onSubmitInput,
  onRunRepl,
  onSendTermuxStdin,
  executionBusy = false,
  onOpenLogs,
  enableSandboxAddon = false,
  isDark,
  onClear,
}) => {
  const { t } = useI18n();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const outputWasAtBottomRef = useRef(true);
  const inputPendingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const scrollToLatestOutput = useCallback(() => {
    const output = scrollRef.current;
    if (!output) return;
    outputWasAtBottomRef.current = true;
    output.scrollTop = output.scrollHeight;
  }, []);

  // Avoid re-focusing an already active WebView input for every streamed
  // stdout chunk. Repeated focus requests can make Android reopen/reposition IME.
  const focusTerminalInput = useCallback(() => {
    const input = inputRef.current;
    if (input && document.activeElement !== input) {
      input.focus({ preventScroll: true });
    }
  }, []);

  // One persistent input field serves Python input(), Termux stdin and the
  // normal shell/Python REPL. The active runtime state selects the destination.
  const [terminalValue, setTerminalValue] = useState('');
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [copied, setCopied] = useState(false);
  const [copiedSel, setCopiedSel] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [expandedPlot, setExpandedPlot] = useState<string | null>(null);

  useEffect(() => {
    const syncSelection = () => {
      const sel = getSelectedTextWithin(scrollRef.current);
      setSelectedText(sel);
    };
    document.addEventListener('selectionchange', syncSelection);
    return () => document.removeEventListener('selectionchange', syncSelection);
  }, []);

  useEffect(() => {
    const latest = entries[entries.length - 1];
    // Python input() writes its prompt without a trailing newline. Do not
    // require punctuation: prompts such as "請輸入數字" are valid too.
    const unfinishedTermuxPrompt =
      engine === 'termux' &&
      status === 'running' &&
      latest?.type === 'stdout' &&
      latest.content.length > 0 &&
      !/[\r\n]$/.test(latest.content);
    const waitingForInput =
      pendingInputPrompt !== null ||
      inputSessionActive ||
      (engine === 'termux' && executionBusy && unfinishedTermuxPrompt);
    const wasWaitingForInput = inputPendingRef.current;
    inputPendingRef.current = waitingForInput;

    if (waitingForInput) {
      const frame = window.requestAnimationFrame(() => {
        focusTerminalInput();
        scrollToLatestOutput();
        // Pin both the unfinished prompt and the shared stdin row after the
        // WebView has applied the latest IME viewport dimensions.
        window.requestAnimationFrame(() => {
          scrollToLatestOutput();
          const output = scrollRef.current;
          if (output) output.scrollTop = output.scrollHeight;
        });
      });
      return () => window.cancelAnimationFrame(frame);
    }

    // A completed/aborted interactive run must release WebView focus so
    // Android can dismiss the soft keyboard. Consecutive input() calls keep
    // inputSessionActive true and therefore never pass through this branch.
    if (wasWaitingForInput && document.activeElement === inputRef.current) {
      inputRef.current?.blur();
    }

    if (!getSelectedTextWithin(scrollRef.current)) {
      scrollToLatestOutput();
    }
  }, [entries, pendingInputPrompt, inputSessionActive, engine, status, executionBusy, focusTerminalInput, scrollToLatestOutput]);

  // Keep the active input prompt visible through Android's keyboard resize,
  // even if the user had scrolled away from the bottom before input() waited.
  useEffect(() => {
    const keepLatestOutputVisible = () => {
      if (!outputWasAtBottomRef.current && !inputPendingRef.current) return;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (inputPendingRef.current || outputWasAtBottomRef.current) {
            scrollToLatestOutput();
          }
        });
      });
    };
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', keepLatestOutputVisible);
    window.addEventListener('resize', keepLatestOutputVisible);
    return () => {
      viewport?.removeEventListener('resize', keepLatestOutputVisible);
      window.removeEventListener('resize', keepLatestOutputVisible);
    };
  }, [scrollToLatestOutput]);

  // Measure the real overlap between this terminal pane and the keyboard.
  // The WebView may resize correctly, may only shrink visualViewport, or may
  // leave both full-sized on older Android 11 builds. Compensate only for the
  // portion that still physically overlaps this pane, so we never double-pad.
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;

    let fullViewportHeight = Math.max(window.innerHeight, document.documentElement.clientHeight);
    let frame = 0;
    const updateKeyboardClearance = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const viewport = window.visualViewport;
        const measuredHeight = Math.round(viewport?.height ?? window.innerHeight);
        const nativeImeInset = Math.max(
          0,
          Number.parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue('--droidpy-ime-inset')
          ) || 0
        );

        // Keep the pre-IME baseline: Android may dispatch the native inset
        // after WebView has already resized its visual viewport.
        const visualViewportShrank =
          measuredHeight > 0 && measuredHeight < fullViewportHeight - 80;
        if (nativeImeInset <= 0 && !visualViewportShrank && measuredHeight > 0) {
          fullViewportHeight = Math.max(fullViewportHeight, measuredHeight);
        }

        // A reduced visual viewport is already the keyboard's top edge. Do
        // not subtract the native inset from it a second time.
        const visibleBottom = visualViewportShrank
          ? (viewport?.offsetTop ?? 0) + measuredHeight
          : nativeImeInset > 0
            ? window.innerHeight - nativeImeInset
            : measuredHeight;
        const overlap = Math.max(
          0,
          Math.ceil(surface.getBoundingClientRect().bottom - visibleBottom)
        );

        surface.style.setProperty('--terminal-ime-overlap', `${overlap}px`);
        if (inputPendingRef.current) scrollToLatestOutput();
      });
    };

    updateKeyboardClearance();
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', updateKeyboardClearance);
    viewport?.addEventListener('scroll', updateKeyboardClearance);
    window.addEventListener('resize', updateKeyboardClearance);
    window.addEventListener('droidpy-native-ime-insets', updateKeyboardClearance);
    return () => {
      window.cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', updateKeyboardClearance);
      viewport?.removeEventListener('scroll', updateKeyboardClearance);
      window.removeEventListener('resize', updateKeyboardClearance);
      window.removeEventListener('droidpy-native-ime-insets', updateKeyboardClearance);
      surface.style.removeProperty('--terminal-ime-overlap');
    };
  }, [scrollToLatestOutput]);

  const handleCopyAll = async () => {
    const text = entries
      .filter((e) => e.type !== 'plot')
      .map((e) => stripAnsi(e.content))
      .join('\\n');
    if (!text) return;
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleCopySelection = async () => {
    const currentSel = getSelectedTextWithin(scrollRef.current) || selectedText;
    if (!currentSel) return;
    const ok = await copyTextReliable(currentSel);
    if (ok) {
      setCopiedSel(true);
      setTimeout(() => setCopiedSel(false), 1800);
    }
  };

  const submitTerminalInput = async () => {
    const value = terminalValue;
    const waitingForPythonInput = inputSessionActive || pendingInputPrompt !== null;

    if (waitingForPythonInput) {
      setTerminalValue('');
      onSubmitInput(value);
      window.requestAnimationFrame(() => focusTerminalInput());
      return;
    }

    if (engine === 'termux' && status === 'running') {
      if (!onSendTermuxStdin) return;
      setTerminalValue('');
      await onSendTermuxStdin(value);
      // Keep the IME only while the Termux process is still awaiting stdin.
      if (inputPendingRef.current && executionBusy) {
        window.requestAnimationFrame(() => {
          if (inputPendingRef.current && executionBusy) focusTerminalInput();
        });
      }
      return;
    }

    const statement = value.trim();
    if (!statement || status === 'running' || (engine === 'pyodide' && status === 'loading')) return;

    setCommandHistory((prev) => [statement, ...prev.slice(0, 29)]);
    setHistoryIdx(-1);
    setTerminalValue('');
    await onRunRepl(statement);
    // Ordinary REPL commands are complete; do not reopen the keyboard.
  };

  const handleTerminalSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitTerminalInput();
  };

  const handleTerminalKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      // Keep Android WebView's soft keyboard available for consecutive stdin prompts.
      event.preventDefault();
      void submitTerminalInput();
    } else if (!inputSessionActive && pendingInputPrompt === null && !(engine === 'termux' && status === 'running') && event.key === 'ArrowUp') {
      event.preventDefault();
      const nextIdx = Math.min(historyIdx + 1, commandHistory.length - 1);
      if (commandHistory[nextIdx] !== undefined) {
        setHistoryIdx(nextIdx);
        setTerminalValue(commandHistory[nextIdx]);
      }
    } else if (!inputSessionActive && pendingInputPrompt === null && !(engine === 'termux' && status === 'running') && event.key === 'ArrowDown') {
      event.preventDefault();
      const nextIdx = historyIdx - 1;
      if (nextIdx < 0) {
        setHistoryIdx(-1);
        setTerminalValue('');
      } else if (commandHistory[nextIdx] !== undefined) {
        setHistoryIdx(nextIdx);
        setTerminalValue(commandHistory[nextIdx]);
      }
    }
  };

  const statusLabel =
    engine === 'termux'
      ? !termuxConnected
        ? t('term_status_termux_off')
        : termuxPythonReady
        ? t('term_status_python_ready')
        : t('term_status_python_missing')
      : status === 'loading' || status === 'idle'
      ? t('term_status_loading')
      : status === 'running'
      ? t('term_status_running')
      : status === 'error'
      ? t('term_status_error')
      : t('term_status_ready');

  return (
    <div className="flex flex-col h-full bg-transparent text-[var(--ide-text)] overflow-hidden">
      {/* Compact terminal controls: preserve output space, avoid decorative framing. */}
      <div className="flex h-9 min-h-9 items-center justify-between gap-1 px-2 py-0 bg-transparent shrink-0">
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--ide-text-muted)] min-w-0 flex-1 overflow-hidden">
          <div className="flex items-center gap-2 shrink-0">
            {(enableSandboxAddon || engine === 'pyodide') && (
              <button
                type="button"
                onClick={() => onChangeEngine('pyodide')}
                disabled={executionBusy}
                className={`h-9 px-1 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                  engine === 'pyodide'
                    ? 'text-[var(--ide-accent-text)]'
                    : 'text-[var(--ide-text-muted)]'
                }`}
              >
                {t('term_sandbox')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onChangeEngine('termux')}
              disabled={executionBusy}
              className={`h-9 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                engine === 'termux'
                  ? 'text-[var(--ide-accent-text)]'
                  : 'text-[var(--ide-text-muted)]'
              }`}
            >
              {t('tmx_engine_short')}
            </button>
          </div>
          <span className="truncate min-w-0">{statusLabel}</span>
          {status === 'running' && runStartedAt != null ? (
            <>
              <span aria-hidden="true" className="shrink-0">·</span>
              <span className="shrink-0">
                <LiveElapsedTimer runStartedAt={runStartedAt} />
              </span>
            </>
          ) : lastDurationMs !== null ? (
            <>
              <span aria-hidden="true" className="shrink-0">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                {formatDurationHMS(lastDurationMs)}
              </span>
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {selectedText.length > 0 ? (
            <button
              type="button"
              onClick={handleCopySelection}
              aria-label={copiedSel ? t('term_copied_selection') : t('term_copy_selection')}
              title={copiedSel ? t('term_copied_selection') : t('term_copy_selection')}
              className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl text-[var(--ide-accent-text)] transition-colors hover:bg-[var(--ide-accent-soft)]"
            >
              {copiedSel ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCopyAll}
              disabled={entries.length === 0}
              aria-label={copied ? t('term_copied') : t('term_copy')}
              title={copied ? t('term_copied') : t('term_copy')}
              className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl text-[var(--ide-text-muted)] transition-colors hover:text-[var(--ide-accent-text)] hover:bg-[var(--ide-accent-soft)] disabled:opacity-40"
            >
              {copied ? <Check className="w-5 h-5 text-[var(--ide-accent)]" /> : <Copy className="w-5 h-5" />}
            </button>
          )}
          {onOpenLogs && (
            <button
              type="button"
              onClick={onOpenLogs}
              aria-label={t('logs_btn')}
              title={t('logs_btn')}
              className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[var(--ide-text-muted)] hover:text-[var(--ide-accent-text)] hover:bg-[var(--ide-accent-soft)]"
            >
              <FileText className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            disabled={entries.length === 0}
            aria-label={t('term_clear')}
            title={t('term_clear')}
            className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl text-[var(--ide-text-muted)] transition-colors hover:text-[var(--ide-accent-text)] hover:bg-[var(--ide-accent-soft)] disabled:opacity-40"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Python is installed automatically when the user first runs code or installs a package. */}
      {engine === 'termux' && embeddedMissingPython && status !== 'running' && (
        <div className="px-3 py-2.5 border-b border-[var(--ide-border)] bg-[var(--ide-accent-soft)] shrink-0">
          <div className="text-xs text-[var(--ide-accent-text)] leading-snug">
            {t('tmx_py_missing')}
          </div>
        </div>
      )}

      {/* Output and command line are one continuous terminal surface. */}
      <div
        ref={surfaceRef}
        className="terminal-console-surface flex-1 min-h-0 flex flex-col overflow-hidden"
        onClick={(event) => {
          // Like Termux, the whole terminal surface is an input target.
          // Keep toolbar/action buttons usable without stealing their clicks.
          if (event.target instanceof Element && event.target.closest('button, a')) return;
          focusTerminalInput();
        }}
      >
      <div
        ref={scrollRef}
        onScroll={(event) => {
          const output = event.currentTarget;
          outputWasAtBottomRef.current =
            output.scrollHeight - output.scrollTop - output.clientHeight <= 48;
        }}
        className="terminal-selectable flex-1 min-h-0 overflow-y-auto overscroll-contain ide-scroll p-3 sm:p-4 font-mono text-[13px] leading-relaxed space-y-2"
      >
        {entries.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-8 text-[var(--ide-text-muted)] font-sans">
            <p className="text-sm font-medium text-[var(--ide-text)]">{t('term_empty_title')}</p>
            <p className="text-xs mt-1 max-w-xs">{t('term_empty_desc')}</p>
          </div>
        ) : (
          entries.map((entry) => (
              <TerminalEntryRow
              key={entry.id}
              entry={entry}
              plotTitle={t('term_plot_title')}
              plotZoomLabel={t('term_plot_zoom')}
              errTitle={t('term_err_title')}
              isDark={isDark}
              onExpandPlot={setExpandedPlot}
            />
          ))
        )}
      </div>

      {/* One shared terminal input: prompt responses, Termux stdin and REPL commands. */}
      <form
        onSubmit={handleTerminalSubmit}
        className="terminal-input-row px-2 py-1 bg-transparent flex items-center gap-2 shrink-0"
      >
        <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${inputSessionActive || pendingInputPrompt !== null ? 'text-amber-700 dark:text-amber-300' : 'text-[var(--ide-accent-text)]'}`}>
          {inputSessionActive || pendingInputPrompt !== null
            ? t('term_input_label')
            : engine === 'termux' ? '$' : '>>>'}
        </span>
        <input
          ref={inputRef}
          type="text"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={terminalValue}
          onChange={(event) => setTerminalValue(event.target.value)}
          onKeyDown={handleTerminalKeyDown}
          enterKeyHint="send"
          aria-label={inputSessionActive || pendingInputPrompt !== null ? t('term_input_label') : 'Terminal command'}
          placeholder={
            pendingInputPrompt ||
            (inputSessionActive
              ? t('term_input_placeholder')
              : engine === 'termux' && status === 'running'
                ? t('term_stdin_placeholder')
                : engine === 'termux'
                  ? t('term_repl_termux_placeholder')
                  : t('term_repl_py_placeholder'))
          }
          style={{ border: 0, outline: 0, boxShadow: 'none', background: 'transparent', appearance: 'none', WebkitAppearance: 'none' }}
          className="flex-1 min-w-0 min-h-[44px] px-2 bg-transparent !border-0 !shadow-none text-sm font-mono text-[var(--ide-text)] placeholder:text-[var(--ide-text-muted)] focus:outline-none focus:ring-0"
        />
        <button
          type="submit"
          disabled={
            (inputSessionActive || pendingInputPrompt !== null)
              ? false
              : engine === 'termux' && status === 'running'
                ? !onSendTermuxStdin || !terminalValue
                : !terminalValue.trim() || status === 'running' || (engine === 'pyodide' && status === 'loading')
          }
          className="terminal-submit-button shrink-0 min-h-[36px] px-2.5 inline-flex items-center justify-center gap-1 text-xs font-semibold text-[var(--ide-accent-text)] bg-transparent disabled:opacity-40"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{inputSessionActive || pendingInputPrompt !== null || (engine === 'termux' && status === 'running') ? '送出' : '執行'}</span>
        </button>
      </form>
      </div>

      {/* Plot Lightbox Modal */}
      {expandedPlot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setExpandedPlot(null)}
        >
          <div
            className="relative max-w-3xl w-full dp-sheet p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-[var(--ide-text)]">{t('term_plot_modal_title')}</span>
              <button
                type="button"
                onClick={() => setExpandedPlot(null)}
                aria-label={t('pwa_got_it')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--ide-text-muted)] hover:bg-[var(--ide-accent-soft)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={expandedPlot}
              alt={t('term_plot_modal_title')}
              referrerPolicy="no-referrer"
              className="w-full rounded-xl bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};
