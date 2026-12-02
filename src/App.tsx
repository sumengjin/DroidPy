import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  Play,
  Pause,
  Square,
  Loader2,
  Code2,
  Terminal as TerminalIcon,
  FolderOpen,
  Search,
  WifiOff,
  Keyboard,
  Palette,
  Languages,
  AlignLeft,
  X,
  Globe,
  Sparkles,
  Download,
  BookOpen,
  FilePlus2,
} from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import { DEFAULT_FILES, STARTER_EXAMPLES } from './data/defaultFiles';
import {
  CrawlerSessionData,
  EditorSettings,
  ExecutionEngine,
  InstalledPackage,
  MobileTab,
  SettingsWorkspaceSection,
  PackageBackupStatus,
  ProcessCleanupResult,
  PyodideStatus,
  PythonFile,
  ScriptBackupSnapshot,
  TerminalEntry,
  TermuxConfig,
  TermuxConnectionState,
  TermuxHealthInfo,
} from './types/ide';
import type { CodeEditorHandle } from './components/CodeEditor';
import { CodeEditorSurface } from './components/CodeEditorSurface';
import { TerminalPanel } from './components/TerminalPanel';
import { FileExplorer } from './components/FileExplorer';
import { ScriptExamplesPanel } from './components/ScriptExamplesPanel';
import { WorkspaceNavigation } from './components/WorkspaceNavigation';
import { TabletSplitLayout } from './components/TabletSplitLayout';
import { WorkspaceHeader } from './components/WorkspaceHeader';
import { SettingsWorkspace } from './components/SettingsWorkspace';
import { CrawlerBrowserPanel } from './components/CrawlerBrowserPanel';
import { HelpTutorialModal } from './components/HelpTutorialModal';
import { AppExecutionLogModal } from './components/AppExecutionLogModal';
import { AppUpdateModal } from './components/AppUpdateModal';
import { DynamicAtmosphere3D } from './components/DynamicAtmosphere3D';
import { appLog, clearAppLogs } from './services/appLogger';
import {
  getAutoUpdatePackagesPref,
  getSavedGithubRepo,
  saveGithubRepo,
  setAutoUpdatePackagesPref,
} from './version';
import { AppUpdateCheckResult, checkForAppUpdates } from './services/appUpdater';
import { createScriptBackup, exportScriptBackupJson } from './services/scriptBackup';
import {
  DEFAULT_CRAWLER_SESSION,
  buildCookiesJsonContent,
  mergeCookieLists,
  parseCookieHeaderPairs,
} from './utils/crawlerSession';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useDeviceLayout } from './hooks/useDeviceLayout';
import { useTabletWorkspace } from './hooks/useTabletWorkspace';
import { getThemeMeta } from './services/themes';
import {
  I18nProvider,
  LOCALE_OPTIONS,
  TranslationKey,
  translate,
} from './services/i18n';
import { formatDurationHMS } from './utils/formatDuration';
import { createAnsiStreamBuffer, stripAnsi } from './utils/ansiParser';
import {
  DEFAULT_TERMUX_CONFIG,
  createSecureBridgeToken,
  isSecureBridgeToken,
  CORE_TERMUX_PIP_PACKAGES,
  TermuxOutdatedPipItem,
  waitForActiveTermuxStream,
  waitForActiveTermuxStreamReady,
  buildTermuxAptUpgradeCommand,
  buildTermuxPipUpgradeCommand,
  buildTermuxUninstallCommand,
  checkTermuxHealth,
  cleanupTermuxProcesses,
  execTermuxShell,
  fetchTermuxWorkspaceFiles,
  getBackupStatus,
  getSdcardStatus,
  normalizeTermuxPkgName,
  resolveTermuxInstallTarget,
  parseOutdatedPipJson,
  sendTermuxStdin,
  stopTermuxProcess,
  pauseTermuxProcess,
  resumeTermuxProcess,
  streamInstallInTermux,
  streamRestoreBackedUpPackages,
  streamRunInTermux,
  streamShellInTermux,
  writeSdcardFile,
} from './services/termuxBridge';
import {
  DirectoryHandleLike,
  pickDirectoryFilesViaInput,
  readPythonFilesFromDirectory,
  requestLinkedDirectory,
  supportsDirectoryAccess,
  writeFilesToDirectory,
} from './services/storageManager';
import {
  OutdatedPackageInfo,
  PYODIDE_CORE_PACKAGES,
  checkOutdatedPyPackages,
  executePythonFile,
  executeReplLine,
  initPyodide,
  installPyPackage,
  listPyPackages,
  normalizePyPkgName,
  RuntimeCallbacks,
  uninstallPyPackage,
  upgradeAllPyPackages,
  upgradePyPackage,
} from './services/pyodideRuntime';

const STORAGE_FILES_KEY = 'droidpy_files_v1';
const STORAGE_ACTIVE_ID_KEY = 'droidpy_active_file_v1';
const STORAGE_EDITOR_HISTORY_KEY = 'droidpy_editor_history_v1';
const STORAGE_SETTINGS_KEY = 'droidpy_settings_v2';
const STORAGE_ENGINE_KEY = 'droidpy_engine_v1';
const STORAGE_TERMUX_CFG_KEY = 'droidpy_termux_cfg_v1';
const STORAGE_CRAWLER_SESSION_KEY = 'droidpy_crawler_session_v1';
const STORAGE_PY_PKGS_KEY = 'droidpy_sandbox_pkgs_v1';

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(normalized)) {
    return `rgba(24, 26, 51, ${Math.min(1, Math.max(0, alpha))})`;
  }
  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${Math.min(1, Math.max(0, alpha))})`;
}

const MAX_TERMINAL_ENTRIES = 250;
const MAX_TERMINAL_ENTRY_CHARS = 100_000;
let startupBootLoggedInModule = false;

const DEFAULT_SETTINGS: EditorSettings = {
  fontSize: 14,
  tabSize: 4,
  wordWrap: true,
  showSymbolBar: true,
  theme: 'dark',
  locale: 'zh-TW',
  androidStoragePermission: true,
  autoUpdatePackages: getAutoUpdatePackagesPref(),
  githubRepo: getSavedGithubRepo(),
  enableSandboxAddon: false,
  pipTrustedHostEmergency: false,
  enable3dBg: true,
  atmosphere3dMode: 'auto',
  workspaceTransparency: 35,
};

interface PersistedIdeSnapshot {
  files?: PythonFile[];
  activeFileId?: string;
  editorHistoryIds?: string[];
  settings?: Partial<EditorSettings>;
  executionEngine?: ExecutionEngine;
  termuxConfig?: Partial<TermuxConfig>;
  crawlerSession?: Partial<CrawlerSessionData>;
  sandboxPackages?: string[];
}

declare global {
  interface Window {
    __droidpyHandleBack?: () => boolean;
    __droidpyCloseSearch?: () => boolean;
    __droidpyApplyNativeSettings?: (patch: string) => void;
  }
}

function upgradeLegacyDefaultFiles(list: PythonFile[]): PythonFile[] {
  const starterById = new Map(STARTER_EXAMPLES.map((file) => [file.id, file]));
  const starterByLegacyName = new Map([
    ['main.py', 'main-py'],
    ['utils.py', 'utils-py'],
    ['Utils.py', 'utils-py'],
    ['chart_demo.py', 'chart-demo-py'],
    ['interactive_cli.py', 'interactive-py'],
  ]);
  const inlineMainHelper = [
    "def format_device_report(info: dict) -> str:",
    "    lines = [",
    "        f\"作業平台 : {info.get('platform', 'Android')}\",",
    "        f\"螢幕解析度: {info.get('screen', 'N/A')}\",",
    "        f\"觸控支援 : {info.get('maxTouchPoints', 0)} 點觸控\",",
    "        f\"網路連線 : {'線上' if info.get('online') else '離線模式'}\",",
    "    ]",
    '    return "\\n".join(lines)',
    '',
    '',
  ].join('\n');
  let changed = false;
  const next = list.map((file) => {
    const starterId = starterById.has(file.id) ? file.id : starterByLegacyName.get(file.name);
    const starter = starterId ? starterById.get(starterId) : undefined;
    if (!starter) return file;

    let content = file.content;
    if (starter.id === 'main-py') {
      content = content.replace(/from\s+(?:utils|工具函式)\s+import\s+format_device_report\s*/gi, inlineMainHelper);
      content = content.replace(/main\.py 執行完成/g, '主程式執行完成');
    }
    if (file.name !== starter.name || content !== file.content) {
      changed = true;
      return { ...file, name: starter.name, content, updatedAt: content !== file.content ? Date.now() : file.updatedAt };
    }
    return file;
  });
  return changed ? next : list;
}

let cachedNativeSnapshot: PersistedIdeSnapshot | null | undefined;
function getInitialNativeSnapshot(): PersistedIdeSnapshot | null {
  if (cachedNativeSnapshot !== undefined) return cachedNativeSnapshot;
  try {
    const raw = window.DroidPyNative?.readPersistedState?.();
    if (raw && raw.trim()) {
      cachedNativeSnapshot = JSON.parse(raw) as PersistedIdeSnapshot;
      return cachedNativeSnapshot;
    }
  } catch {
    // ignore corrupted native JSON
  }
  cachedNativeSnapshot = null;
  return null;
}

function formatTime(): string {
  const now = new Date();
  return now.toTimeString().slice(0, 8);
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeFileName(raw: string): string {
  const stripped = raw.replace(/[/\\]/g, '').trim();
  if (!stripped || stripped === '.' || stripped === '..') return '';
  return stripped;
}

function mergeTerminalChunk(prev: string, chunk: string): string {
  const normalized = chunk
    .replace(/\r\n/g, '\n')
    .replace(/(?:\x1b\[|\x9b)2K/g, '\r')
    .replace(/(?:\x1b\[|\x9b)[01]?K/g, '');
  let out = prev;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === '\r') {
      const nextCh = normalized[i + 1];
      if (nextCh !== undefined && nextCh !== '\n' && nextCh !== '\r') {
        const lastNl = out.lastIndexOf('\n');
        out = lastNl === -1 ? '' : out.slice(0, lastNl + 1);
      }
    } else {
      out += ch;
    }
  }
  if (out.length > MAX_TERMINAL_ENTRY_CHARS) {
    out = out.slice(-MAX_TERMINAL_ENTRY_CHARS);
  }
  return out;
}

export default function App() {
  const { deviceClass, isLandscape } = useDeviceLayout();
  // Portrait tablets deliberately use the same single-workspace shell as phones.
  // The adjustable two-pane workbench is reserved for landscape tablets.
  const isPhoneLayout = deviceClass === 'phone' || (deviceClass === 'tablet' && !isLandscape);
  // On Android tablet landscape, Compose owns navigation chrome; React keeps only execution controls.
  const isNativeTabletChrome = deviceClass === 'tablet' && isLandscape && window.DroidPyNative?.isNativeApp?.() === true;
  const isNativePhoneChrome = isPhoneLayout && window.DroidPyNative?.isNativeApp?.() === true;
  useEffect(() => {
    // Compose owns the phone/portrait-tablet dock. Reserve its full height in
    // the WebView workspace so editor symbols and terminal input stay above it.
    document.documentElement.classList.toggle('droidpy-native-phone-navigation-active', isNativePhoneChrome);
    return () => document.documentElement.classList.remove('droidpy-native-phone-navigation-active');
  }, [isNativePhoneChrome]);
  useEffect(() => {
    // Compose's first SideEffect can run before the WebView document exists.
    // Toggle the class from React after the document is mounted so the execution
    // controls are positioned against the native toolbar on the first usable frame.
    document.documentElement.classList.toggle('droidpy-native-toolbar-active', isNativeTabletChrome);
    return () => document.documentElement.classList.remove('droidpy-native-toolbar-active');
  }, [isNativeTabletChrome]);

  // Android 11 WebView versions do not consistently report a reduced
  // visualViewport when the IME opens. Combine the browser viewport with the
  // native IME inset, taking the smaller measurement to avoid double-shrinking
  // on devices where adjustResize already works.
  useEffect(() => {
    const viewport = window.visualViewport;
    let fullViewportHeight = Math.round(viewport?.height ?? window.innerHeight);
    let nativeImeInset = 0;

    const syncVisibleViewportHeight = () => {
      const measuredHeight = Math.round(viewport?.height ?? window.innerHeight);
      if (nativeImeInset <= 0 && measuredHeight > 0) {
        fullViewportHeight = Math.max(fullViewportHeight, measuredHeight);
      }
      const imeAdjustedHeight = nativeImeInset > 0
        ? fullViewportHeight - nativeImeInset
        : measuredHeight;
      // If visualViewport already shrank for adjustResize, prefer that smaller
      // value. Otherwise subtract the native IME inset from the last full height.
      const height = Math.round(nativeImeInset > 0
        ? Math.min(measuredHeight, imeAdjustedHeight)
        : measuredHeight);
      if (height > 0) {
        document.documentElement.style.setProperty('--droidpy-viewport-height', `${height}px`);
      }
    };
    const handleNativeImeInsets = (event: Event) => {
      const detail = (event as CustomEvent<{ bottom?: number; phase?: string; visible?: boolean }>).detail;
      nativeImeInset = Math.max(0, Number(detail?.bottom) || 0);
      document.documentElement.style.setProperty('--droidpy-ime-inset', `${nativeImeInset}px`);
      // The native phone dock is covered by the Android keyboard. Do not keep
      // reserving its 58dp overlay height while the IME is visible.
      document.documentElement.classList.toggle('droidpy-ime-visible', nativeImeInset > 0);
      syncVisibleViewportHeight();
      if (detail?.phase === 'settled') {
        const root = document.documentElement;
        root.classList.remove('droidpy-ime-open-settled', 'droidpy-ime-close-settled');
        // Restart the short settle animation only after the native resize ends.
        void root.offsetHeight;
        root.classList.add(nativeImeInset > 0 ? 'droidpy-ime-open-settled' : 'droidpy-ime-close-settled');
      }
    };
    const clearImeSettle = (event: AnimationEvent) => {
      if (!(event.target instanceof Element) || !event.target.matches('.terminal-console-surface')) return;
      document.documentElement.classList.remove('droidpy-ime-open-settled', 'droidpy-ime-close-settled');
    };

    syncVisibleViewportHeight();
    window.addEventListener('resize', syncVisibleViewportHeight);
    viewport?.addEventListener('resize', syncVisibleViewportHeight);
    viewport?.addEventListener('scroll', syncVisibleViewportHeight);
    window.addEventListener('droidpy-native-ime-insets', handleNativeImeInsets);
    document.addEventListener('animationend', clearImeSettle);

    return () => {
      window.removeEventListener('resize', syncVisibleViewportHeight);
      viewport?.removeEventListener('resize', syncVisibleViewportHeight);
      viewport?.removeEventListener('scroll', syncVisibleViewportHeight);
      window.removeEventListener('droidpy-native-ime-insets', handleNativeImeInsets);
      document.removeEventListener('animationend', clearImeSettle);
      document.documentElement.classList.remove('droidpy-ime-visible', 'droidpy-ime-open-settled', 'droidpy-ime-close-settled');
      document.documentElement.style.removeProperty('--droidpy-ime-inset');
      document.documentElement.style.removeProperty('--droidpy-viewport-height');
    };
  }, []);
  const [files, setFiles] = useState<PythonFile[]>(() => {
    const nativeSnap = getInitialNativeSnapshot();
    if (nativeSnap?.files && Array.isArray(nativeSnap.files) && nativeSnap.files.length > 0) {
      return upgradeLegacyDefaultFiles(nativeSnap.files);
    }
    try {
      const saved = localStorage.getItem(STORAGE_FILES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as PythonFile[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return upgradeLegacyDefaultFiles(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_FILES;
  });

  const [activeFileId, setActiveFileId] = useState<string>(() => {
    const nativeSnap = getInitialNativeSnapshot();
    if (nativeSnap?.activeFileId && files.some((f) => f.id === nativeSnap.activeFileId)) {
      return nativeSnap.activeFileId;
    }
    try {
      const saved = localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
      if (saved && files.some((f) => f.id === saved)) return saved;
    } catch {
      // ignore
    }
    return files[0]?.id ?? DEFAULT_FILES[0].id;
  });

  const [editorHistoryIds, setEditorHistoryIds] = useState<string[]>(() => {
    const nativeSnap = getInitialNativeSnapshot();
    const validIds = new Set(files.map((file) => file.id));
    const nativeHistory = nativeSnap?.editorHistoryIds;
    if (Array.isArray(nativeHistory)) {
      const restored = nativeHistory.filter((id): id is string => typeof id === 'string' && validIds.has(id));
      if (restored.length > 0) return restored;
    }
    try {
      const saved = localStorage.getItem(STORAGE_EDITOR_HISTORY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as unknown;
        if (Array.isArray(parsed)) {
          const restored = parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id));
          if (restored.length > 0) return restored;
        }
      }
    } catch {
      // Ignore invalid history data and keep the active file.
    }
    return activeFileId ? [activeFileId] : [];
  });

  const [settings, setSettings] = useState<EditorSettings>(() => {
    const nativeSnap = getInitialNativeSnapshot();
    if (nativeSnap?.settings) {
      return { ...DEFAULT_SETTINGS, ...nativeSnap.settings };
    }
    try {
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (saved) {
        return { ...DEFAULT_SETTINGS, ...(JSON.parse(saved) as Partial<EditorSettings>) };
      }
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  // Back navigation follows the active information architecture, not the hardware class.
  // Tablet portrait deliberately uses the phone workspace and must share its Back stack.
  const isPhoneLayoutRef = useRef(isPhoneLayout);
  isPhoneLayoutRef.current = isPhoneLayout;
  const [mobileTab, setMobileTab] = useState<MobileTab>('editor');
  const mobileTabRef = useRef<MobileTab>(mobileTab);
  mobileTabRef.current = mobileTab;
  // Preserve the user's workspace navigation path so Android Back returns through
  // the visited bottom destinations before it can offer to exit the app.
  const mobileTabHistoryRef = useRef<MobileTab[]>([]);
  const lastTrackedMobileTabRef = useRef<MobileTab>(mobileTab);
  const suppressMobileTabHistoryRef = useRef(false);
  useEffect(() => {
    const previous = lastTrackedMobileTabRef.current;
    if (previous !== mobileTab) {
      if (suppressMobileTabHistoryRef.current) {
        suppressMobileTabHistoryRef.current = false;
      } else {
        mobileTabHistoryRef.current.push(previous);
        if (mobileTabHistoryRef.current.length > 12) mobileTabHistoryRef.current.shift();
      }
      lastTrackedMobileTabRef.current = mobileTab;
    }
  }, [mobileTab]);
  const packageReturnTabRef = useRef<MobileTab>('editor');
  const [settingsWorkspaceOpen, setSettingsWorkspaceOpen] = useState(false);
  // Session-only location: it naturally resets to DroidPy after a full app restart.
  const [storageBrowserPath, setStorageBrowserPath] = useState('DroidPy');
  const [scriptExamplesVisible, setScriptExamplesVisible] = useState(false);
  const [settingsWorkspaceSection, setSettingsWorkspaceSection] = useState<SettingsWorkspaceSection>('termux');
  const navigatePhoneWorkspace = useCallback((destination: 'editor' | 'terminal' | 'files' | 'browser') => {
    setSettingsWorkspaceOpen(false);
    setScriptExamplesVisible(false);
    setMobileTab(destination === 'terminal' ? 'console' : destination);
  }, []);
  const tabletWorkspace = useTabletWorkspace();
  const tabletSplit = tabletWorkspace.split;
  const tabletPaneTab = tabletWorkspace.activePane;
  const setTabletPaneTab = tabletWorkspace.setActivePane;
  const previousTabletLandscapeRef = useRef(isLandscape);
  useEffect(() => {
    if (deviceClass === 'tablet' && previousTabletLandscapeRef.current !== isLandscape) {
      if (isLandscape) {
        const nextPane = mobileTab === 'console' ? 'terminal' : mobileTab === 'files' || mobileTab === 'browser' ? mobileTab : 'editor';
        setTabletPaneTab(nextPane);
      } else {
        setMobileTab(tabletPaneTab === 'terminal' ? 'console' : tabletPaneTab);
      }
    }
    previousTabletLandscapeRef.current = isLandscape;
  }, [deviceClass, isLandscape, mobileTab, tabletPaneTab, setTabletPaneTab]);
  const [crawlerSession, setCrawlerSession] = useState<CrawlerSessionData>(() => {
    const mergeSavedCrawlerSession = (saved: Partial<CrawlerSessionData>): CrawlerSessionData => {
      const merged = { ...DEFAULT_CRAWLER_SESSION, ...saved };
      // Migrate the former built-in demo address, but never overwrite a user-selected URL.
      if (
        !merged.url?.trim() ||
        /^https:\/\/quotes\.toscrape\.com\/?$/i.test(merged.url.trim())
      ) {
        merged.url = DEFAULT_CRAWLER_SESSION.url;
      }
      return merged;
    };
    const nativeSnap = getInitialNativeSnapshot();
    if (nativeSnap?.crawlerSession) {
      return mergeSavedCrawlerSession(nativeSnap.crawlerSession);
    }
    try {
      const saved = localStorage.getItem(STORAGE_CRAWLER_SESSION_KEY);
      if (saved) {
        return mergeSavedCrawlerSession(JSON.parse(saved) as Partial<CrawlerSessionData>);
      }
    } catch {
      // ignore
    }
    return DEFAULT_CRAWLER_SESSION;
  });
  const [sandboxPackages, setSandboxPackages] = useState<string[]>(() => {
    const nativeSnap = getInitialNativeSnapshot();
    if (nativeSnap?.sandboxPackages && Array.isArray(nativeSnap.sandboxPackages)) {
      return nativeSnap.sandboxPackages.filter((p): p is string => typeof p === 'string');
    }
    try {
      const saved = localStorage.getItem(STORAGE_PY_PKGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((p): p is string => typeof p === 'string');
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [pyodideStatus, setPyodideStatus] = useState<PyodideStatus>('idle');
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);
  const [entries, setEntries] = useState<TerminalEntry[]>([]);
  const [installedPackages, setInstalledPackages] = useState<InstalledPackage[]>([]);
  const [activePyodidePackage, setActivePyodidePackage] = useState<string | null>(null);
  // Synchronous guard serializes all Pyodide package mutations across rapid taps and drawer remounts.
  const pyodidePackageOperationLockRef = useRef(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [pendingInputPrompt, setPendingInputPrompt] = useState<string | null>(null);
  // Keep stdin mounted for the full interactive input() session.
  const [inputSessionActive, setInputSessionActive] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [appUpdateResult, setAppUpdateResult] = useState<AppUpdateCheckResult | null>(null);
  const [checkingAppUpdate, setCheckingAppUpdate] = useState(false);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [githubRepo, setGithubRepo] = useState<string>(() => getSavedGithubRepo());
  const [outdatedPyPackages, setOutdatedPyPackages] = useState<OutdatedPackageInfo[]>([]);
  const [checkingOutdatedPkgs, setCheckingOutdatedPkgs] = useState(false);
  const [upgradingPyPackages, setUpgradingPyPackages] = useState(false);
  const [outdatedTermuxPips, setOutdatedTermuxPips] = useState<TermuxOutdatedPipItem[]>([]);
  const [checkingTermuxOutdated, setCheckingTermuxOutdated] = useState(false);
  const [upgradingTermux, setUpgradingTermux] = useState(false);
  const [linkedDirHandle, setLinkedDirHandle] = useState<DirectoryHandleLike | null>(null);
  const [executionEngine, setExecutionEngine] = useState<ExecutionEngine>(() => {
    const nativeSnap = getInitialNativeSnapshot();
    const sandboxEnabled = Boolean(settings.enableSandboxAddon);
    if (nativeSnap?.executionEngine === 'termux') return 'termux';
    if (nativeSnap?.executionEngine === 'pyodide') {
      return sandboxEnabled ? 'pyodide' : 'termux';
    }
    try {
      const saved = localStorage.getItem(STORAGE_ENGINE_KEY);
      if (saved === 'termux') return 'termux';
      if (saved === 'pyodide') return sandboxEnabled ? 'pyodide' : 'termux';
    } catch {
      // ignore
    }
    return 'termux';
  });
  const [termuxConfig, setTermuxConfig] = useState<TermuxConfig>(() => {
    const nativeSnap = getInitialNativeSnapshot();
    let savedConfig: Partial<TermuxConfig> = nativeSnap?.termuxConfig ?? {};
    if (!nativeSnap?.termuxConfig) {
      try {
        const saved = localStorage.getItem(STORAGE_TERMUX_CFG_KEY);
        if (saved) savedConfig = JSON.parse(saved) as Partial<TermuxConfig>;
      } catch {
        // Ignore malformed local preferences; generate a fresh token below.
      }
    }

    let nativeToken = '';
    let nativeEndpoint = '';
    try {
      nativeToken = window.DroidPyNative?.getBridgeToken?.() ?? '';
      nativeEndpoint = window.DroidPyNative?.getBridgeEndpoint?.() ?? '';
    } catch {
      // Older native builds may not expose per-install Bridge settings yet.
    }
    const token = isSecureBridgeToken(nativeToken)
      ? nativeToken
      : isSecureBridgeToken(savedConfig.token)
      ? savedConfig.token
      : createSecureBridgeToken();

    return {
      ...DEFAULT_TERMUX_CONFIG,
      ...savedConfig,
      // Native APKs obtain their port from Android; web/PWA builds keep the default.
      endpointUrl: nativeEndpoint || savedConfig.endpointUrl || DEFAULT_TERMUX_CONFIG.endpointUrl,
      token,
    };
  });
  const [termuxConnectionState, setTermuxConnectionState] =
    useState<TermuxConnectionState>('disconnected');
  const [termuxError, setTermuxError] = useState<string | null>(null);
  const [termuxHealth, setTermuxHealth] = useState<TermuxHealthInfo | null>(null);
  const [termuxRunning, setTermuxRunning] = useState(false);
  const [termuxStopping, setTermuxStopping] = useState(false);
  const [termuxPauseBusy, setTermuxPauseBusy] = useState(false);
  const termuxStopLockRef = useRef(false);
  const termuxPauseToggleLockRef = useRef(false);
  const termuxStopRequestedRef = useRef(false);
  const termuxScriptCompletionRef = useRef<Promise<void> | null>(null);
  const termuxScriptCompletionResolveRef = useRef<(() => void) | null>(null);
  const [termuxActiveTask, setTermuxActiveTask] = useState<string | null>(null);
  const termuxScriptStartLockRef = useRef(false);
  // Synchronous guard prevents overlapping native Termux operations across drawer remounts.
  const termuxOperationLockRef = useRef(false);
  const [termuxPaused, setTermuxPaused] = useState(false);
  const [termuxScriptRunning, setTermuxScriptRunning] = useState(false);
  const [backupStatus, setBackupStatus] = useState<PackageBackupStatus | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [dismissedBackupBanner, setDismissedBackupBanner] = useState(false);
  const backupAlertedRef = useRef(false);
  const [cleaningProcesses, setCleaningProcesses] = useState(false);
  const [lastCleanupResult, setLastCleanupResult] = useState<ProcessCleanupResult | null>(null);
  const ansiStreamBuffersRef = useRef<Map<string, ReturnType<typeof createAnsiStreamBuffer>>>(
    new Map()
  );
  const pendingStreamChunksRef = useRef<Map<string, string>>(new Map());
  const streamRafRef = useRef<number | null>(null);

  const editorRef = useRef<CodeEditorHandle | null>(null);
  const filesRef = useRef(files);
  const editorHistoryIdsRef = useRef(editorHistoryIds);
  editorHistoryIdsRef.current = editorHistoryIds;
  filesRef.current = files;
  const activeFileIdRef = useRef(activeFileId);
  activeFileIdRef.current = activeFileId;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const executionEngineRef = useRef(executionEngine);
  executionEngineRef.current = executionEngine;
  const termuxConfigRef = useRef(termuxConfig);
  termuxConfigRef.current = termuxConfig;
  const crawlerSessionRef = useRef(crawlerSession);
  crawlerSessionRef.current = crawlerSession;
  const sandboxPackagesRef = useRef(sandboxPackages);
  sandboxPackagesRef.current = sandboxPackages;
  const pyodideStatusRef = useRef(pyodideStatus);
  pyodideStatusRef.current = pyodideStatus;
  const autoUpdatePyRanRef = useRef(false);
  const autoUpdateTermuxRanRef = useRef(false);
  const startupAutoUpdateEnabledRef = useRef(Boolean(settings.autoUpdatePackages));
  const appLaunchedAtRef = useRef(Date.now());
  const overlayStateRef = useRef({
    showHelpModal,
    showLogsModal,
    showUpdateModal,
    scriptExamplesVisible,
    settingsWorkspaceOpen,
  });
  overlayStateRef.current = {
    showHelpModal,
    showLogsModal,
    showUpdateModal,
    scriptExamplesVisible,
    settingsWorkspaceOpen,
  };

  // Transitional state mirror: native Kotlin now receives every workspace
  // destination/profile transition. React remains the rendered UI owner for now.
  useEffect(() => {
    const profile = deviceClass === 'tablet'
      ? (isLandscape ? 'TABLET_LANDSCAPE' : 'TABLET_PORTRAIT')
      : 'PHONE_SINGLE';
    const phoneDestination = mobileTab === 'console' ? 'TERMINAL'
      : mobileTab === 'packages' ? 'EDITOR' : mobileTab.toUpperCase();
    const tabletDestination = tabletPaneTab.toUpperCase();
    const overlay = showUpdateModal ? 'UPDATE'
      : showLogsModal ? 'LOGS'
      : showHelpModal ? 'HELP'
      : scriptExamplesVisible ? 'SCRIPT_EXAMPLES'
      : settingsWorkspaceOpen || mobileTab === 'packages' ? 'SETTINGS' : 'NONE';
    try {
      window.DroidPyNative?.syncWorkspaceNavigation?.(
        profile, phoneDestination, tabletDestination, overlay, tabletSplit
      );
    } catch {
      // The browser/PWA build has no native bridge; React remains functional.
    }
  }, [deviceClass, isLandscape, mobileTab, tabletPaneTab, tabletSplit,
    showUpdateModal, showLogsModal, showHelpModal, scriptExamplesVisible, settingsWorkspaceOpen]);
  const inputResolverRef = useRef<{
    resolve: (val: string) => void;
    reject: (err: Error) => void;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const isOnline = useOnlineStatus();

  useEffect(() => {
    const isNativeApp = Boolean(window.DroidPyNative?.isNativeApp?.());
    if (!isNativeApp) {
      registerSW({ immediate: true });
    }
    const alreadyLogged = startupBootLoggedInModule;
    if (!alreadyLogged) {
      startupBootLoggedInModule = true;
      // Start each fresh app session with a clean log buffer; the previous
      // session is flushed on shutdown and removed here before the new boot entry.
      clearAppLogs();
      appLog(
        'lifecycle',
        `DroidPy started (layout=${deviceClass}, engine=${executionEngineRef.current}, files=${filesRef.current.length}, sandboxPkgs=${sandboxPackagesRef.current.length})`
      );
    }
    const onWinErr = (ev: ErrorEvent) => {
      appLog('lifecycle', `Uncaught error: ${ev.message}`, {
        level: 'error',
        detail: ev.filename ? `${ev.filename}:${ev.lineno}:${ev.colno}` : undefined,
      });
    };
    const onUnhandled = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason;
      const msg = reason instanceof Error ? reason.message : String(reason ?? 'Unknown rejection');
      const stack = reason instanceof Error ? reason.stack : undefined;
      appLog('lifecycle', `Unhandled rejection: ${msg || 'Unknown error'}`, {
        level: 'error',
        detail: stack,
      });
    };
    window.addEventListener('error', onWinErr);
    window.addEventListener('unhandledrejection', onUnhandled);
    return () => {
      window.removeEventListener('error', onWinErr);
      window.removeEventListener('unhandledrejection', onUnhandled);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(files));
    } catch {
      // ignore quota error
    }
  }, [files]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_ID_KEY, activeFileId);
    } catch {
      // ignore
    }
  }, [activeFileId]);

  useEffect(() => {
    if (!activeFileId) return;
    setEditorHistoryIds((previous) => [...previous.filter((id) => id !== activeFileId), activeFileId]);
  }, [activeFileId]);

  useEffect(() => {
    const validIds = new Set(files.map((file) => file.id));
    const history = editorHistoryIds.filter((id) => validIds.has(id));
    try {
      localStorage.setItem(STORAGE_EDITOR_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore storage errors
    }
  }, [editorHistoryIds, files]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
    const meta = getThemeMeta(settings.theme);
    const root = document.documentElement;
    root.dataset.theme = meta.id;
    const langMeta = LOCALE_OPTIONS.find((item) => item.id === settings.locale);
    if (langMeta) {
      root.lang = langMeta.htmlLang;
    }
    if (meta.isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.classList.toggle('has-3d-bg', settings.enable3dBg !== false);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', meta.themeColorMeta);
    }
    window.DroidPyNative?.setSystemBarAppearance?.(meta.isDark);
  }, [settings]);

  useEffect(() => {
    if (!settings.enableSandboxAddon && executionEngine === 'pyodide') {
      setExecutionEngine('termux');
    }
  }, [settings.enableSandboxAddon, executionEngine]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ENGINE_KEY, executionEngine);
    } catch {
      // ignore
    }
  }, [executionEngine]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TERMUX_CFG_KEY, JSON.stringify(termuxConfig));
    } catch {
      // ignore
    }
  }, [termuxConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CRAWLER_SESSION_KEY, JSON.stringify(crawlerSession));
    } catch {
      // ignore
    }
  }, [crawlerSession]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PY_PKGS_KEY, JSON.stringify(sandboxPackages));
    } catch {
      // ignore
    }
  }, [sandboxPackages]);

  const createWorkspaceSnapshotJson = useCallback(() => {
    const snapshotFiles = filesRef.current;
    const validIds = new Set(snapshotFiles.map((file) => file.id));
    const requestedActiveId = activeFileIdRef.current;
    const snapshotActiveId = validIds.has(requestedActiveId)
      ? requestedActiveId
      : snapshotFiles[0]?.id ?? '';
    const snapshotHistory = [...new Set(
      editorHistoryIdsRef.current.filter((id) => validIds.has(id))
    )];
    if (snapshotActiveId && !snapshotHistory.includes(snapshotActiveId)) {
      snapshotHistory.push(snapshotActiveId);
    }
    return JSON.stringify({
      files: snapshotFiles,
      activeFileId: snapshotActiveId,
      editorHistoryIds: snapshotHistory,
      settings: settingsRef.current,
      executionEngine: executionEngineRef.current,
      termuxConfig: termuxConfigRef.current,
      crawlerSession: crawlerSessionRef.current,
      sandboxPackages: sandboxPackagesRef.current,
    });
  }, []);

  const flushNativeStateNow = useCallback(() => {
    try {
      const snapshot = createWorkspaceSnapshotJson();
      // Native Compose receives the live in-memory workspace independently
      // of the delayed disk snapshot. React/localStorage remains the owner.
      window.DroidPyNative?.syncNativeWorkspaceSnapshot?.(snapshot);
      const persisted = window.DroidPyNative?.writePersistedState?.(snapshot);
      if (persisted === false) {
        appLog('storage', 'Android workspace snapshot was not durably saved', { level: 'error' });
      }
    } catch {
      // ignore bridge errors
    }
  }, [createWorkspaceSnapshotJson]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      flushNativeStateNow();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    files,
    activeFileId,
    settings,
    executionEngine,
    termuxConfig,
    crawlerSession,
    sandboxPackages,
    editorHistoryIds,
    flushNativeStateNow,
  ]);

  useEffect(() => {
    window.__droidpyHandleBack = () => {
      // Search is the topmost transient editor surface: close it before
      // navigating tabs or dismissing the underlying workspace.
      if (window.__droidpyCloseSearch?.()) return true;

      const ov = overlayStateRef.current;
      if (ov.settingsWorkspaceOpen && window.__droidpySettingsBack?.()) return true;

      // Kotlin owns the workspace Back stack. React only applies the returned
      // transition to its still-legacy rendered surfaces during migration.
      try {
        const raw = window.DroidPyNative?.handleWorkspaceBack?.();
        if (raw) {
          const nativeBack = JSON.parse(raw) as {
            disposition?: string;
            profile?: string;
            phoneDestination?: string;
            tabletDestination?: string;
          };
          if (nativeBack.disposition === 'CLOSE_OVERLAY') {
            if (ov.showUpdateModal) setShowUpdateModal(false);
            else if (ov.showLogsModal) setShowLogsModal(false);
            else if (ov.showHelpModal) setShowHelpModal(false);
            else if (ov.scriptExamplesVisible) setScriptExamplesVisible(false);
            else if (ov.settingsWorkspaceOpen || mobileTabRef.current === 'packages') {
              setSettingsWorkspaceOpen(false);
              if (mobileTabRef.current === 'packages') setMobileTab(packageReturnTabRef.current);
            }
            return true;
          }
          if (nativeBack.disposition === 'POP_PHONE_HISTORY' ||
              nativeBack.disposition === 'RETURN_TO_EDITOR') {
            if (nativeBack.profile === 'TABLET_LANDSCAPE') {
              const destination = nativeBack.tabletDestination;
              const nextPane = destination === 'TERMINAL' ? 'terminal'
                : destination === 'FILES' ? 'files'
                : destination === 'BROWSER' ? 'browser' : 'editor';
              setTabletPaneTab(nextPane);
              if (nativeBack.disposition === 'RETURN_TO_EDITOR') {
                tabletWorkspace.restoreWorkspaceAfterNavigation();
              }
            } else {
              const destination = nativeBack.phoneDestination;
              const nextTab: MobileTab = destination === 'TERMINAL' ? 'console'
                : destination === 'FILES' ? 'files'
                : destination === 'BROWSER' ? 'browser' : 'editor';
              suppressMobileTabHistoryRef.current = true;
              setMobileTab(nextTab);
            }
            return true;
          }
          if (nativeBack.disposition === 'NOT_HANDLED') return false;
        }
      } catch {
        // Browser/PWA and older bridge versions retain the compatibility path.
      }

      // Compatibility fallback for PWA builds and older native APKs.
      if (ov.showUpdateModal) { setShowUpdateModal(false); return true; }
      if (ov.showLogsModal) { setShowLogsModal(false); return true; }
      if (ov.showHelpModal) { setShowHelpModal(false); return true; }
      if (ov.scriptExamplesVisible) { setScriptExamplesVisible(false); return true; }
      if (ov.settingsWorkspaceOpen) {
        setSettingsWorkspaceOpen(false);
        if (mobileTabRef.current === 'packages') setMobileTab(packageReturnTabRef.current);
        return true;
      }
      if (isPhoneLayoutRef.current && mobileTabRef.current !== 'editor') {
        mobileTabHistoryRef.current = [];
        suppressMobileTabHistoryRef.current = true;
        setMobileTab('editor');
        return true;
      }
      return false;
    };
    return () => {
      delete window.__droidpyHandleBack;
    };
  }, []);

  useEffect(() => {
    const onPauseOrHide = () => {
      if (document.visibilityState === 'hidden') {
        flushNativeStateNow();
      }
    };
    window.addEventListener('pagehide', flushNativeStateNow);
    window.addEventListener('beforeunload', flushNativeStateNow);
    window.addEventListener('droidpy-flush-state', flushNativeStateNow);
    document.addEventListener('visibilitychange', onPauseOrHide);
    return () => {
      window.removeEventListener('pagehide', flushNativeStateNow);
      window.removeEventListener('beforeunload', flushNativeStateNow);
      window.removeEventListener('droidpy-flush-state', flushNativeStateNow);
      document.removeEventListener('visibilitychange', onPauseOrHide);
    };
  }, [flushNativeStateNow]);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) ?? files[0],
    [files, activeFileId]
  );

  const projectFiles = useMemo(() => {
    const historyIds = new Set(editorHistoryIds);
    historyIds.add(activeFileId);
    const byId = new Map(files.map((file) => [file.id, file]));
    return [...editorHistoryIds].reverse().map((id) => byId.get(id)).filter((file): file is PythonFile => Boolean(file && historyIds.has(file.id)));
  }, [files, editorHistoryIds, activeFileId]);

  useEffect(() => {
    setCursorPos({ line: 1, col: 1 });
  }, [activeFile?.id]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) =>
      translate(settings.locale, key, vars),
    [settings.locale]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2600);
  }, []);

  const appendEntry = useCallback(
    (type: TerminalEntry['type'], content: string, imageDataUrl?: string) => {
      const cappedContent =
        content.length > MAX_TERMINAL_ENTRY_CHARS
          ? content.slice(-MAX_TERMINAL_ENTRY_CHARS)
          : content;
      setEntries((prev) => {
        const next = [
          ...prev,
          {
            id: makeId(),
            type,
            content: cappedContent,
            timestamp: formatTime(),
            imageDataUrl,
          },
        ];
        return next.length > MAX_TERMINAL_ENTRIES
          ? next.slice(-MAX_TERMINAL_ENTRIES)
          : next;
      });
    },
    []
  );

  const commitPendingStreamChunks = useCallback(() => {
    streamRafRef.current = null;
    const pending = pendingStreamChunksRef.current;
    if (pending.size === 0) return;
    const batch = Array.from(pending.entries());
    pending.clear();
    setEntries((prev) => {
      let next = prev;
      let cloned = false;
      for (const [streamId, text] of batch) {
        if (!text) continue;
        const idx = next.findIndex((e) => e.id === streamId);
        if (idx === -1) {
          if (!cloned) {
            next = [...prev];
            cloned = true;
          }
          next.push({
            id: streamId,
            type: 'stdout',
            content: mergeTerminalChunk('', text),
            timestamp: formatTime(),
          });
        } else {
          if (!cloned) {
            next = [...prev];
            cloned = true;
          }
          next[idx] = {
            ...next[idx],
            content: mergeTerminalChunk(next[idx].content, text),
          };
        }
      }
      if (!cloned) return prev;
      return next.length > MAX_TERMINAL_ENTRIES
        ? next.slice(-MAX_TERMINAL_ENTRIES)
        : next;
    });
  }, []);

  const appendStreamChunk = useCallback(
    (streamId: string, chunk: string) => {
      let buf = ansiStreamBuffersRef.current.get(streamId);
      if (!buf) {
        buf = createAnsiStreamBuffer();
        ansiStreamBuffersRef.current.set(streamId, buf);
      }
      const processed = buf.push(chunk);
      if (!processed) return;
      const prevPending = pendingStreamChunksRef.current.get(streamId) ?? '';
      const combined = prevPending + processed;
      pendingStreamChunksRef.current.set(
        streamId,
        combined.length > MAX_TERMINAL_ENTRY_CHARS
          ? combined.slice(-MAX_TERMINAL_ENTRY_CHARS)
          : combined
      );
      if (streamRafRef.current === null) {
        streamRafRef.current = window.requestAnimationFrame(commitPendingStreamChunks);
      }
    },
    [commitPendingStreamChunks]
  );

  const flushStreamChunk = useCallback(
    (streamId: string) => {
      const buf = ansiStreamBuffersRef.current.get(streamId);
      const rem = buf ? buf.flush() : '';
      ansiStreamBuffersRef.current.delete(streamId);
      const queued = pendingStreamChunksRef.current.get(streamId) ?? '';
      pendingStreamChunksRef.current.delete(streamId);
      const combined = queued + rem;
      if (!combined) return;
      setEntries((prev) => {
        const idx = prev.findIndex((e) => e.id === streamId);
        if (idx === -1) {
          const next = [
            ...prev,
            {
              id: streamId,
              type: 'stdout' as const,
              content: mergeTerminalChunk('', combined),
              timestamp: formatTime(),
            },
          ];
          return next.length > MAX_TERMINAL_ENTRIES
            ? next.slice(-MAX_TERMINAL_ENTRIES)
            : next;
        }
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          content: mergeTerminalChunk(next[idx].content, combined),
        };
        return next;
      });
    },
    []
  );

  const handleClearTerminal = useCallback(() => {
    if (streamRafRef.current !== null) {
      window.cancelAnimationFrame(streamRafRef.current);
      streamRafRef.current = null;
    }
    pendingStreamChunksRef.current.clear();
    ansiStreamBuffersRef.current.clear();
    setEntries([]);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRafRef.current !== null) {
        window.cancelAnimationFrame(streamRafRef.current);
        streamRafRef.current = null;
      }
    };
  }, []);

  const callbacksRef = useRef<RuntimeCallbacks>({
    onStdout: (text) => appendEntry('stdout', text),
    onStderr: (text) => appendEntry('stderr', text),
    onSystem: (text) => appendEntry('system', text),
    onPlot: (dataUrl) => appendEntry('plot', t('log_plot_output'), dataUrl),
    onToast: (msg) => showToast(msg),
    onInputRequest: (promptText) =>
      new Promise<string>((resolve, reject) => {
        setInputSessionActive(true);
        setPendingInputPrompt(promptText);
        inputResolverRef.current = { resolve, reject };
      }),
  });

  callbacksRef.current = {
    onStdout: (text) => appendEntry('stdout', text),
    onStderr: (text) => appendEntry('stderr', text),
    onSystem: (text) => appendEntry('system', text),
    onPlot: (dataUrl) => appendEntry('plot', t('log_plot_output'), dataUrl),
    onToast: (msg) => showToast(msg),
    onInputRequest: (promptText) =>
      new Promise<string>((resolve, reject) => {
        setInputSessionActive(true);
        setPendingInputPrompt(promptText);
        setMobileTab('console');
        inputResolverRef.current = { resolve, reject };
      }),
  };

  useEffect(() => {
    if (!settings.enableSandboxAddon || executionEngine === 'termux') return;
    if (pyodideStatusRef.current === 'ready' || pyodideStatusRef.current === 'loading') return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      setPyodideStatus('loading');
      try {
        await initPyodide(callbacksRef.current);
        if (cancelled) return;
        setPyodideStatus('ready');
        appLog('python', 'Pyodide WASM runtime initialized');

        const savedPkgs = sandboxPackagesRef.current;
        if (savedPkgs.length > 0) {
          pyodidePackageOperationLockRef.current = true;
          try {
            const currentList = await listPyPackages(callbacksRef.current);
            if (cancelled) return;
            setInstalledPackages(currentList);
            const installedNames = new Set(currentList.map((p) => p.name.toLowerCase()));
            const missing = savedPkgs.filter((p) => !installedNames.has(p.toLowerCase()));
            if (missing.length > 0) {
              appendEntry('system', translate(settingsRef.current.locale, 'pkg_restoring', { count: missing.length }));
              appLog('package', `Auto-restoring ${missing.length} sandbox package(s): ${missing.join(', ')}`);
              for (const pkg of missing) {
                if (cancelled) break;
                try {
                  const updated = await installPyPackage(pkg, callbacksRef.current);
                  if (!cancelled) setInstalledPackages(updated);
                } catch {
                  // ignore individual restore failures
                }
              }
            }
          } catch {
            // ignore restore list failures
          } finally {
            pyodidePackageOperationLockRef.current = false;
          }
        }
      } catch (err) {
        if (!cancelled) {
          const isNative = Boolean(window.DroidPyNative?.isNativeApp?.());
          if (isNative) {
            setPyodideStatus('idle');
            return;
          }
          const msg = err instanceof Error ? err.message : String(err);
          setPyodideStatus('error');
          appendEntry('stderr', msg);
          appLog('python', `Pyodide init failed: ${msg}`, { level: 'error' });
        }
      }
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [appendEntry, executionEngine, settings.enableSandboxAddon]);

  const handleLinkDirectory = useCallback(async () => {
    const isNativeApk = Boolean(termuxHealth?.embedded || window.DroidPyNative?.isNativeApp?.());
    if (isNativeApk) {
      const granted = Boolean(window.DroidPyNative?.hasStoragePermission?.());
      if (!granted && window.DroidPyNative?.requestStoragePermission) {
        window.DroidPyNative.requestStoragePermission();
        showToast(t('toast_dir_opening_sys'));
        return;
      }
      try {
        const status = await getSdcardStatus(termuxConfig);
        if (!status.granted && window.DroidPyNative?.requestStoragePermission) {
          window.DroidPyNative.requestStoragePermission();
          showToast(t('toast_dir_opening_sys'));
          return;
        }
        showToast(`${t('sd_status_ok')} (${status.rootPath})`);
      } catch {
        const root = window.DroidPyNative?.getInternalStoragePath?.() || '/storage/emulated/0';
        showToast(granted ? `${t('sd_status_ok')} (${root})` : t('toast_dir_opening_sys'));
        if (!granted) {
          window.DroidPyNative?.requestStoragePermission?.();
        }
      }
      return;
    }

    const importFromFallbackPicker = async () => {
      const picked = await pickDirectoryFilesViaInput();
      if (!picked) {
        showToast(t('toast_dir_cancelled'));
        return;
      }
      if (picked.files.length === 0) {
        showToast(t('toast_dir_no_py'));
        return;
      }
      // Merge directory imports by their full project-relative path, not basename.
      // A project may legitimately contain db/models files with repeated names.
      const next = [...filesRef.current];
      const importedIds = new Map<string, string>();
      for (const incoming of picked.files) {
        const relativePath = incoming.relativePath || incoming.name;
        const pathKey = relativePath.toLowerCase();
        const idx = next.findIndex(
          (file) => (file.relativePath || file.name).toLowerCase() === pathKey
        );
        if (idx === -1) {
          next.push(incoming);
          importedIds.set(pathKey, incoming.id);
        } else {
          const retained = {
            ...next[idx],
            name: incoming.name,
            relativePath,
            content: incoming.content,
            updatedAt: incoming.updatedAt,
          };
          next[idx] = retained;
          importedIds.set(pathKey, retained.id);
        }
      }
      filesRef.current = next;
      setFiles(next);
      const firstPy = picked.files.find((file) => file.name.toLowerCase().endsWith('.py')) ?? picked.files[0];
      if (firstPy) {
        const firstPath = (firstPy.relativePath || firstPy.name).toLowerCase();
        const firstId = importedIds.get(firstPath);
        if (firstId) setActiveFileId(firstId);
      }
      showToast(t('toast_dir_loaded', { name: picked.folderName, count: picked.files.length }));
    };

    try {
      if (supportsDirectoryAccess()) {
        const handle = await requestLinkedDirectory();
        if (handle) {
          setLinkedDirHandle(handle);
          showToast(t('toast_dir_linked', { name: handle.name }));
          return;
        }
      }
      await importFromFallbackPicker();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        showToast(t('toast_dir_cancelled'));
        return;
      }
      const msg = err instanceof Error ? err.message : '';
      if (
        err instanceof DOMException ||
        /security|frame|gesture|not allowed|unsupported|not a function/i.test(msg)
      ) {
        await importFromFallbackPicker();
        return;
      }
      showToast(msg || t('toast_dir_unsupported'));
    }
  }, [termuxHealth, termuxConfig, showToast, t]);

  const handleImportFromDirectory = useCallback(async () => {
    if (!linkedDirHandle) return;
    try {
      const imported = await readPythonFilesFromDirectory(linkedDirHandle);
      if (imported.length === 0) {
        showToast(t('toast_dir_no_py'));
        return;
      }
      filesRef.current = imported;
      setFiles(imported);
      setActiveFileId(imported[0].id);
      const nextHistory = [imported[0].id];
      editorHistoryIdsRef.current = nextHistory;
      setEditorHistoryIds(nextHistory);
      showToast(t('toast_dir_loaded', { name: linkedDirHandle.name, count: imported.length }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toast_dir_unsupported'));
    }
  }, [linkedDirHandle, showToast, t]);

  const handleSaveToDirectory = useCallback(async () => {
    if (!linkedDirHandle) return;
    try {
      const count = await writeFilesToDirectory(linkedDirHandle, files);
      showToast(t('toast_dir_written', { count, name: linkedDirHandle.name }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toast_dir_unsupported'));
    }
  }, [linkedDirHandle, files, showToast, t]);

  const handleUpdateTermuxConfig = useCallback((patch: Partial<TermuxConfig>) => {
    setTermuxConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const refreshBackupStatus = useCallback(async (cfg?: TermuxConfig) => {
    try {
      const st = await getBackupStatus(cfg ?? termuxConfigRef.current);
      if (st) {
        setBackupStatus(st);
        const missingCount =
          (st.missingPipPackages?.length ?? 0) + (st.missingPkgPackages?.length ?? 0);
        if (st.hasBackup && missingCount > 0) {
          if (!backupAlertedRef.current) {
            backupAlertedRef.current = true;
            setDismissedBackupBanner(false);
            const list = [...(st.missingPkgPackages ?? []), ...(st.missingPipPackages ?? [])];
            appLog('package', `Detected ${missingCount} missing backed-up package(s): ${list.join(', ')}`);
          }
        } else {
          backupAlertedRef.current = false;
        }
      }
    } catch {
      // ignore backup status probe error
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];
    const probe = async (): Promise<boolean> => {
      try {
        const health = await checkTermuxHealth(termuxConfig);
        if (cancelled) return true;
        setTermuxHealth(health);
        setTermuxConnectionState('connected');
        appLog(
          'bridge',
          `Termux bridge connected (${health.embedded ? 'embedded' : 'external'}, python=${health.hasPython}, pipPkgs=${health.installedPipPackages?.length ?? 0}, pkgPkgs=${health.installedPkgPackages?.length ?? 0})`
        );
        if (health.embedded) {
          setExecutionEngine('termux');
          showToast(t('toast_termux_auto_embedded'));
        }
        void refreshBackupStatus(termuxConfig);
        return true;
      } catch {
        // Silent probe on startup — keep retrying briefly in case APK bridge is still initializing
        return false;
      }
    };
    void (async () => {
      const ok = await probe();
      if (ok || cancelled) return;
      for (const delay of [1500, 4000]) {
        await new Promise<void>((resolve) => {
          const id = window.setTimeout(resolve, delay);
          timers.push(id);
        });
        if (cancelled) return;
        const retryOk = await probe();
        if (retryOk || cancelled) return;
      }
    })();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTestTermuxConnection = useCallback(async () => {
    setTermuxConnectionState('checking');
    setTermuxError(null);
    try {
      const health = await checkTermuxHealth(termuxConfig);
      setTermuxHealth(health);
      setTermuxConnectionState('connected');
      appLog('bridge', `Manual health check OK: ${health.pythonVersion}`, {
        detail: `embedded=${Boolean(health.embedded)}, hasPython=${health.hasPython}, pip=${(health.installedPipPackages ?? []).join(', ')}`,
      });
      void refreshBackupStatus(termuxConfig);
      showToast(t('toast_termux_connected', { ver: health.pythonVersion }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('toast_termux_disconnected');
      setTermuxError(msg);
      setTermuxConnectionState('error');
      appLog('bridge', `Manual health check failed: ${msg}`, { level: 'warn' });
      showToast(t('toast_termux_disconnected'));
    }
  }, [termuxConfig, refreshBackupStatus, showToast, t]);

  const syncFilesFromTermux = useCallback(
    async (showEmptyToast: boolean) => {
      try {
        const remoteFiles = await fetchTermuxWorkspaceFiles(termuxConfig);
        if (remoteFiles.length === 0) {
          if (showEmptyToast) showToast(t('toast_termux_no_new_files'));
          return;
        }
        let changedCount = 0;
        setFiles((prev) => {
          const next = [...prev];
          for (const rf of remoteFiles) {
            const idx = next.findIndex((f) => f.name === rf.name);
            if (idx === -1) {
              next.push(rf);
              changedCount++;
            } else if (next[idx].content !== rf.content) {
              next[idx] = { ...next[idx], content: rf.content, updatedAt: rf.updatedAt };
              changedCount++;
            }
          }
          return changedCount > 0 ? next : prev;
        });
        if (changedCount > 0) {
          showToast(t('toast_termux_files_synced', { count: changedCount }));
        } else if (showEmptyToast) {
          showToast(t('toast_termux_no_new_files'));
        }
      } catch {
        if (showEmptyToast) {
          showToast(t('toast_termux_disconnected'));
        }
      }
    },
    [termuxConfig, showToast, t]
  );

  const resolveRunnableEntry = useCallback((): PythonFile | null => {
    if (!activeFile) return null;
    if (activeFile.name.toLowerCase().endsWith('.py')) return activeFile;
    const fallback =
      files.find((f) => f.name.toLowerCase() === 'main.py') ??
      files.find((f) => f.name.toLowerCase().endsWith('.py'));
    if (!fallback) {
      showToast(t('toast_no_py_entry'));
      return null;
    }
    showToast(t('toast_run_entry_fallback', { name: fallback.name }));
    return fallback;
  }, [activeFile, files, showToast, t]);

  const focusOutputPane = useCallback(
    (pane: 'terminal' | 'browser' = 'terminal') => {
      tabletWorkspace.focusOutput(pane);
      setMobileTab(pane === 'browser' ? 'browser' : 'console');
    },
    [tabletWorkspace.focusOutput]
  );

  // Install only the Python runtime essentials on first actual use.
  // Optional libraries and native build toolchains remain opt-in.
  const ensureEmbeddedPythonEnvironment = useCallback(async (): Promise<boolean> => {
    let health = termuxHealth;
    if (!health || (health.embedded && health.hasPython === false)) {
      try {
        health = await checkTermuxHealth(termuxConfig);
        setTermuxHealth(health);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setTermuxError(message);
        appLog('termux', `Unable to verify Python before first use: ${message}`, { level: 'error' });
        appendEntry('stderr', message);
        showToast(t('toast_termux_disconnected'));
        return false;
      }
    }
    if (health?.embedded && health.hasStoragePermission === false) {
      window.DroidPyNative?.requestStoragePermission?.();
      showToast(t('toast_dir_opening_sys'));
      appLog('termux', 'Python first-use setup paused: storage permission is not granted yet', { level: 'warn' });
      return false;
    }
    if (!health?.embedded || health.hasPython !== false) return true;

    if (termuxStopRequestedRef.current) return false;
    const command = 'pkg update -y && pkg install -y python python-pip && mkdir -p "$PREFIX/var/lib/droidpy" && touch "$PREFIX/var/lib/droidpy/python-initialized"';
    const streamId = makeId();
    let bootstrapOutputTail = '';
    const bootstrapAnsiBuffer = createAnsiStreamBuffer();
    appLog('termux', 'First-use Python bootstrap started (python, python-pip only)');
    appendEntry('system', t('log_termux_init', { cmd: command }));
    try {
      const result = await streamShellInTermux(termuxConfig, command, {
        onChunk: (chunk) => {
          appendStreamChunk(streamId, chunk);
          const clean = stripAnsi(bootstrapAnsiBuffer.push(chunk));
          if (clean) bootstrapOutputTail = (bootstrapOutputTail + clean).slice(-1800);
        },
      });
      const remainder = stripAnsi(bootstrapAnsiBuffer.flush());
      if (remainder) bootstrapOutputTail = (bootstrapOutputTail + remainder).slice(-1800);
      flushStreamChunk(streamId);
      setTermuxConnectionState('connected');
      setLastDurationMs(result.durationMs);
      if (result.exitCode === -1 && termuxStopRequestedRef.current) return false;
      if (result.exitCode !== 0) {
        const detail = bootstrapOutputTail.trim() || '首次安裝未提供錯誤輸出';
        appendEntry('stderr', t('log_termux_exit', { code: result.exitCode }));
        appendEntry('stderr', detail);
        appLog('termux', `First-use Python bootstrap failed (exit=${result.exitCode})`, { level: 'error', detail });
        showToast(t('toast_termux_init_err', { code: result.exitCode }));
        return false;
      }
      const verified = await checkTermuxHealth(termuxConfig);
      setTermuxHealth(verified);
      if (verified.embedded && verified.hasPython === false) {
        appendEntry('stderr', t('tmx_need_init_hint'));
        appLog('termux', 'First-use Python bootstrap completed but Python is still unavailable', { level: 'error' });
        showToast(t('tmx_need_init_hint'));
        return false;
      }
      appLog('termux', 'First-use Python bootstrap completed');
      showToast(t('toast_termux_init_ok'));
      return true;
    } catch (err) {
      flushStreamChunk(streamId);
      const message = err instanceof Error ? err.message : String(err);
      setTermuxError(message);
      appendEntry('stderr', message);
      appLog('termux', `First-use Python bootstrap exception: ${message}`, { level: 'error' });
      showToast(t('toast_termux_install_fail'));
      return false;
    }
  }, [termuxHealth, termuxConfig, appendEntry, appendStreamChunk, flushStreamChunk, showToast, t]);

  const handleRunInTermux = useCallback(async () => {
    if (termuxRunning || termuxOperationLockRef.current || termuxScriptStartLockRef.current) {
      showToast(t('cta_running'));
      return;
    }
    const entryFile = resolveRunnableEntry();
    if (!entryFile) return;
    // React state updates are asynchronous; lock synchronously to ignore rapid double taps.
    termuxScriptStartLockRef.current = true;
    termuxStopRequestedRef.current = false;
    const scriptCompletion = new Promise<void>((resolve) => {
      termuxScriptCompletionResolveRef.current = resolve;
    });
    termuxScriptCompletionRef.current = scriptCompletion;
    focusOutputPane('terminal');
    setTermuxPaused(false);
    setTermuxScriptRunning(false);
    setTermuxRunning(true);
    setTermuxActiveTask(`run:${entryFile.name}`);
    setRunStartedAt(Date.now());
    setTermuxError(null);

    const streamId = makeId();

    try {
      if (termuxStopRequestedRef.current) return;
      const pythonReady = await ensureEmbeddedPythonEnvironment();
      if (!pythonReady || termuxStopRequestedRef.current) return;

      appendEntry('system', t('log_termux_run', { name: entryFile.name }));
      appLog('termux', `Run script in Termux: ${entryFile.name}`);
      let hasOutput = false;
      let outputTail = '';
      const outputTailAnsiBuf = createAnsiStreamBuffer();

      if (entryFile.externalPath) {
        const sourcePath = entryFile.externalPath.replace(/\\/g, '/').replace(/^\/+/, '');
        if (sourcePath.startsWith('DroidPy/')) {
          await writeSdcardFile(termuxConfig, sourcePath, entryFile.content);
          appendEntry('system', `已將 ${entryFile.name} 儲存回 DroidPy 資料夾`);
        } else {
          // Shared-storage writes are intentionally restricted to /DroidPy.
          // Stage external projects elsewhere into Termux without attempting a forbidden write.
          appLog('storage', `External source is outside DroidPy; skip shared-storage write-back: ${sourcePath}`);
        }
      }
      if (termuxStopRequestedRef.current) return;
      // Read the latest synchronously-updated workspace snapshot. Native project
      // imports can arrive immediately before a run, before React's render closure
      // has refreshed its captured "files" array.
      const latestWorkspaceFiles = filesRef.current;
      const latestEntryFile =
        latestWorkspaceFiles.find((file) => file.id === entryFile.id) ?? entryFile;
      const runWorkspaceFiles = latestWorkspaceFiles.some((file) => file.id === latestEntryFile.id)
        ? latestWorkspaceFiles
        : [...latestWorkspaceFiles, latestEntryFile];
      const normalizeRunPath = (file: PythonFile) =>
        (file.relativePath || file.name).replace(/\\/g, '/').replace(/^\/+/, '');
      const hasDbCrudImport =
        /\bfrom\s+db\s+import\s+crud\b|\bimport\s+db\.crud\b/.test(latestEntryFile.content);
      const hasProjectDbCrud = runWorkspaceFiles.some(
        (file) => normalizeRunPath(file).toLowerCase() === 'db/crud.py'
      );
      appLog(
        'termux',
        `Project staging preflight: files=${runWorkspaceFiles.length}, entry=${normalizeRunPath(latestEntryFile)}, db/crud.py=${hasProjectDbCrud ? 'present' : 'missing'}`
      );
      if (hasDbCrudImport && !hasProjectDbCrud) {
        const message =
          '專案引用了 db.crud，但目前同步的專案檔案中找不到 db/crud.py。已停止執行，避免誤載入 py_user 裡不相容的第三方 db 套件。請重新從專案資料夾開啟主程式，確認 db 資料夾一併載入。';
        appendEntry('stderr', message);
        appLog('termux', message, { level: 'error' });
        return;
      }

      setTermuxScriptRunning(true);

      // On phone/portrait, the Compose terminal owns the visible output surface.
      // Forward the exact editor snapshot to its PTY controller instead of leaving
      // the legacy WebView stream running behind the native terminal's ready banner.
      const nativeRunFiles = runWorkspaceFiles.map((file) => ({
        name: normalizeRunPath(file),
        content: file.content,
      }));
      const nativeRunAccepted = window.DroidPyNative?.runNativeScript?.(
        normalizeRunPath(latestEntryFile),
        JSON.stringify(nativeRunFiles)
      );
      if (nativeRunAccepted) {
        appLog('termux', `Editor run handed to native PTY terminal: ${normalizeRunPath(latestEntryFile)}`);
        return;
      }

      const res = await streamRunInTermux(termuxConfig, latestEntryFile, runWorkspaceFiles, {
        onChunk: (chunk) => {
          if (chunk.length > 0) {
            hasOutput = true;
            const cleanChunk = stripAnsi(outputTailAnsiBuf.push(chunk));
            if (cleanChunk) {
              outputTail = (outputTail + cleanChunk).slice(-500);
            }
          }
          appendStreamChunk(streamId, chunk);
        },
      });
      const outputRem = stripAnsi(outputTailAnsiBuf.flush());
      if (outputRem) {
        outputTail = (outputTail + outputRem).slice(-500);
      }
      flushStreamChunk(streamId);
      setTermuxConnectionState('connected');
      setLastDurationMs(res.durationMs);
      if (res.exitCode === 0) {
        appendEntry(
          'system',
          t(hasOutput ? 'log_run_done_output' : 'log_run_done_empty', {
            name: entryFile.name,
            duration: formatDurationHMS(res.durationMs),
          })
        );
        appLog('termux', `Finished ${entryFile.name} (exit=0, ${formatDurationHMS(res.durationMs)})`, {
          detail: outputTail.trim() || '(no stdout)',
        });
      } else if (res.exitCode !== -1) {
        appendEntry('stderr', t('log_termux_exit', { code: res.exitCode }));
        appLog('termux', `${entryFile.name} exited with code ${res.exitCode}`, {
          level: 'error',
          detail: outputTail.trim() || undefined,
        });
      }
      if (!termuxStopRequestedRef.current) await syncFilesFromTermux(false);
    } catch (err) {
      flushStreamChunk(streamId);
      const msg = err instanceof Error ? err.message : String(err);
      const isAborted = /abort|中止/i.test(msg);
      if (!isAborted) {
        setTermuxConnectionState('error');
        setTermuxError(msg);
        appendEntry('stderr', msg);
        appLog('termux', `Termux run failed (${entryFile.name}): ${msg}`, { level: 'error' });
      } else {
        appLog('termux', `Aborted execution of ${entryFile.name}`, { level: 'warn' });
      }
    } finally {
      termuxScriptStartLockRef.current = false;
      termuxStopRequestedRef.current = false;
      termuxScriptCompletionResolveRef.current?.();
      termuxScriptCompletionResolveRef.current = null;
      termuxScriptCompletionRef.current = null;
      setTermuxScriptRunning(false);
      setTermuxPaused(false);
      setRunStartedAt(null);
      setTermuxActiveTask(null);
      setTermuxRunning(false);
    }
  }, [
    resolveRunnableEntry,
    focusOutputPane,
    files,
    termuxConfig,
    termuxHealth,
    termuxRunning,
    ensureEmbeddedPythonEnvironment,
    appendEntry,
    appendStreamChunk,
    flushStreamChunk,
    syncFilesFromTermux,
    showToast,
    t,
  ]);

  const handleInstallInTermux = useCallback(
    async (mode: 'pip' | 'pkg', target: string) => {
      if (termuxRunning || termuxOperationLockRef.current || termuxScriptStartLockRef.current) {
        showToast(t('cta_running'));
        return;
      }
      termuxOperationLockRef.current = true;
      let label = `${mode} install ${target}`;
      focusOutputPane('terminal');
      setTermuxRunning(true);
      setTermuxActiveTask(`install:${target.trim()}`);
      setRunStartedAt(Date.now());
      setTermuxError(null);
      const streamId = makeId();
      let tailBuf = '';
      const tailAnsiBuf = createAnsiStreamBuffer();
      try {
        const resolvedInstall = resolveTermuxInstallTarget(mode, target);
        const installMode = resolvedInstall.mode;
        const installTarget = resolvedInstall.target;
        label = installMode === 'pkg'
          ? `pkg install -y ${installTarget}${resolvedInstall.routedFromPip ? ` (native Termux package for ${target})` : ''}`
          : `pip install ${installTarget}`;
        appendEntry('system', t('log_termux_install', { cmd: label }));
        appLog('package', `Termux install start: ${label}`);
        const pythonReady = await ensureEmbeddedPythonEnvironment();
        if (!pythonReady) return;
        const res = await streamInstallInTermux(
          termuxConfig,
          installMode,
          installTarget,
          {
            onChunk: (chunk) => {
              appendStreamChunk(streamId, chunk);
              const cleanChunk = stripAnsi(tailAnsiBuf.push(chunk));
              if (cleanChunk) {
                tailBuf = (tailBuf + cleanChunk).slice(-1200);
              }
            },
          },
          { trustedHost: Boolean(settingsRef.current.pipTrustedHostEmergency) }
        );
        const remTail = stripAnsi(tailAnsiBuf.flush());
        if (remTail) {
          tailBuf = (tailBuf + remTail).slice(-1200);
        }
        flushStreamChunk(streamId);
        setTermuxConnectionState('connected');
        setLastDurationMs(res.durationMs);
        if (res.exitCode === 0) {
          if (mode === 'pip') {
            const installedNorms = new Set(
              target
                .split(/\s+/)
                .map((s) => normalizeTermuxPkgName(s.split(/[=<>!~]/)[0] || ''))
                .filter(Boolean)
            );
            setOutdatedTermuxPips((prev) =>
              prev.filter((item) => !installedNorms.has(normalizeTermuxPkgName(item.name)))
            );
          }
          appLog('package', `Termux install succeeded: ${label} (${formatDurationHMS(res.durationMs)})`);
          showToast(t('toast_termux_install_ok', { pkg: target }));
        } else {
          appendEntry('stderr', t('log_termux_exit', { code: res.exitCode }));
          appLog('package', `Termux install failed: ${label} (exit=${res.exitCode})`, {
            level: 'error',
            detail: tailBuf.trim() || undefined,
          });
          showToast(t('toast_termux_install_err', { pkg: target, code: res.exitCode }));
        }
      } catch (err) {
        flushStreamChunk(streamId);
        const msg = err instanceof Error ? err.message : String(err);
        setTermuxConnectionState('error');
        setTermuxError(msg);
        appendEntry('stderr', msg);
        appLog('package', `Termux install exception (${label}): ${msg}`, {
          level: 'error',
          detail: tailBuf.trim() || undefined,
        });
        showToast(t('toast_termux_install_fail'));
      } finally {
        try {
          const health = await checkTermuxHealth(termuxConfig);
          setTermuxHealth(health);
          void refreshBackupStatus(termuxConfig);
        } catch {
          // ignore health refresh failure
        }
        setRunStartedAt(null);
        setTermuxActiveTask(null);
        setTermuxRunning(false);
        termuxOperationLockRef.current = false;
      }
    },
    [termuxConfig, termuxRunning, ensureEmbeddedPythonEnvironment, focusOutputPane, appendEntry, appendStreamChunk, flushStreamChunk, refreshBackupStatus, showToast, t]
  );

  const handleRunShellInTermux = useCallback(
    async (command: string, operationLockAlreadyHeld = false): Promise<boolean> => {
      if (
        (operationLockAlreadyHeld && !termuxOperationLockRef.current) ||
        (!operationLockAlreadyHeld && (termuxRunning || termuxOperationLockRef.current || termuxScriptStartLockRef.current))
      ) {
        showToast(t('cta_running'));
        return false;
      }
      if (!operationLockAlreadyHeld) termuxOperationLockRef.current = true;
      focusOutputPane('terminal');
      setTermuxRunning(true);
      setRunStartedAt(Date.now());
      setTermuxError(null);
      appendEntry('repl-in', `$ ${command}`);
      appLog('termux', `Shell command: ${command}`);
      const streamId = makeId();
      let tailBuf = '';
      const tailAnsiBuf = createAnsiStreamBuffer();
      let succeeded = false;
      try {
        const res = await streamShellInTermux(termuxConfig, command, {
          onChunk: (chunk) => {
            appendStreamChunk(streamId, chunk);
            const cleanChunk = stripAnsi(tailAnsiBuf.push(chunk));
            if (cleanChunk) {
              tailBuf = (tailBuf + cleanChunk).slice(-1200);
            }
          },
        });
        const remTail = stripAnsi(tailAnsiBuf.flush());
        if (remTail) {
          tailBuf = (tailBuf + remTail).slice(-1200);
        }
        flushStreamChunk(streamId);
        setTermuxConnectionState('connected');
        setLastDurationMs(res.durationMs);
        if (res.exitCode !== 0) {
          appendEntry('stderr', t('log_termux_exit', { code: res.exitCode }));
          appLog('termux', `Shell exited with code ${res.exitCode}`, {
            level: 'warn',
            detail: tailBuf.trim() ? `${command}\n\n${tailBuf.trim()}` : command,
          });
        } else {
          succeeded = true;
          appLog('termux', `Shell finished (${formatDurationHMS(res.durationMs)})`);
        }
      } catch (err) {
        flushStreamChunk(streamId);
        const msg = err instanceof Error ? err.message : String(err);
        setTermuxConnectionState('error');
        setTermuxError(msg);
        appendEntry('stderr', msg);
        appLog('termux', `Shell exception: ${msg}`, {
          level: 'error',
          detail: tailBuf.trim() ? `${command}\n\n${tailBuf.trim()}` : command,
        });
      } finally {
        if (/\b(pkg|apt|apt-get|pip|pip3)\b/i.test(command)) {
          try {
            const health = await checkTermuxHealth(termuxConfig);
            setTermuxHealth(health);
            void refreshBackupStatus(termuxConfig);
          } catch {
            // ignore
          }
        }
        setRunStartedAt(null);
        setTermuxRunning(false);
        if (!operationLockAlreadyHeld) termuxOperationLockRef.current = false;
      }
      return succeeded;
    },
    [termuxConfig, termuxRunning, focusOutputPane, appendEntry, appendStreamChunk, flushStreamChunk, refreshBackupStatus, showToast, t]
  );

  const handleRestoreBackedUpPackages = useCallback(async () => {
    if (termuxRunning || termuxOperationLockRef.current || termuxScriptStartLockRef.current || restoringBackup) {
      showToast(t('cta_running'));
      return;
    }
    termuxOperationLockRef.current = true;
    setExecutionEngine('termux');
    focusOutputPane('terminal');
    setRestoringBackup(true);
    setTermuxRunning(true);
    setRunStartedAt(Date.now());
    setTermuxError(null);
    appendEntry('system', t('backup_restore_btn'));
    appLog('package', 'Restoring backed-up packages from /sdcard/DroidPy/.droidpy_backup');
    const streamId = makeId();
    let tailBuf = '';
    const tailAnsiBuf = createAnsiStreamBuffer();
    try {
      const res = await streamRestoreBackedUpPackages(termuxConfig, {
        onChunk: (chunk) => {
          appendStreamChunk(streamId, chunk);
          const cleanChunk = stripAnsi(tailAnsiBuf.push(chunk));
          if (cleanChunk) {
            tailBuf = (tailBuf + cleanChunk).slice(-1200);
          }
        },
      });
      const remTail = stripAnsi(tailAnsiBuf.flush());
      if (remTail) {
        tailBuf = (tailBuf + remTail).slice(-1200);
      }
      flushStreamChunk(streamId);
      setTermuxConnectionState('connected');
      setLastDurationMs(res.durationMs);
      if (res.exitCode === 0) {
        appLog('package', `Backed-up packages restored (${formatDurationHMS(res.durationMs)})`);
        showToast(t('backup_restore_done'));
      } else {
        appendEntry('stderr', t('log_termux_exit', { code: res.exitCode }));
        appLog('package', `Backed-up package restore exited ${res.exitCode}`, {
          level: 'warn',
          detail: tailBuf.trim() || undefined,
        });
        showToast(t('backup_restore_err', { msg: `exit ${res.exitCode}` }));
      }
    } catch (err) {
      flushStreamChunk(streamId);
      const msg = err instanceof Error ? err.message : String(err);
      appendEntry('stderr', msg);
      appLog('package', `Backed-up package restore failed: ${msg}`, { level: 'error' });
      showToast(t('backup_restore_err', { msg }));
    } finally {
      try {
        const health = await checkTermuxHealth(termuxConfig);
        setTermuxHealth(health);
        await refreshBackupStatus(termuxConfig);
      } catch {
        // ignore refresh failure
      }
      flushNativeStateNow();
      setRestoringBackup(false);
      setRunStartedAt(null);
      setTermuxRunning(false);
      termuxOperationLockRef.current = false;
    }
  }, [
    termuxRunning,
    restoringBackup,
    termuxConfig,
    focusOutputPane,
    appendEntry,
    appendStreamChunk,
    flushStreamChunk,
    refreshBackupStatus,
    flushNativeStateNow,
    showToast,
    t,
  ]);

  const handleSendTermuxStdin = useCallback(
    async (text: string) => {
      try {
        await sendTermuxStdin(termuxConfig, text);
      } catch (err) {
        appendEntry('stderr', err instanceof Error ? err.message : '傳送輸入失敗');
      }
    },
    [termuxConfig, appendEntry]
  );

  const handleToggleTermuxPause = useCallback(async () => {
    if (!termuxScriptRunning || termuxStopLockRef.current || termuxPauseToggleLockRef.current) return;
    termuxPauseToggleLockRef.current = true;
    setTermuxPauseBusy(true);
    const nextPaused = !termuxPaused;
    try {
      if (nextPaused) await pauseTermuxProcess(termuxConfig);
      else await resumeTermuxProcess(termuxConfig);
      if (termuxStopLockRef.current) return;
      setTermuxPaused(nextPaused);
      appendEntry('system', nextPaused ? '腳本已暫停' : '腳本已繼續執行');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      appendEntry('stderr', message);
      showToast(message);
    } finally {
      termuxPauseToggleLockRef.current = false;
      setTermuxPauseBusy(false);
    }
  }, [termuxConfig, termuxPaused, termuxScriptRunning, appendEntry, showToast]);

  const handleStopTermux = useCallback(async (source: 'tablet-header' | 'phone-header' | 'unknown' = 'unknown') => {
    if (termuxStopLockRef.current || (!termuxRunning && !termuxScriptStartLockRef.current)) return;
    // Package restore is a long-running maintenance task; require a second confirmation
    // so an accidental touch cannot silently terminate the APT operation.
    if (restoringBackup && !window.confirm('套件還原正在進行，確定要中止還原嗎？')) return;
    termuxStopLockRef.current = true;
    const scriptCompletion = termuxScriptCompletionRef.current;
    if (scriptCompletion) termuxStopRequestedRef.current = true;
    const operation = restoringBackup ? 'package-restore' : termuxScriptRunning ? 'python-script' : 'termux-operation';
    setTermuxStopping(true);
    appLog('termux', `Stop control activated (source=${source}, operation=${operation})`, { level: 'warn' });
    try {
      const streamReady = await waitForActiveTermuxStreamReady();
      if (!streamReady) throw new Error('原生執行請求尚未確認啟動，停止狀態未確認；請稍後重試。');
      await stopTermuxProcess(termuxConfig, { source, operation });
      await waitForActiveTermuxStream();
      if (scriptCompletion) await scriptCompletion;
      setTermuxPaused(false);
      appendEntry('system', t('log_termux_stop'));
      showToast(t('toast_termux_stopped'));
    } catch (err) {
      const message = err instanceof Error ? err.message : t('toast_termux_disconnected');
      appendEntry('stderr', message);
      showToast(message);
    } finally {
      termuxStopLockRef.current = false;
      setTermuxStopping(false);
    }
  }, [termuxConfig, termuxRunning, termuxScriptRunning, restoringBackup, appendEntry, showToast, t]);

  const handleCleanupStuckProcesses = useCallback(
    async (manual = false) => {
      if (
        cleaningProcesses ||
        termuxRunning ||
        termuxOperationLockRef.current ||
        termuxScriptStartLockRef.current
      ) return;
      termuxOperationLockRef.current = true;
      setCleaningProcesses(true);
      try {
        const res = await cleanupTermuxProcesses(termuxConfigRef.current, manual);
        setLastCleanupResult(res);
        appLog(
          'termux',
          `Python process read-only scan (manual=${manual}): scanned=${res.scannedCount}, killed=${res.killedCount}`
        );
        if (res.killedCount > 0) {
          const list = res.killed
            .map((k) => `${k.pid}(${Math.round(k.elapsedSec / 60)}m)`)
            .join(', ');
          const msg = t('tmx_cleanup_killed', { count: res.killedCount, list });
          appendEntry('system', msg);
          showToast(msg);
        } else if (manual) {
          const msg = t('tmx_cleanup_none', { scanned: res.scannedCount });
          appendEntry('system', msg);
          showToast(msg);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appLog('termux', `Python watchdog check failed: ${msg}`, { level: 'warn' });
        if (manual) {
          appendEntry('stderr', msg);
          showToast(msg);
        }
      } finally {
        setCleaningProcesses(false);
        termuxOperationLockRef.current = false;
      }
    },
    [cleaningProcesses, termuxRunning, appendEntry, showToast, t]
  );

  const handleRebuildPipCertifi = useCallback(async () => {
    if (termuxRunning) {
      showToast(t('cta_running'));
      return;
    }
    const cmd = [
      'mkdir -p "$PREFIX/tmp" "$HOME/.droidpy_lib" "$HOME/.config/pip" "$PREFIX/etc"',
      "python3 - <<'EOF'",
      'import os, shutil, ssl, sys',
      'base = os.environ.get("PREFIX", "") or os.path.dirname(os.path.dirname(sys.executable))',
      'home = os.environ.get("HOME", os.path.expanduser("~"))',
      'cands = []',
      'for modname in ("certifi", "pip._vendor.certifi"):',
      '    try:',
      '        m = __import__(modname, fromlist=["where"])',
      '        p = m.where()',
      '        if p and os.path.isfile(p): cands.append(p)',
      '    except Exception:',
      '        pass',
      'for c in (os.path.join(base, "etc/tls/cert.pem"), os.path.join(base, "etc/ssl/certs/ca-certificates.crt"), "/etc/ssl/certs/ca-certificates.crt"):',
      '    if os.path.isfile(c): cands.append(c)',
      'src = next((p for p in cands if os.path.isfile(p) and os.path.getsize(p) > 0), None)',
      'dst_dir = os.path.join(base, "tmp")',
      'os.makedirs(dst_dir, exist_ok=True)',
      'dst = os.path.join(dst_dir, "cacert.pem")',
      'if src:',
      '    shutil.copyfile(src, dst)',
      '    os.chmod(dst, 0o644)',
      '    print("SSL_CERT_FILE=" + dst)',
      '    import stat',
      '    def update_pip_config_preserving_existing_settings(cfg_path):',
      '        try:',
      '            with open(cfg_path, "r", encoding="utf-8") as fp: lines = fp.readlines()',
      '        except FileNotFoundError:',
      '            lines = []',
      '        except Exception:',
      '            return',
      '        out = []',
      '        in_global = False',
      '        global_seen = False',
      '        cert_written = False',
      '        for line in lines:',
      '            stripped = line.strip()',
      '            if stripped.startswith("[") and stripped.endswith("]"):',
      '                if in_global and not cert_written:',
      '                    out.append("cert = " + dst + "\\n")',
      '                    cert_written = True',
      '                in_global = stripped[1:-1].strip().lower() == "global"',
      '                global_seen = global_seen or in_global',
      '                out.append(line)',
      '                continue',
      '            if in_global and "=" in stripped and stripped.split("=", 1)[0].strip().lower() == "cert":',
      '                if not cert_written:',
      '                    out.append("cert = " + dst + "\\n")',
      '                    cert_written = True',
      '                continue',
      '            out.append(line)',
      '        if in_global and not cert_written:',
      '            out.append("cert = " + dst + "\\n")',
      '            cert_written = True',
      '        if not global_seen:',
      '            if out and not out[-1].endswith("\\n"): out[-1] += "\\n"',
      '            if out and out[-1].strip(): out.append("\\n")',
      '            out.extend(["[global]\\n", "cert = " + dst + "\\n"])',
      '        try:',
      '            mode = stat.S_IMODE(os.stat(cfg_path).st_mode) if os.path.exists(cfg_path) else 0o600',
      '            tmp_path = cfg_path + ".droidpy.tmp"',
      '            with open(tmp_path, "w", encoding="utf-8") as fp: fp.writelines(out)',
      '            os.chmod(tmp_path, mode)',
      '            os.replace(tmp_path, cfg_path)',
      '        except Exception:',
      '            try: os.unlink(tmp_path)',
      '            except Exception: pass',
      '    for cfg_path in (os.path.join(base, "etc/pip.conf"), os.path.join(home, ".config/pip/pip.conf")):',
      '        try:',
      '            os.makedirs(os.path.dirname(cfg_path), exist_ok=True)',
      '            update_pip_config_preserving_existing_settings(cfg_path)',
      '        except Exception:',
      '            pass',
      'else:',
      '    print("NO_CERT_SOURCE_FOUND")',
      'EOF',
      'if [ -f "$HOME/.droidpy_lib/sitecustomize.py" ]; then for sp in "$PREFIX"/lib/python3.*/site-packages; do [ -d "$sp" ] && cp -f "$HOME/.droidpy_lib/sitecustomize.py" "$sp/sitecustomize.py" 2>/dev/null || true; done; fi',
      'chmod -R u+rwX,go+rX "$PREFIX/etc" "$PREFIX/tmp" "$PREFIX"/lib/python3.*/site-packages/certifi "$PREFIX"/lib/python3.*/site-packages/pip/_vendor/certifi 2>/dev/null || true',
      'python3 -m pip --version',
    ].join('\n');
    const ok = await handleRunShellInTermux(cmd);
    if (ok) {
      appLog('package', 'Rebuilt writable certifi CA bundle, permissions & truststore hook');
      showToast(t('tmx_pip_ssl_done'));
    }
  }, [termuxRunning, handleRunShellInTermux, showToast, t]);

  const handleRestoreScriptBackup = useCallback(
    (nextFiles: PythonFile[], label: string) => {
      if (!nextFiles || nextFiles.length === 0) return;
      try {
        // A restore must not replace the current workspace unless its rollback
        // snapshot was durably persisted first.
        createScriptBackup(filesRef.current, undefined, 'pre-restore');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        appLog('storage', `Restore blocked: pre-restore backup failed (${message})`, { level: 'error' });
        showToast(t('bak_restore_blocked'));
        return;
      }
      setFiles(nextFiles);
      setActiveFileId(nextFiles[0].id);
      setMobileTab('editor');
      appLog('storage', `Restored script snapshot "${label}" (${nextFiles.length} file(s))`);
      showToast(t('bak_restored_toast', { label }));
    },
    [showToast, t]
  );

  const handleSyncBackupToSdcard = useCallback(
    async (snapshot: ScriptBackupSnapshot) => {
      try {
        const relPath = `DroidPy/backups/${snapshot.id}.json`;
        await writeSdcardFile(termuxConfigRef.current, relPath, exportScriptBackupJson(snapshot));
        appLog('storage', `Synced script backup to /sdcard/${relPath}`);
        showToast(t('bak_exported_toast', { name: `/sdcard/${relPath}` }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appLog('storage', `Sync script backup to /sdcard failed: ${msg}`, { level: 'error' });
        showToast(msg);
      }
    },
    [showToast, t]
  );

  const handleRunCode = useCallback(async () => {
    if (!activeFile || pyodideStatus === 'running' || termuxRunning) return;

    if (executionEngine === 'termux') {
      await handleRunInTermux();
      return;
    }

    const entryFile = resolveRunnableEntry();
    if (!entryFile) return;

    if (pyodideStatus === 'loading') {
      showToast(t('toast_core_loading'));
      return;
    }

    focusOutputPane('terminal');
    setPyodideStatus('running');
    setRunStartedAt(Date.now());
    appendEntry('system', t('log_exec_py', { name: entryFile.name }));
    appLog('python', `Run script in Pyodide sandbox: ${entryFile.name}`);

    let hasOutput = false;
    let outputTail = '';
    const baseCallbacks = callbacksRef.current;
    const trackedCallbacks: RuntimeCallbacks = {
      ...baseCallbacks,
      onStdout: (text) => {
        if (text.length > 0) {
          hasOutput = true;
          outputTail = stripAnsi(outputTail + text).slice(-500);
        }
        baseCallbacks.onStdout(text);
      },
      onStderr: (text) => {
        if (text.length > 0) {
          hasOutput = true;
          outputTail = stripAnsi(outputTail + text).slice(-500);
        }
        baseCallbacks.onStderr(text);
      },
      onPlot: (dataUrl) => {
        hasOutput = true;
        baseCallbacks.onPlot(dataUrl);
      },
    };

    try {
      // External Android files must be saved to their original shared-storage path
      // before either runtime executes the edited buffer.
      if (entryFile.externalPath) {
        await writeSdcardFile(termuxConfig, entryFile.externalPath, entryFile.content);
        appendEntry('system', `已將 ${entryFile.name} 儲存回原資料夾`);
      }
      const result = await executePythonFile(entryFile, files, trackedCallbacks);
      setLastDurationMs(result.durationMs);
      setPyodideStatus('ready');
      appendEntry(
        'system',
        t(hasOutput ? 'log_run_done_output' : 'log_run_done_empty', {
          name: entryFile.name,
          duration: formatDurationHMS(result.durationMs),
        })
      );
      appLog('python', `Pyodide finished ${entryFile.name} (${formatDurationHMS(result.durationMs)})`, {
        detail: outputTail.trim() || '(no stdout)',
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setPyodideStatus('ready');
      appendEntry('stderr', errMsg);
      appLog('python', `Pyodide execution error (${entryFile.name}): ${errMsg}`, { level: 'error' });
    } finally {
      setRunStartedAt(null);
      setPendingInputPrompt(null);
      setInputSessionActive(false);
      inputResolverRef.current = null;
    }
  }, [
    activeFile,
    resolveRunnableEntry,
    focusOutputPane,
    files,
    pyodideStatus,
    termuxRunning,
    executionEngine,
    handleRunInTermux,
    termuxConfig,
    appendEntry,
    showToast,
    t,
  ]);

  useEffect(() => {
    const handleNativeToolbarAction = (event: Event) => {
      const action = (event as CustomEvent<{ action?: string }>).detail?.action;
      switch (action) {
        case 'editor':
          if (deviceClass === 'tablet' && isLandscape) tabletWorkspace.navigate('editor');
          else navigatePhoneWorkspace('editor');
          break;
        case 'browser':
          if (deviceClass === 'tablet' && isLandscape) tabletWorkspace.navigate('browser');
          else navigatePhoneWorkspace('browser');
          break;
        case 'terminal':
          navigatePhoneWorkspace('terminal');
          break;
        case 'split':
          tabletWorkspace.toggleSplit();
          break;
        case 'run':
          void handleRunCode();
          break;
        case 'logs':
          setShowLogsModal(true);
          break;
        case 'stop':
          void handleStopTermux('tablet-header');
          break;
      }
    };
    window.addEventListener('droidpy-native-toolbar-action', handleNativeToolbarAction);
    return () => window.removeEventListener('droidpy-native-toolbar-action', handleNativeToolbarAction);
  }, [
    deviceClass,
    isLandscape,
    tabletWorkspace,
    navigatePhoneWorkspace,
    handleRunCode,
    handleStopTermux,
    termuxRunning,
  ]);

  const handleCancelInput = useCallback(() => {
    if (inputResolverRef.current) {
      inputResolverRef.current.reject(new Error('KeyboardInterrupt'));
      inputResolverRef.current = null;
      setPendingInputPrompt(null);
      setInputSessionActive(false);
    }
  }, []);

  const handleSubmitInput = useCallback((value: string) => {
    if (inputResolverRef.current) {
      inputResolverRef.current.resolve(value);
      inputResolverRef.current = null;
      setPendingInputPrompt(null);
    }
  }, []);

  const handleRunRepl = useCallback(
    async (statement: string) => {
      if (executionEngine === 'termux') {
        await handleRunShellInTermux(statement);
        return;
      }
      if (pyodideStatus === 'running') {
        showToast(t('cta_running'));
        return;
      }
      if (pyodideStatus !== 'ready') {
        showToast(t('toast_core_loading'));
        return;
      }
      appendEntry('repl-in', statement);
      setPyodideStatus('running');
      setRunStartedAt(Date.now());
      try {
        const result = await executeReplLine(statement, files, callbacksRef.current);
        if (result !== null) {
          appendEntry('repl-out', result);
        }
        if (/^[!%]?\s*pip\s+install\b/i.test(statement.trim())) {
          const tokens = statement
            .trim()
            .replace(/^[!%]?\s*pip\s+install\s+/i, '')
            .split(/\s+/)
            .filter((tok) => tok && !tok.startsWith('-'))
            .map((tok) => tok.split(/[=<>!~]/)[0].trim())
            .filter(Boolean);
          if (tokens.length > 0) {
            setSandboxPackages((prev) => Array.from(new Set([...prev, ...tokens])));
          }
          try {
            const list = await listPyPackages(callbacksRef.current);
            setInstalledPackages(list);
          } catch {
            // ignore refresh errors
          }
        } else if (/^[!%]?\s*pip\s+uninstall\b/i.test(statement.trim())) {
          const tokens = statement
            .trim()
            .replace(/^[!%]?\s*pip\s+uninstall\s+/i, '')
            .split(/\s+/)
            .filter((tok) => tok && !tok.startsWith('-'))
            .map((tok) => normalizePyPkgName(tok.split(/[=<>!~]/)[0].trim()))
            .filter(Boolean);
          if (tokens.length > 0) {
            const removed = new Set(tokens);
            setSandboxPackages((prev) =>
              prev.filter((p) => !removed.has(normalizePyPkgName(p)))
            );
            setOutdatedPyPackages((prev) =>
              prev.filter((p) => !removed.has(normalizePyPkgName(p.name)))
            );
          }
          try {
            const list = await listPyPackages(callbacksRef.current);
            setInstalledPackages(list);
          } catch {
            // ignore refresh errors
          }
        }
      } finally {
        setRunStartedAt(null);
        setPyodideStatus('ready');
        setPendingInputPrompt(null);
        setInputSessionActive(false);
        inputResolverRef.current = null;
      }
    },
    [executionEngine, handleRunShellInTermux, pyodideStatus, files, appendEntry, showToast, t]
  );

  const handleCodeChange = useCallback(
    (nextContent: string) => {
      // Keep the native bridge's source snapshot current in the same input turn.
      // React state updates are scheduled; native CRUD/save operations must never
      // serialize the previous editor revision during a rapid follow-up action.
      const nextFiles = filesRef.current.map((file) =>
        file.id === activeFile.id
          ? { ...file, content: nextContent, updatedAt: Date.now() }
          : file
      );
      filesRef.current = nextFiles;
      setFiles(nextFiles);
    },
    [activeFile.id]
  );

  const applyNativeWorkspaceFileMutation = useCallback((
    operation: 'create' | 'rename' | 'delete',
    fileId: string,
    name: string,
    content = ''
  ): boolean | null => {
    const nativeBridge = window.DroidPyNative;
    if (typeof nativeBridge?.mutateNativeWorkspaceFile !== 'function') return null;
    try {
      // Android's @JavascriptInterface methods must be invoked on the injected
      // bridge object. Detaching the method into a local function loses its
      // receiver and WebView rejects the call as a non-injected object.
      const response = JSON.parse(nativeBridge.mutateNativeWorkspaceFile(
        operation, fileId, name, content, createWorkspaceSnapshotJson()
      )) as { ok?: boolean; reason?: string; snapshotJson?: string };
      if (!response.ok || !response.snapshotJson) {
        const reason = response.reason || 'UNKNOWN';
        appLog('storage', `Native workspace file mutation rejected: ${operation}`, {
          level: 'error',
          detail: reason,
        });
        showToast(`檔案操作失敗（${reason}），請查看日誌`);
        return false;
      }
      const snapshot = JSON.parse(response.snapshotJson) as PersistedIdeSnapshot;
      if (!Array.isArray(snapshot.files) || snapshot.files.length === 0) {
        appLog('storage', 'Native workspace mutation returned an empty file list', {
          level: 'error',
          detail: operation,
        });
        showToast('檔案操作失敗：工作區沒有有效檔案，請查看日誌');
        return false;
      }
      const nextFiles = upgradeLegacyDefaultFiles(snapshot.files);
      const validIds = new Set(nextFiles.map((file) => file.id));
      const nextActiveId = snapshot.activeFileId && validIds.has(snapshot.activeFileId)
        ? snapshot.activeFileId
        : nextFiles[0].id;
      const nextHistory = Array.isArray(snapshot.editorHistoryIds)
        ? snapshot.editorHistoryIds.filter((id): id is string => typeof id === 'string' && validIds.has(id))
        : [];
      filesRef.current = nextFiles;
      activeFileIdRef.current = nextActiveId;
      editorHistoryIdsRef.current = nextHistory.length > 0 ? nextHistory : [nextActiveId];
      setFiles(nextFiles);
      setActiveFileId(nextActiveId);
      setEditorHistoryIds(editorHistoryIdsRef.current);
      return true;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      appLog('storage', `Native workspace file mutation exception: ${operation}`, {
        level: 'error',
        detail,
      });
      showToast('檔案操作失敗，請查看日誌');
      return false;
    }
  }, [createWorkspaceSnapshotJson, showToast]);

  const handleOpenExampleFile = useCallback((name: string, content: string, preferredId?: string | null) => {
    const existing = filesRef.current.find((file) =>
      (preferredId && file.id === preferredId) || file.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      activeFileIdRef.current = existing.id;
      setActiveFileId(existing.id);
      const nextHistory = [...editorHistoryIdsRef.current.filter((id) => id !== existing.id), existing.id];
      editorHistoryIdsRef.current = nextHistory;
      setEditorHistoryIds(nextHistory);
      setMobileTab('editor');
      setTabletPaneTab('editor');
      return true;
    }
    const clean = sanitizeFileName(name);
    if (!clean) return false;
    const nativeResult = applyNativeWorkspaceFileMutation('create', '', clean, content);
    if (nativeResult !== null) {
      if (nativeResult) {
        setMobileTab('editor');
        setTabletPaneTab('editor');
      }
      return nativeResult;
    }
    const newFile: PythonFile = { id: makeId(), name: clean, content, updatedAt: Date.now() };
    const nextFiles = [...filesRef.current, newFile];
    filesRef.current = nextFiles;
    activeFileIdRef.current = newFile.id;
    setFiles(nextFiles);
    setActiveFileId(newFile.id);
    const nextHistory = [...editorHistoryIdsRef.current.filter((id) => id !== newFile.id), newFile.id];
    editorHistoryIdsRef.current = nextHistory;
    setEditorHistoryIds(nextHistory);
    setMobileTab('editor');
    setTabletPaneTab('editor');
    return true;
  }, [applyNativeWorkspaceFileMutation]);

  const handleCreateFile = useCallback((name: string, content = '') => {
    const clean = sanitizeFileName(name);
    if (!clean) return;
    const nativeResult = applyNativeWorkspaceFileMutation('create', '', clean, content);
    if (nativeResult !== null) {
      if (nativeResult) setMobileTab('editor');
      return;
    }
    const newFile: PythonFile = {
      id: makeId(),
      name: clean,
      content,
      updatedAt: Date.now(),
    };
    setFiles((prev) => [...prev, newFile]);
    setActiveFileId(newFile.id);
    setMobileTab('editor');
  }, [applyNativeWorkspaceFileMutation]);

  useEffect(() => {
    const handleNativeCreateFile = (event: Event) => {
      const detail = (event as CustomEvent<{ name?: string }>).detail;
      const name = detail?.name?.trim();
      if (!name) return;
      const fileName = name.toLowerCase().endsWith('.py') ? name : `${name}.py`;
      const starter = `# ${fileName}\n\ndef main():\n    print("Hello from ${fileName}")\n\nif __name__ == "__main__":\n    main()\n`;
      handleCreateFile(fileName, starter);
    };
    window.addEventListener('droidpy-create-python-file', handleNativeCreateFile);
    return () => window.removeEventListener('droidpy-create-python-file', handleNativeCreateFile);
  }, [handleCreateFile]);

  const requestNativeCreateFile = () => {
    if (window.DroidPyNative?.requestCreatePythonFile) {
      window.DroidPyNative.requestCreatePythonFile();
    } else {
      showToast('原生新增檔案功能尚未就緒');
    }
  };

  const handleRenameFile = useCallback((id: string, nextName: string) => {
    const clean = sanitizeFileName(nextName);
    if (!clean) return;
    const nativeResult = applyNativeWorkspaceFileMutation('rename', id, clean);
    if (nativeResult !== null) return;
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, name: clean, updatedAt: Date.now() } : f))
    );
  }, [applyNativeWorkspaceFileMutation]);

  const handleDeleteFile = useCallback(
    (id: string) => {
      if (filesRef.current.length <= 1) return;
      const nativeResult = applyNativeWorkspaceFileMutation('delete', id, '');
      if (nativeResult !== null) {
        if (nativeResult) showToast(t('toast_deleted_file'));
        return;
      }
      setFiles((prev) => {
        if (prev.length <= 1) return prev;
        const filtered = prev.filter((f) => f.id !== id);
        if (filtered.length > 0 && activeFileId === id) {
          setActiveFileId(filtered[0].id);
        }
        return filtered;
      });
      showToast(t('toast_deleted_file'));
    },
    [activeFileId, applyNativeWorkspaceFileMutation, showToast, t]
  );

  const handleSaveWorkspaceFile = useCallback(
    (filename: string, content: string, openInEditor = false, externalPath?: string) => {
      const cleanName = sanitizeFileName(filename);
      if (!cleanName) return;
      const existing = filesRef.current.find((file) =>
        externalPath
          ? file.externalPath === externalPath
          : file.name.toLowerCase() === cleanName.toLowerCase()
      );
      const targetId = existing?.id ?? makeId();
      setFiles((prev) => {
        const idx = prev.findIndex((file) =>
          externalPath
            ? file.externalPath === externalPath
            : file.name.toLowerCase() === cleanName.toLowerCase()
        );
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            name: cleanName,
            content,
            updatedAt: Date.now(),
            ...(externalPath ? { externalPath } : {}),
          };
          return updated;
        }
        return [...prev, {
          id: targetId,
          name: cleanName,
          content,
          updatedAt: Date.now(),
          ...(externalPath ? { externalPath } : {}),
        }];
      });
      if (openInEditor) {
        setActiveFileId(targetId);
        setMobileTab('editor');
      }
    },
    []
  );

  useEffect(() => {
    const onNativeWorkspaceSelect = (ev: Event) => {
      const detail = (ev as CustomEvent<{ fileId?: string; requestId?: string }>).detail;
      const fileId = detail?.fileId;
      const requestId = detail?.requestId;
      if (!fileId || !requestId || fileId.length > 256) return;
      const exists = filesRef.current.some((file) => file.id === fileId);
      if (!exists) {
        window.DroidPyNative?.completeNativeWorkspaceFileSelection?.(requestId, false, '');
        return;
      }
      setActiveFileId(fileId);
      setMobileTab('editor');
      setTabletPaneTab('editor');
      // Opening a file returns from the file-management destination. Restore
      // the user's previous landscape split instead of leaving the editor alone.
      tabletWorkspace.restoreWorkspaceAfterNavigation();
      window.DroidPyNative?.completeNativeWorkspaceFileSelection?.(requestId, true, fileId);
    };
    const onExternalPythonFileOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        name?: string;
        content?: string;
        externalPath?: string;
        projectRoot?: string;
        projectFiles?: Array<{
          name?: string;
          content?: string;
          relativePath?: string;
          externalPath?: string;
          updatedAt?: number;
        }>;
      }>).detail;
      const name = typeof detail?.name === 'string' ? detail.name.trim() : '';
      const content = typeof detail?.content === 'string' ? detail.content : '';
      const externalPath = typeof detail?.externalPath === 'string' ? detail.externalPath.split('/').filter(Boolean).join('/') : '';
      const projectRoot = typeof detail?.projectRoot === 'string' ? detail.projectRoot.split('/').filter(Boolean).join('/') : '';
      if (!name.toLowerCase().endsWith('.py') || !externalPath || content.length > 2 * 1024 * 1024) return;
      const pathParts = externalPath.split('/');
      if (pathParts.some((part) => !part || part === '.' || part === '..') || externalPath.includes(String.fromCharCode(92))) return;
      const validRoot = Boolean(projectRoot) && !projectRoot.startsWith('/') &&
        !projectRoot.includes(String.fromCharCode(92)) &&
        projectRoot.split('/').every((part) => part && part !== '.' && part !== '..') &&
        externalPath.startsWith(`${projectRoot}/`);
      const incoming = new Map<string, PythonFile>();
      let totalBytes = 0;
      for (const item of Array.isArray(detail.projectFiles) ? detail.projectFiles.slice(0, 1000) : []) {
        const relativePath = typeof item.relativePath === 'string' ? item.relativePath : '';
        const sourcePath = typeof item.externalPath === 'string' ? item.externalPath.split('/').filter(Boolean).join('/') : '';
        const fileName = typeof item.name === 'string' ? item.name : '';
        const fileContent = typeof item.content === 'string' ? item.content : '';
        if (!relativePath || !sourcePath || !fileName || relativePath.startsWith('/') ||
            relativePath.includes(String.fromCharCode(92)) || sourcePath.includes(String.fromCharCode(92)) ||
            relativePath.split('/').some((part) => !part || part === '.' || part === '..') ||
            sourcePath.split('/').some((part) => !part || part === '.' || part === '..')) continue;
        const fileBytes = new TextEncoder().encode(fileContent).length;
        if (fileBytes > 1024 * 1024 || totalBytes + fileBytes > 7 * 1024 * 1024) break;
        totalBytes += fileBytes;
        incoming.set(sourcePath, {
          id: `external:${sourcePath}`,
          name: fileName,
          content: fileContent,
          updatedAt: Number.isFinite(item.updatedAt) ? Number(item.updatedAt) : Date.now(),
          externalPath: sourcePath,
          relativePath,
        });
      }
      if (!incoming.has(externalPath)) {
        incoming.set(externalPath, {
          id: `external:${externalPath}`,
          name,
          content,
          updatedAt: Date.now(),
          externalPath,
          relativePath: name,
        });
      } else {
        const active = incoming.get(externalPath)!;
        incoming.set(externalPath, { ...active, name, content, updatedAt: Date.now() });
      }
      appLog(
        'storage',
        'External project loaded: root=' + (projectRoot || '(unknown)') +
          ', files=' + incoming.size +
          ', db/crud.py=' + ([...incoming.values()].some((file) => (file.relativePath || '').toLowerCase() === 'db/crud.py') ? 'present' : 'missing')
      );
      const projectPrefix = validRoot ? `${projectRoot}/` : '';
      const existing = filesRef.current.filter((file) =>
        !file.externalPath || !projectPrefix || !file.externalPath.startsWith(projectPrefix)
      );
      const next = [...existing, ...incoming.values()];
      filesRef.current = next;
      setFiles(next);
      const active = incoming.get(externalPath);
      if (active) setActiveFileId(active.id);
      setMobileTab('editor');
      setTabletPaneTab('editor');
      // Keep the editor/terminal workbench split when returning from the
      // general storage browser after opening an external Python file.
      tabletWorkspace.restoreWorkspaceAfterNavigation();
    };
    const onNativeWorkspaceMutated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ snapshotJson?: string }>).detail;
      const raw = detail?.snapshotJson;
      if (!raw || raw.length > 8 * 1024 * 1024) return;
      try {
        const snapshot = JSON.parse(raw) as PersistedIdeSnapshot;
        if (!Array.isArray(snapshot.files) || snapshot.files.length === 0) return;
        const nextFiles = upgradeLegacyDefaultFiles(snapshot.files);
        const validIds = new Set(nextFiles.map((file) => file.id));
        const nextActiveId = snapshot.activeFileId && validIds.has(snapshot.activeFileId)
          ? snapshot.activeFileId
          : nextFiles[0].id;
        const nextHistory = Array.isArray(snapshot.editorHistoryIds)
          ? snapshot.editorHistoryIds.filter((id): id is string => typeof id === 'string' && validIds.has(id))
          : [];
        setFiles(nextFiles);
        setActiveFileId(nextActiveId);
        setEditorHistoryIds(nextHistory.length > 0 ? nextHistory : [nextActiveId]);
      } catch {
        // Ignore malformed native events; the current React-owned workspace remains intact.
      }
    };
    window.addEventListener('droidpy-native-select-file', onNativeWorkspaceSelect);
    window.addEventListener('droidpy-open-external-python', onExternalPythonFileOpen);
    window.addEventListener('droidpy-native-workspace-mutated', onNativeWorkspaceMutated);
    return () => {
      window.removeEventListener('droidpy-native-select-file', onNativeWorkspaceSelect);
      window.removeEventListener('droidpy-open-external-python', onExternalPythonFileOpen);
      window.removeEventListener('droidpy-native-workspace-mutated', onNativeWorkspaceMutated);
    };
  }, []);

  useEffect(() => {
    const onNativeCookies = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        url?: string;
        userAgent?: string;
        cookieHeader?: string;
        capturedAt?: number;
      }>).detail;
      if (!detail) return;
      const incomingCookies = detail.cookieHeader ? parseCookieHeaderPairs(detail.cookieHeader) : [];
      const prev = crawlerSessionRef.current;
      const nextSession: CrawlerSessionData = {
        url: detail.url || prev.url,
        userAgent: detail.userAgent || prev.userAgent,
        cookies: mergeCookieLists(prev.cookies, incomingCookies),
        extraHeaders: prev.extraHeaders,
        capturedAt: detail.capturedAt || Date.now(),
      };
      setCrawlerSession(nextSession);
      handleSaveWorkspaceFile('cookies.json', buildCookiesJsonContent(nextSession), false);
      showToast(t('brw_toast_native_captured', { count: incomingCookies.length }));
    };

    window.addEventListener('droidpy-native-cookies', onNativeCookies);
    return () => window.removeEventListener('droidpy-native-cookies', onNativeCookies);
  }, [handleSaveWorkspaceFile, showToast, t]);

  const handleUpdateSettings = useCallback((patch: Partial<EditorSettings>) => {
    if (patch.autoUpdatePackages !== undefined) {
      setAutoUpdatePackagesPref(patch.autoUpdatePackages);
    }
    if (patch.githubRepo !== undefined) {
      const cleaned = saveGithubRepo(patch.githubRepo);
      setGithubRepo(cleaned);
    }
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    window.__droidpyApplyNativeSettings = (rawPatch: string) => {
      try {
        const patch = JSON.parse(rawPatch) as Partial<EditorSettings>;
        handleUpdateSettings(patch);
      } catch {
        console.warn('[DroidPy] Rejected malformed native settings update');
      }
    };
    return () => { delete window.__droidpyApplyNativeSettings; };
  }, [handleUpdateSettings]);

  const handleResetWorkspace = useCallback(() => {
    setFiles(DEFAULT_FILES);
    setActiveFileId(DEFAULT_FILES[0].id);
    showToast(t('toast_workspace_reset'));
  }, [showToast, t]);

  const handleInstallPackage = useCallback(
    async (pkgName: string) => {
      if (pyodidePackageOperationLockRef.current) {
        showToast(t('cta_running'));
        return;
      }
      pyodidePackageOperationLockRef.current = true;
      setActivePyodidePackage(pkgName);
      appLog('package', `Installing Pyodide package: ${pkgName}`);
      try {
        const list = await installPyPackage(pkgName, callbacksRef.current);
        setInstalledPackages(list);
        const cleanPkg = pkgName.split(/[=<>!~]/)[0].trim();
        if (cleanPkg) {
          const normInstalled = normalizePyPkgName(cleanPkg);
          setSandboxPackages((prev) => (prev.includes(cleanPkg) ? prev : [...prev, cleanPkg]));
          setOutdatedPyPackages((prev) =>
            prev.filter((p) => normalizePyPkgName(p.name) !== normInstalled)
          );
        }
        appLog('package', `Installed Pyodide package: ${pkgName}`);
        showToast(t('toast_pkg_ok', { pkg: pkgName }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendEntry('stderr', `${t('toast_pkg_fail', { pkg: pkgName })}: ${msg}`);
        appLog('package', `Failed installing Pyodide package ${pkgName}: ${msg}`, { level: 'error' });
        showToast(t('toast_pkg_fail', { pkg: pkgName }));
      } finally {
        setActivePyodidePackage(null);
        pyodidePackageOperationLockRef.current = false;
      }
    },
    [appendEntry, showToast, t]
  );

  const handleUninstallPyPackage = useCallback(
    async (pkgName: string) => {
      const norm = normalizePyPkgName(pkgName);
      if (!norm || PYODIDE_CORE_PACKAGES.has(norm)) {
        showToast(t('pkg_uninstall_core_err'));
        return;
      }
      if (pyodidePackageOperationLockRef.current) {
        showToast(t('cta_running'));
        return;
      }
      pyodidePackageOperationLockRef.current = true;
      appLog('package', `Uninstalling Pyodide package: ${pkgName}`);
      try {
        const list = await uninstallPyPackage(pkgName, callbacksRef.current);
        setInstalledPackages(list);
        setSandboxPackages((prev) => prev.filter((p) => normalizePyPkgName(p) !== norm));
        setOutdatedPyPackages((prev) => prev.filter((p) => normalizePyPkgName(p.name) !== norm));
        appLog('package', `Uninstalled Pyodide package: ${pkgName}`);
        showToast(t('pkg_uninstalled_toast', { pkg: pkgName }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendEntry('stderr', msg);
        appLog('package', `Failed uninstalling Pyodide package ${pkgName}: ${msg}`, { level: 'error' });
        showToast(msg);
      } finally {
        pyodidePackageOperationLockRef.current = false;
      }
    },
    [appendEntry, showToast, t]
  );

  const handleRefreshPackages = useCallback(async () => {
    if (pyodidePackageOperationLockRef.current) return;
    pyodidePackageOperationLockRef.current = true;
    try {
      const list = await listPyPackages(callbacksRef.current);
      setInstalledPackages(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('pkg_loaded_empty'));
    } finally {
      pyodidePackageOperationLockRef.current = false;
    }
  }, [showToast, t]);

  const handleUpgradePyPackage = useCallback(
    async (pkgName: string) => {
      if (pyodidePackageOperationLockRef.current) {
        showToast(t('cta_running'));
        return;
      }
      pyodidePackageOperationLockRef.current = true;
      setUpgradingPyPackages(true);
      appLog('package', `Upgrading Pyodide package: ${pkgName}`);
      try {
        const normPkg = normalizePyPkgName(pkgName);
        const targetInfo = outdatedPyPackages.find(
          (p) => normalizePyPkgName(p.name) === normPkg
        );
        const list = await upgradePyPackage(pkgName, callbacksRef.current, targetInfo?.latestVersion);
        setInstalledPackages(list);
        setOutdatedPyPackages((prev) =>
          prev.filter((p) => normalizePyPkgName(p.name) !== normPkg)
        );
        appLog('package', `Upgraded Pyodide package: ${pkgName}`);
        showToast(t('pkg_upgraded_toast', { count: 1 }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendEntry('stderr', `${t('toast_pkg_fail', { pkg: pkgName })}: ${msg}`);
        appLog('package', `Upgrade failed (${pkgName}): ${msg}`, { level: 'error' });
        showToast(t('toast_pkg_fail', { pkg: pkgName }));
      } finally {
        setUpgradingPyPackages(false);
        pyodidePackageOperationLockRef.current = false;
      }
    },
    [outdatedPyPackages, appendEntry, showToast, t]
  );

  const handleCheckAndUpgradeAllPy = useCallback(async () => {
    if (checkingOutdatedPkgs || upgradingPyPackages || pyodidePackageOperationLockRef.current) return;
    pyodidePackageOperationLockRef.current = true;
    setCheckingOutdatedPkgs(true);
    try {
      const currentList = await listPyPackages(callbacksRef.current);
      setInstalledPackages(currentList);
      const outdated = await checkOutdatedPyPackages(currentList);
      setOutdatedPyPackages(outdated);
      if (outdated.length === 0) {
        showToast(t('pkg_up_to_date'));
        appLog('package', 'Checked Pyodide packages: all up to date');
        return;
      }
      setUpgradingPyPackages(true);
      appLog('package', `Upgrading ${outdated.length} outdated Pyodide package(s): ${outdated.map((o) => o.name).join(', ')}`);
      const nextList = await upgradeAllPyPackages(outdated, callbacksRef.current);
      setInstalledPackages(nextList);
      setOutdatedPyPackages([]);
      showToast(t('pkg_upgraded_toast', { count: outdated.length }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendEntry('stderr', msg);
      showToast(msg);
    } finally {
      setCheckingOutdatedPkgs(false);
      setUpgradingPyPackages(false);
      pyodidePackageOperationLockRef.current = false;
    }
  }, [checkingOutdatedPkgs, upgradingPyPackages, appendEntry, showToast, t]);

  const handleCheckTermuxOutdated = useCallback(async () => {
    if (
      termuxConnectionState !== 'connected' ||
      termuxHealth?.hasPython === false ||
      checkingTermuxOutdated ||
      termuxRunning ||
      termuxOperationLockRef.current ||
      termuxScriptStartLockRef.current
    ) {
      return;
    }
    termuxOperationLockRef.current = true;
    setCheckingTermuxOutdated(true);
    try {
      const res = await execTermuxShell(termuxConfigRef.current, 'pip list --outdated --format=json');
      const outdated = parseOutdatedPipJson(res.stdout || '', termuxHealth?.installedPkgPackages);
      setOutdatedTermuxPips(outdated);
      appLog('package', `Checked Termux pip outdated packages: ${outdated.length}`);
      if (outdated.length === 0) {
        showToast(t('pkg_up_to_date'));
      }
    } catch {
      // ignore check error
    } finally {
      setCheckingTermuxOutdated(false);
      termuxOperationLockRef.current = false;
    }
  }, [termuxConnectionState, termuxHealth?.hasPython, termuxHealth?.installedPkgPackages, checkingTermuxOutdated, termuxRunning, showToast, t]);

  const handleUninstallInTermux = useCallback(
    async (mode: 'pip' | 'pkg', target: string) => {
      if (termuxRunning || termuxOperationLockRef.current || termuxScriptStartLockRef.current) {
        showToast(t('cta_running'));
        return;
      }
      const cmd = buildTermuxUninstallCommand(mode, target, termuxHealth?.installedPkgPackages);
      if (!cmd) {
        showToast(t('pkg_uninstall_core_err'));
        return;
      }
      termuxOperationLockRef.current = true;
      focusOutputPane('terminal');
      setTermuxRunning(true);
      setRunStartedAt(Date.now());
      setTermuxError(null);
      appendEntry('repl-in', `$ ${cmd}`);
      appLog('package', `Termux uninstall start: ${cmd}`);
      const streamId = makeId();
      let tailBuf = '';
      const tailAnsiBuf = createAnsiStreamBuffer();
      try {
        const res = await streamShellInTermux(termuxConfig, cmd, {
          onChunk: (chunk) => {
            appendStreamChunk(streamId, chunk);
            const cleanChunk = stripAnsi(tailAnsiBuf.push(chunk));
            if (cleanChunk) {
              tailBuf = (tailBuf + cleanChunk).slice(-1200);
            }
          },
        });
        const remTail = stripAnsi(tailAnsiBuf.flush());
        if (remTail) {
          tailBuf = (tailBuf + remTail).slice(-1200);
        }
        flushStreamChunk(streamId);
        setTermuxConnectionState('connected');
        setLastDurationMs(res.durationMs);
        if (res.exitCode === 0) {
          if (mode === 'pip') {
            const removedNorms = new Set(
              target
                .split(/\s+/)
                .map((s) => normalizeTermuxPkgName(s))
                .filter(Boolean)
            );
            setOutdatedTermuxPips((prev) =>
              prev.filter((item) => !removedNorms.has(normalizeTermuxPkgName(item.name)))
            );
          }
          appLog('package', `Termux uninstall succeeded: ${cmd} (${formatDurationHMS(res.durationMs)})`);
          showToast(t('pkg_uninstalled_toast', { pkg: target }));
        } else {
          appendEntry('stderr', t('log_termux_exit', { code: res.exitCode }));
          appLog('package', `Termux uninstall failed: ${cmd} (exit=${res.exitCode})`, {
            level: 'error',
            detail: tailBuf.trim() || undefined,
          });
          showToast(t('toast_termux_install_err', { pkg: target, code: res.exitCode }));
        }
      } catch (err) {
        flushStreamChunk(streamId);
        const msg = err instanceof Error ? err.message : String(err);
        setTermuxConnectionState('error');
        setTermuxError(msg);
        appendEntry('stderr', msg);
        appLog('package', `Termux uninstall error (${cmd}): ${msg}`, { level: 'error' });
        showToast(msg);
      } finally {
        try {
          const health = await checkTermuxHealth(termuxConfig);
          setTermuxHealth(health);
          void refreshBackupStatus(termuxConfig);
        } catch {
          // ignore health refresh failure
        }
        setRunStartedAt(null);
        setTermuxRunning(false);
        termuxOperationLockRef.current = false;
      }
    },
    [termuxRunning, termuxConfig, focusOutputPane, appendEntry, appendStreamChunk, flushStreamChunk, refreshBackupStatus, showToast, t]
  );

  const handleUpgradeAllTermux = useCallback(
    async (kind: 'pip' | 'pkg') => {
      if (termuxRunning || termuxOperationLockRef.current || termuxScriptStartLockRef.current || upgradingTermux) {
        showToast(t('cta_running'));
        return;
      }
      termuxOperationLockRef.current = true;
      setUpgradingTermux(true);
      try {
        if (kind === 'pip') {
          setCheckingTermuxOutdated(true);
          let outdatedTargets: string[] = [];
          try {
            const outRes = await execTermuxShell(
              termuxConfigRef.current,
              'pip list --outdated --format=json'
            );
            const outdated = parseOutdatedPipJson(outRes.stdout || '', termuxHealth?.installedPkgPackages);
            setOutdatedTermuxPips(outdated);
            outdatedTargets = outdated
              .map((item) => item.name)
              .filter((n) => !CORE_TERMUX_PIP_PACKAGES.has(normalizeTermuxPkgName(n)));
          } catch {
            // ignore outdated check failure
          } finally {
            setCheckingTermuxOutdated(false);
          }
          if (outdatedTargets.length === 0) {
            showToast(t('pkg_up_to_date'));
            return;
          }
          const ok = await handleRunShellInTermux(
            buildTermuxPipUpgradeCommand(
              outdatedTargets,
              Boolean(settingsRef.current.pipTrustedHostEmergency),
              termuxHealth?.installedPkgPackages
            ),
            true
          );
          if (ok) {
            setOutdatedTermuxPips([]);
            showToast(t('pkg_upgraded_toast', { count: outdatedTargets.length }));
          }
          return;
        }
        await handleRunShellInTermux(buildTermuxAptUpgradeCommand(), true);
      } finally {
        setUpgradingTermux(false);
        termuxOperationLockRef.current = false;
      }
    },
    [termuxRunning, upgradingTermux, termuxHealth?.installedPkgPackages, handleRunShellInTermux, showToast, t]
  );

  const handleUpgradeSingleTermuxPip = useCallback(
    async (pkg: string) => {
      if (termuxRunning || termuxOperationLockRef.current || termuxScriptStartLockRef.current || upgradingTermux) {
        showToast(t('cta_running'));
        return;
      }
      const clean = pkg.replace(/[^a-zA-Z0-9_.-]/g, '').trim();
      if (!clean) return;
      setUpgradingTermux(true);
      try {
        const hostFlags = settingsRef.current.pipTrustedHostEmergency
          ? ' --trusted-host pypi.org --trusted-host files.pythonhosted.org'
          : '';
        const ok = await handleRunShellInTermux(`pip install --upgrade${hostFlags} ${clean}`);
        if (ok) {
          const normClean = normalizeTermuxPkgName(clean);
          setOutdatedTermuxPips((prev) =>
            prev.filter((item) => normalizeTermuxPkgName(item.name) !== normClean)
          );
        }
      } finally {
        setUpgradingTermux(false);
      }
    },
    [termuxRunning, upgradingTermux, handleRunShellInTermux, showToast, t]
  );

  const handleUpgradeAllPackages = useCallback(async () => {
    if (
      checkingOutdatedPkgs ||
      upgradingPyPackages ||
      pyodidePackageOperationLockRef.current ||
      upgradingTermux ||
      termuxRunning ||
      termuxOperationLockRef.current ||
      termuxScriptStartLockRef.current
    ) {
      showToast(t('cta_running'));
      return;
    }
    let upgradedCount = 0;

    if (pyodideStatus === 'ready') {
      pyodidePackageOperationLockRef.current = true;
      setCheckingOutdatedPkgs(true);
      try {
        const currentList = await listPyPackages(callbacksRef.current);
        setInstalledPackages(currentList);
        const outdated = await checkOutdatedPyPackages(currentList);
        setOutdatedPyPackages(outdated);
        if (outdated.length > 0) {
          setUpgradingPyPackages(true);
          appLog(
            'package',
            `Upgrading ${outdated.length} Pyodide package(s): ${outdated.map((o) => o.name).join(', ')}`
          );
          const nextList = await upgradeAllPyPackages(outdated, callbacksRef.current);
          setInstalledPackages(nextList);
          setOutdatedPyPackages([]);
          upgradedCount += outdated.length;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendEntry('stderr', msg);
      } finally {
        setCheckingOutdatedPkgs(false);
        setUpgradingPyPackages(false);
        pyodidePackageOperationLockRef.current = false;
      }
    }

    if (termuxConnectionState === 'connected') {
      if (termuxRunning || termuxOperationLockRef.current || termuxScriptStartLockRef.current) {
        showToast(t('cta_running'));
        return;
      }
      termuxOperationLockRef.current = true;
      setUpgradingTermux(true);
      try {
        let pipTargets: string[] = [];
        if (termuxHealth?.hasPython !== false) {
          setCheckingTermuxOutdated(true);
          try {
            const outRes = await execTermuxShell(
              termuxConfigRef.current,
              'pip list --outdated --format=json'
            );
            const outdatedPips = parseOutdatedPipJson(outRes.stdout || '', termuxHealth?.installedPkgPackages);
            setOutdatedTermuxPips(outdatedPips);
            pipTargets = outdatedPips
              .map((item) => item.name)
              .filter((n) => !CORE_TERMUX_PIP_PACKAGES.has(normalizeTermuxPkgName(n)));
          } catch {
            // ignore pip outdated check failure and continue apt upgrade
          } finally {
            setCheckingTermuxOutdated(false);
          }
        }
        const cmds: string[] = [];
        if (pipTargets.length > 0) {
          cmds.push(
            buildTermuxPipUpgradeCommand(
              pipTargets,
              Boolean(settingsRef.current.pipTrustedHostEmergency),
              termuxHealth?.installedPkgPackages
            )
          );
        }
        cmds.push(buildTermuxAptUpgradeCommand());
        const ok = await handleRunShellInTermux(cmds.join(' && '), true);
        if (ok) {
          if (pipTargets.length > 0) {
            upgradedCount += pipTargets.length;
          }
          setOutdatedTermuxPips([]);
        }
      } finally {
        setUpgradingTermux(false);
        termuxOperationLockRef.current = false;
      }
    }

    if (upgradedCount > 0) {
      showToast(t('pkg_upgraded_toast', { count: upgradedCount }));
    } else {
      showToast(t('pkg_up_to_date'));
    }
  }, [
    checkingOutdatedPkgs,
    upgradingPyPackages,
    upgradingTermux,
    termuxRunning,
    pyodideStatus,
    termuxConnectionState,
    termuxHealth?.hasPython,
    termuxHealth?.installedPkgPackages,
    handleRunShellInTermux,
    appendEntry,
    showToast,
    t,
  ]);

  const handleCheckAppUpdates = useCallback(
    async (repoOverride?: string, silent = false) => {
      setCheckingAppUpdate(true);
      try {
        const result = await checkForAppUpdates(
          repoOverride ?? githubRepo,
          termuxConfigRef.current,
          termuxConnectionState === 'connected'
        );
        setAppUpdateResult(result);
        if (result.hasUpdate && result.latest) {
          setUpdateBannerDismissed(false);
          appLog('lifecycle', `New DroidPy version detected: v${result.latest.version}`);
          if (!silent) {
            showToast(t('upd_found_title', { ver: result.latest.version }));
          }
        } else if (!silent) {
          if (result.error) {
            showToast(t('upd_fetch_err', { msg: result.error }));
          } else if (result.repoSlug) {
            showToast(t('upd_up_to_date'));
          }
        }
      } finally {
        setCheckingAppUpdate(false);
      }
    },
    [githubRepo, termuxConnectionState, showToast, t]
  );

  useEffect(() => {
    if (!isOnline || !githubRepo) return;
    const timer = window.setTimeout(() => {
      void handleCheckAppUpdates(githubRepo, true);
    }, 2200);
    return () => window.clearTimeout(timer);
    // Run silent version check on initial startup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      pyodideStatus !== 'ready' ||
      !startupAutoUpdateEnabledRef.current ||
      !isOnline ||
      autoUpdatePyRanRef.current ||
      Date.now() - appLaunchedAtRef.current > 90_000
    ) {
      return;
    }
    autoUpdatePyRanRef.current = true;
    const timer = window.setTimeout(async () => {
      try {
        const list = await listPyPackages(callbacksRef.current);
        setInstalledPackages(list);
        const outdated = await checkOutdatedPyPackages(list);
        setOutdatedPyPackages(outdated);
        if (outdated.length > 0) {
          appLog('package', `Startup auto-updating ${outdated.length} Pyodide package(s): ${outdated.map((o) => o.name).join(', ')}`);
          setUpgradingPyPackages(true);
          const next = await upgradeAllPyPackages(outdated, callbacksRef.current);
          setInstalledPackages(next);
          setOutdatedPyPackages([]);
          showToast(t('pkg_upgraded_toast', { count: outdated.length }));
        }
      } catch {
        // silent background check
      } finally {
        setUpgradingPyPackages(false);
      }
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [pyodideStatus, isOnline, showToast, t]);

  useEffect(() => {
    if (
      termuxConnectionState !== 'connected' ||
      termuxHealth?.hasPython === false ||
      !startupAutoUpdateEnabledRef.current ||
      !isOnline ||
      autoUpdateTermuxRanRef.current ||
      Date.now() - appLaunchedAtRef.current > 90_000
    ) {
      return;
    }
    const userPips = (termuxHealth?.installedPipPackages ?? []).filter(
      (p) => !CORE_TERMUX_PIP_PACKAGES.has(normalizeTermuxPkgName(p))
    );
    if (userPips.length === 0) return;
    autoUpdateTermuxRanRef.current = true;
    const timer = window.setTimeout(async () => {
      if (termuxRunning || termuxOperationLockRef.current || termuxScriptStartLockRef.current) return;
      termuxOperationLockRef.current = true;
      setUpgradingTermux(true);
      const streamId = makeId();
      try {
        const outRes = await execTermuxShell(
          termuxConfigRef.current,
          'pip list --outdated --format=json'
        );
        const outdated = parseOutdatedPipJson(outRes.stdout || '', termuxHealth?.installedPkgPackages);
        setOutdatedTermuxPips(outdated);
        const targetNames = outdated
          .map((item) => item.name)
          .filter((name) => !CORE_TERMUX_PIP_PACKAGES.has(normalizeTermuxPkgName(name)));
        if (targetNames.length === 0) {
          appLog('package', 'Startup Termux pip check: all packages are already latest');
          return;
        }
        const cmd = buildTermuxPipUpgradeCommand(
          targetNames,
          Boolean(settingsRef.current.pipTrustedHostEmergency),
          termuxHealth?.installedPkgPackages
        );
        appLog('package', `Startup auto-updating Termux pip packages: ${targetNames.join(', ')}`);
        const res = await streamShellInTermux(termuxConfigRef.current, cmd, {
          onChunk: (chunk) => appendStreamChunk(streamId, chunk),
        });
        flushStreamChunk(streamId);
        if (res.exitCode === 0) {
          setOutdatedTermuxPips([]);
          appLog('package', `Startup Termux pip upgrade finished (${formatDurationHMS(res.durationMs)})`);
          const nextHealth = await checkTermuxHealth(termuxConfigRef.current).catch(() => null);
          if (nextHealth) setTermuxHealth(nextHealth);
          void refreshBackupStatus(termuxConfigRef.current);
        }
      } catch {
        flushStreamChunk(streamId);
        // silent background failure
      } finally {
        setUpgradingTermux(false);
        termuxOperationLockRef.current = false;
      }
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [termuxConnectionState, termuxHealth, isOnline, termuxRunning, appendStreamChunk, flushStreamChunk, refreshBackupStatus]);

  const handleFormatActiveFile = useCallback(() => {
    const ok = editorRef.current?.formatCode();
    if (ok) {
      showToast(t('toast_formatted', { name: activeFile.name }));
    }
  }, [activeFile.name, showToast, t]);

  const handleGenerateRequirements = useCallback(() => {
    const ignored = new Set(['micropip', 'packaging', 'pyodide-http', 'pyodide', 'droid', 'sys', 'os', 'math', 'json', 'time', 'random', 'asyncio', 'urllib']);
    const userMods = new Set(
      files.filter((f) => f.name.endsWith('.py')).map((f) => f.name.slice(0, -3).toLowerCase())
    );
    const lines = new Set<string>();
    for (const pkg of installedPackages) {
      if (!ignored.has(pkg.name.toLowerCase())) {
        lines.add(`${pkg.name}==${pkg.version}`);
      }
    }
    const importAlias: Record<string, string> = { bs4: 'beautifulsoup4', PIL: 'pillow', cv2: 'opencv-python', sklearn: 'scikit-learn' };
    for (const f of files) {
      if (!f.name.endsWith('.py')) continue;
      const matches = f.content.matchAll(/^(?:from|import)\s+([a-zA-Z0-9_]+)/gm);
      for (const m of matches) {
        const mod = m[1];
        if (ignored.has(mod.toLowerCase()) || userMods.has(mod.toLowerCase())) continue;
        const pkgName = importAlias[mod] ?? mod;
        const alreadyPinned = Array.from(lines).some((l) => l.toLowerCase().startsWith(`${pkgName.toLowerCase()}==`));
        if (!alreadyPinned && ['requests', 'beautifulsoup4', 'httpx', 'lxml', 'numpy', 'pandas', 'matplotlib', 'scipy', 'sympy', 'pillow', 'fastapi'].includes(pkgName.toLowerCase())) {
          lines.add(pkgName);
        }
      }
    }
    const content = Array.from(lines).sort().join('\n') + (lines.size > 0 ? '\n' : '');
    setFiles((prev) => {
      const idx = prev.findIndex((f) => f.name.toLowerCase() === 'requirements.txt');
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], content, updatedAt: Date.now() };
        return next;
      }
      return [...prev, { id: makeId(), name: 'requirements.txt', content, updatedAt: Date.now() }];
    });
    showToast(t('toast_req_generated', { count: lines.size }));
  }, [files, installedPackages, showToast, t]);

  const handleInstallRequirements = useCallback(async () => {
    const reqFile = files.find((f) => f.name.toLowerCase() === 'requirements.txt');
    if (!reqFile) {
      showToast(t('toast_req_missing'));
      return;
    }
    const pkgs = reqFile.content
      .split('\n')
      .map((l) => l.replace(/#.*$/, '').trim())
      .filter(Boolean);
    if (pkgs.length === 0) {
      showToast(t('toast_req_missing'));
      return;
    }
    showToast(t('toast_req_installing', { count: pkgs.length }));
    if (executionEngine === 'termux' || termuxConnectionState === 'connected') {
      await handleInstallInTermux('pip', pkgs.join(' '));
      return;
    }
    for (const pkg of pkgs) {
      const bare = pkg.split(/[=<>!~]/)[0].trim();
      if (bare) {
        await handleInstallPackage(bare);
      }
    }
  }, [files, executionEngine, termuxConnectionState, handleInstallInTermux, handleInstallPackage, showToast, t]);

  useEffect(() => {
    if (
      settingsWorkspaceOpen &&
      settingsWorkspaceSection === 'packages' &&
      pyodideStatus === 'ready' &&
      installedPackages.length === 0
    ) {
      void handleRefreshPackages();
    }
  }, [settingsWorkspaceOpen, settingsWorkspaceSection, pyodideStatus, installedPackages.length, handleRefreshPackages]);

  const isRunning = pyodideStatus === 'running' || termuxRunning;
  const isCoreLoading = executionEngine === 'pyodide' && pyodideStatus === 'loading';

  const openSettingsWorkspace = useCallback((sec: SettingsWorkspaceSection = 'termux') => {
    if (window.DroidPyNative?.isNativeApp?.() && window.DroidPyNative.openNativeSettings) {
      window.DroidPyNative.openNativeSettings(JSON.stringify(settings));
      return;
    }
    setSettingsWorkspaceSection(sec);
    setSettingsWorkspaceOpen(true);
  }, [settings]);

  const activeThemeMeta = getThemeMeta(settings.theme);
  const is3dBgActive = settings.enable3dBg !== false;
  // Keep the slider's 0–100 value as the actual alpha mapping:
  // 0 = opaque theme canvas, 100 = fully transparent.
  const workspaceSurfaceAlpha =
    1 - Math.min(100, Math.max(0, settings.workspaceTransparency ?? 35)) / 100;

  return (
    <I18nProvider
      locale={settings.locale}
      onChangeLocale={(loc) => handleUpdateSettings({ locale: loc })}
    >
      <div
        style={{
          height: 'var(--droidpy-viewport-height, 100dvh)',
          // Concrete rgba keeps the slider compatible with older Android WebViews.
          '--ide-workspace-surface': hexToRgba(
            activeThemeMeta.swatchBg,
            is3dBgActive ? workspaceSurfaceAlpha : 1
          ),
          '--ide-sheet-bg': hexToRgba(activeThemeMeta.swatchBg, workspaceSurfaceAlpha),
        } as CSSProperties}
        className={`h-dvh droidpy-edge-safe flex flex-col ${
          is3dBgActive ? 'bg-transparent' : 'bg-[var(--ide-bg)]'
        } text-[var(--ide-text)] overflow-hidden relative`}
      >
      <DynamicAtmosphere3D
        enabled={is3dBgActive}
        mode={settings.atmosphere3dMode ?? 'auto'}
        themeId={settings.theme}
        isDarkTheme={activeThemeMeta.isDark}
        accentHex={activeThemeMeta.swatchAccent}
        bgHex={activeThemeMeta.swatchBg}
      />

      {/* One continuous translucent paper surface covers the full viewport, including both headers and navigation. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-[1] ${
          is3dBgActive && deviceClass === 'tablet' && isLandscape && tabletSplit ? 'tablet-landscape-split-paper' : ''
        }`}
        // Apply the current alpha directly to the visible paper layer instead of
        // relying on inherited CSS variables for the primary transparency effect.
        style={{
          backgroundColor: is3dBgActive
            ? (deviceClass === 'tablet' && isLandscape && tabletSplit
                ? 'transparent'
                : hexToRgba(activeThemeMeta.swatchBg, workspaceSurfaceAlpha))
            : 'var(--ide-surface)',
        }}
      >
        {is3dBgActive && deviceClass === 'tablet' && isLandscape && tabletSplit && (
          <>
            {/* Keep the alpha-matched side paper as ordinary surfaces; the center SVG
                supplies a precisely rounded 1.5 mm transparent channel at 8% / 92%. */}
            <span
              className="absolute inset-y-0 left-0"
              style={{
                width: 'calc(var(--tablet-divider-center, 50vw) - 0.75mm)',
                backgroundColor: hexToRgba(activeThemeMeta.swatchBg, workspaceSurfaceAlpha),
              }}
            />
            <span
              className="absolute inset-y-0 right-0"
              style={{
                left: 'calc(var(--tablet-divider-center, 50vw) + 0.75mm)',
                backgroundColor: hexToRgba(activeThemeMeta.swatchBg, workspaceSurfaceAlpha),
              }}
            />
            {/* A single even-odd SVG path paints the paper around a capsule-shaped
                opening. Avoiding an SVG luminance mask reduces Android WebView's
                intermediate mask compositing at the two rounded ends. */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute"
              viewBox="0 0 1.5 100"
              preserveAspectRatio="none"
              style={{
                left: 'calc(var(--tablet-divider-center, 50vw) - 0.75mm)',
                top: 0,
                width: '1.5mm',
                height: '100%',
                overflow: 'visible',
              }}
            >
              <path
                d="M0 0H1.5V100H0Z M0.75 8 A0.75 0.75 0 0 0 0 8.75 V91.25 A0.75 0.75 0 0 0 1.5 91.25 V8.75 A0.75 0.75 0 0 0 0.75 8Z"
                fill={hexToRgba(activeThemeMeta.swatchBg, workspaceSurfaceAlpha)}
                fillRule="evenodd"
              />
            </svg>
          </>
        )}
      </div>

      {/* Tablet workspace header: workspace navigation, split layout and shared execution controls. */}
      {deviceClass === 'tablet' && isLandscape && (
        <WorkspaceHeader
          variant="tablet"
          nativeTabletChrome={isNativeTabletChrome}
          activeTab={tabletPaneTab === 'terminal' ? 'console' : tabletPaneTab}
          labels={{
            editor: t('mob_editor'),
            console: t('mob_console'),
            files: t('mob_files'),
            browser: t('mob_browser'),
            settings: t('neg_title'),
            openSettings: t('neg_open_aria'),
            splitView: t('tab_split_view'),
            focusEditor: t('tab_focus_editor'),
          }}
          onNavigate={(destination) => {
            setScriptExamplesVisible(false);
            tabletWorkspace.navigate(destination);
          }}
          onOpenSettings={() => openSettingsWorkspace('termux')}
          tabletSplit={tabletSplit}
          onToggleSplit={tabletWorkspace.toggleSplit}
          execution={{
            pendingInput: pendingInputPrompt !== null,
            termuxStopping,
            termuxRunning,
            termuxScriptRunning,
            termuxPauseBusy,
            termuxPaused,
            isRunning,
            isCoreLoading,
            labels: {
              cancelInput: t('cta_abort_input'),
              stopping: '停止中',
              pause: '暫停',
              resume: '繼續',
              stop: '停止',
              loading: t('cta_loading_core'),
              running: t('cta_running'),
              run: '執行',
            },
            onCancelInput: handleCancelInput,
            onTogglePause: () => void handleToggleTermuxPause(),
            onStop: () => void handleStopTermux('tablet-header'),
            onRun: () => void handleRunCode(),
          }}
        />

      )}

      {/* Phone workspace header: contextual destination and shared execution controls. */}
      {isPhoneLayout && (
        <div data-legacy-workspace-chrome="true">
        <WorkspaceHeader
          variant="phone"
          activeTab={mobileTab}
          labels={{
            editor: t('mob_editor'),
            console: t('mob_console'),
            files: t('mob_files'),
            browser: t('mob_browser'),
            settings: t('neg_title'),
            openSettings: t('neg_open_aria'),
            splitView: t('tab_split_view'),
            focusEditor: t('tab_focus_editor'),
          }}
          onOpenSettings={() => openSettingsWorkspace('termux')}
          execution={{
            pendingInput: pendingInputPrompt !== null,
            termuxStopping,
            termuxRunning,
            termuxScriptRunning,
            termuxPauseBusy,
            termuxPaused,
            isRunning,
            isCoreLoading,
            labels: {
              cancelInput: t('cta_abort_short'),
              stopping: '停止中',
              pause: '暫停',
              resume: '繼續',
              stop: t('cta_stop_short'),
              loading: t('cta_loading_short'),
              running: t('cta_running'),
              run: t('cta_run_short'),
            },
            onCancelInput: handleCancelInput,
            onTogglePause: () => void handleToggleTermuxPause(),
            onStop: () => void handleStopTermux('phone-header'),
            onRun: () => void handleRunCode(),
          }}
        />
        </div>
      )}

      {/* Backed-up package recovery is a top-layer prompt so workspace content cannot bury it. */}
      {!dismissedBackupBanner &&
        backupStatus &&
        backupStatus.hasBackup &&
        ((backupStatus.missingPipPackages?.length ?? 0) > 0 ||
          (backupStatus.missingPkgPackages?.length ?? 0) > 0) && (
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="droidpy-package-recovery-title"
            aria-describedby="droidpy-package-recovery-description"
          >
            <section className="w-full max-w-md rounded-2xl border border-[var(--ide-border)] bg-[var(--ide-surface)] text-[var(--ide-text)] shadow-2xl p-5">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-[var(--ide-accent)]/12 text-[var(--ide-accent-text)]">
                  <Download className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 id="droidpy-package-recovery-title" className="text-base font-semibold leading-snug">
                    {t('backup_banner_title')}
                  </h2>
                  <p id="droidpy-package-recovery-description" className="mt-1.5 text-sm leading-relaxed text-[var(--ide-text-muted)]">
                    {t('backup_banner_desc', {
                      pipCount: backupStatus.missingPipPackages?.length ?? 0,
                      pkgCount: backupStatus.missingPkgPackages?.length ?? 0,
                    })}
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-[var(--ide-panel)] px-3.5 py-3">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-[var(--ide-text-muted)]">{t('backup_apt_count')}</span>
                  <span className="font-semibold tabular-nums">{backupStatus.missingPkgPackages?.length ?? 0}</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-3 text-sm">
                  <span className="text-[var(--ide-text-muted)]">{t('backup_pip_count')}</span>
                  <span className="font-semibold tabular-nums">{backupStatus.missingPipPackages?.length ?? 0}</span>
                </div>
              </div>

              <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDismissedBackupBanner(true)}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--ide-border)] text-sm font-medium hover:bg-[var(--ide-hover)]"
                >
                  {t('backup_prompt_later')}
                </button>
                <button
                  type="button"
                  disabled={restoringBackup || termuxRunning}
                  onClick={() => {
                    setDismissedBackupBanner(true);
                    void handleRestoreBackedUpPackages();
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--ide-accent)] hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  {restoringBackup ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{restoringBackup ? t('backup_restoring_btn') : t('backup_restore_btn')}</span>
                </button>
              </div>
            </section>
          </div>
        )}

      {/* Main Content Area (Mobile & Tablet Only) */}
      <main data-legacy-workspace-content="true" data-active-workspace={isPhoneLayout ? mobileTab : tabletPaneTab} className="relative z-10 flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden bg-transparent">
        {deviceClass === 'tablet' && isLandscape ? (
          <TabletSplitLayout split={tabletSplit} orientation="horizontal">
            {/* Tablet Primary Editor Pane */}
            {(tabletSplit || tabletPaneTab === 'editor') && (
            <section
              className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
              // The full-screen paper layer is the sole transparency surface.
              // Keep tablet panes transparent to avoid compositing alpha twice.
            >
              <div className="flex h-9 min-h-9 items-center justify-between gap-2 px-2 py-0 bg-transparent shrink-0">
                <div className="min-w-0 flex-1 flex items-center gap-2 overflow-hidden px-1">
                  <Code2 className="w-4 h-4 shrink-0 text-[var(--ide-accent-text)]" />
                  <span className="min-w-0 truncate text-xs font-mono text-[var(--ide-text)]" title={activeFile.name}>
                    {t('editor_current_file', { name: activeFile.name })}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0" aria-label="Editor tools">
                  {window.DroidPyNative?.isNativeApp?.() && (
                    <button
                      type="button"
                      onClick={requestNativeCreateFile}
                      aria-label="新增 Python 檔案"
                      title="新增 Python 檔案"
                      className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl text-[var(--ide-text-muted)] transition-colors hover:text-[var(--ide-accent-text)] hover:bg-[var(--ide-accent-soft)]"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleFormatActiveFile}
                    aria-label={t('toolbar_format_title')}
                    title={t('toolbar_format_title')}
                    className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl text-[var(--ide-text-muted)] transition-colors hover:text-[var(--ide-accent-text)] hover:bg-[var(--ide-accent-soft)]"
                  >
                    <AlignLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => editorRef.current?.openSearch()}
                    data-dp-search-trigger="true"
                    aria-label={t('toolbar_search_title')}
                    title={t('toolbar_search_title')}
                    className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl text-[var(--ide-text-muted)] transition-colors hover:text-[var(--ide-accent-text)] hover:bg-[var(--ide-accent-soft)]"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScriptExamplesVisible(true);
                    }}
                    aria-label={t('files_templates_btn')}
                    title={t('files_templates_btn')}
                    className="min-h-[40px] min-w-[40px] p-1 inline-flex items-center justify-center rounded-md text-[var(--ide-text-muted)] hover:text-[var(--ide-text)]"
                  >
                    <BookOpen className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateSettings({ showSymbolBar: !settings.showSymbolBar })}
                    aria-label={t('toolbar_symbol_bar_title')}
                    title={t('toolbar_symbol_bar_title')}
                    aria-pressed={settings.showSymbolBar}
                    className={`h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl transition-colors ${
                      settings.showSymbolBar
                        ? 'text-[var(--ide-accent-text)]'
                        : 'text-[var(--ide-text-muted)]'
                    }`}
                  >
                    <Keyboard className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-end px-2 h-6 bg-transparent shrink-0">
                <span className="tabular-nums text-[11px] text-[var(--ide-text-muted)] font-mono truncate">
                  {t('status_cursor', { line: cursorPos.line, col: cursorPos.col })}
                </span>
              </div>

              {scriptExamplesVisible ? (
                <ScriptExamplesPanel
                  files={files}
                  onOpenExample={handleOpenExampleFile}
                  onClose={() => setScriptExamplesVisible(false)}
                  onNotify={showToast}
                />
              ) : (
                <CodeEditorSurface
  file={activeFile}
  editorRef={editorRef}
  onChange={handleCodeChange}
  onRunShortcut={handleRunCode}
  onCursorChange={(line, col) => setCursorPos({ line, col })}
  fontSize={settings.fontSize}
  tabSize={settings.tabSize}
  wordWrap={settings.wordWrap}
  theme={settings.theme}
  pyodideReady={pyodideStatus === 'ready'}
  transparentBg={is3dBgActive}
  showSymbolBar={settings.showSymbolBar}
  onInsertSymbol={(txt, offset) => editorRef.current?.insertText(txt, offset)}
  onMoveCursor={(delta) => editorRef.current?.moveCursor(delta)}
  onUndo={() => editorRef.current?.undo()}
  onRedo={() => editorRef.current?.redo()}
/>
              )}
            </section>
            )}

            {/* Tablet Secondary Output / Files / Browser Workspace */}
            {(tabletSplit || tabletPaneTab !== 'editor') && (
              <aside
                className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
                // The full-screen paper layer supplies the shared workspace surface.
              >
                <div className="flex-1 min-h-0 overflow-hidden">
                  <div className={tabletPaneTab === 'terminal' ? 'h-full' : 'hidden'}>
                    <TerminalPanel
                      entries={entries}
                      status={termuxRunning ? 'running' : pyodideStatus}
                      engine={executionEngine}
                      onChangeEngine={setExecutionEngine}
                      termuxConnected={termuxConnectionState === 'connected'}
                      termuxPythonReady={termuxHealth?.hasPython === true && termuxHealth?.hasStoragePermission !== false}
                      embeddedMissingPython={Boolean(termuxHealth?.embedded && termuxHealth.hasPython === false)}
                      runStartedAt={runStartedAt}
                      lastDurationMs={lastDurationMs}
                      pendingInputPrompt={pendingInputPrompt}
                  inputSessionActive={inputSessionActive}
                      onSubmitInput={handleSubmitInput}
                      onRunRepl={handleRunRepl}
                      onSendTermuxStdin={handleSendTermuxStdin}
                      executionBusy={termuxRunning || termuxStopping}

                      onOpenLogs={() => setShowLogsModal(true)}
                      enableSandboxAddon={Boolean(settings.enableSandboxAddon)}
                      isDark={getThemeMeta(settings.theme).isDark}
                      onClear={handleClearTerminal}
                    />
                  </div>
                  <div className={tabletPaneTab === 'files' ? 'h-full' : 'hidden'}>
                    <FileExplorer
                      files={projectFiles}
                      activeFileId={activeFile.id}
                      linkedDirName={linkedDirHandle?.name ?? null}
                      termuxConnected={termuxConnectionState === 'connected'}
                      onPullFromTermux={() => syncFilesFromTermux(true)}
                      onLinkDirectory={handleLinkDirectory}
                      onSaveToDirectory={handleSaveToDirectory}
                      onSelectFile={(id) => setActiveFileId(id)}
                      onCreateFile={handleCreateFile}
                      onRenameFile={handleRenameFile}
                      onDeleteFile={handleDeleteFile}
                      onRestoreFiles={handleRestoreScriptBackup}
                      onSyncBackupSdcard={handleSyncBackupToSdcard}
                      onNotify={showToast}
                    />
                  </div>
                  <div className={tabletPaneTab === 'browser' ? 'h-full' : 'hidden'}>
                    <CrawlerBrowserPanel
                      session={crawlerSession}
                      onChangeSession={setCrawlerSession}
                      termuxConfig={termuxConfig}
                      termuxConnected={termuxConnectionState === 'connected'}
                      onSaveWorkspaceFile={handleSaveWorkspaceFile}
                      onNotify={showToast}
                    />
                  </div>
                </div>
              </aside>
            )}
          </TabletSplitLayout>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div
              className={
                mobileTab === 'editor'
                  ? 'flex-1 min-h-0 flex flex-col overflow-hidden bg-transparent'
                  : 'hidden'
              }
            >
                {/* One compact toolbar row keeps the editor's vertical space for code. */}
                <div className="shrink-0 bg-transparent w-full h-11 flex items-center gap-1 px-2">
                  <div className="min-w-0 flex-1 flex items-center gap-1.5 px-1 overflow-hidden">
                    <Code2 className="w-3.5 h-3.5 shrink-0 text-[var(--ide-accent-text)]" />
                    <span className="min-w-0 truncate text-[11px] font-mono text-[var(--ide-text)]" title={activeFile.name}>
                      {t('editor_current_file', { name: activeFile.name })}
                    </span>
                  </div>
                  <div className="flex items-center gap-0 shrink-0" aria-label="Editor tools">
                    {window.DroidPyNative?.isNativeApp?.() && (
                      <button
                        type="button"
                        onClick={requestNativeCreateFile}
                        aria-label="新增 Python 檔案"
                        title="新增 Python 檔案"
                        className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[var(--ide-text-muted)] hover:text-[var(--ide-accent-text)]"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleFormatActiveFile}
                      aria-label={t('toolbar_format_title')}
                      title={t('toolbar_format_title')}
                      className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[var(--ide-text-muted)] hover:text-[var(--ide-accent-text)]"
                    >
                      <AlignLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => editorRef.current?.openSearch()}
                      data-dp-search-trigger="true"
                      aria-label={t('toolbar_search_title')}
                      title={t('toolbar_search_title')}
                      className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[var(--ide-text-muted)] hover:text-[var(--ide-accent-text)]"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setScriptExamplesVisible(true)}
                      aria-label={t('files_templates_btn')}
                      title={t('files_templates_btn')}
                      className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[var(--ide-text-muted)] hover:text-[var(--ide-accent-text)]"
                    >
                      <BookOpen className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateSettings({ showSymbolBar: !settings.showSymbolBar })}
                      aria-label={t('toolbar_symbol_bar_title')}
                      title={t('toolbar_symbol_bar_title')}
                      aria-pressed={settings.showSymbolBar}
                      className={`h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl transition-colors ${
                        settings.showSymbolBar
                          ? 'text-[var(--ide-accent-text)] bg-[var(--ide-accent-soft)]'
                          : 'text-[var(--ide-text-muted)]'
                      }`}
                    >
                      <Keyboard className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {scriptExamplesVisible ? (
                <ScriptExamplesPanel
                  files={files}
                  onOpenExample={handleOpenExampleFile}
                  onClose={() => setScriptExamplesVisible(false)}
                  onNotify={showToast}
                />
              ) : (
                <CodeEditorSurface
  file={activeFile}
  editorRef={editorRef}
  onChange={handleCodeChange}
  onRunShortcut={handleRunCode}
  onCursorChange={(line, col) => setCursorPos({ line, col })}
  fontSize={settings.fontSize}
  tabSize={settings.tabSize}
  wordWrap={settings.wordWrap}
  theme={settings.theme}
  pyodideReady={pyodideStatus === 'ready'}
  transparentBg={is3dBgActive}
  showSymbolBar={settings.showSymbolBar}
  onInsertSymbol={(txt, offset) => editorRef.current?.insertText(txt, offset)}
  onMoveCursor={(delta) => editorRef.current?.moveCursor(delta)}
  onUndo={() => editorRef.current?.undo()}
  onRedo={() => editorRef.current?.redo()}
/>
              )}
            </div>

            {mobileTab === 'console' && (
              <div className="flex-1 min-h-0 overflow-hidden">
                <TerminalPanel
                  entries={entries}
                  status={termuxRunning ? 'running' : pyodideStatus}
                  engine={executionEngine}
                  onChangeEngine={setExecutionEngine}
                  termuxConnected={termuxConnectionState === 'connected'}
                  termuxPythonReady={termuxHealth?.hasPython === true && termuxHealth?.hasStoragePermission !== false}
                  embeddedMissingPython={Boolean(termuxHealth?.embedded && termuxHealth.hasPython === false)}
                  runStartedAt={runStartedAt}
                  lastDurationMs={lastDurationMs}
                  pendingInputPrompt={pendingInputPrompt}
                  inputSessionActive={inputSessionActive}
                  onSubmitInput={handleSubmitInput}
                  onRunRepl={handleRunRepl}
                  onSendTermuxStdin={handleSendTermuxStdin}
                  executionBusy={termuxRunning || termuxStopping}
                  onOpenLogs={() => setShowLogsModal(true)}
                  enableSandboxAddon={Boolean(settings.enableSandboxAddon)}
                  isDark={getThemeMeta(settings.theme).isDark}
                  onClear={handleClearTerminal}
                />
              </div>
            )}

            <div className={mobileTab === 'browser' ? 'flex-1 min-h-0 overflow-hidden' : 'hidden'}>
              <CrawlerBrowserPanel
                session={crawlerSession}
                onChangeSession={setCrawlerSession}
                termuxConfig={termuxConfig}
                termuxConnected={termuxConnectionState === 'connected'}
                onSaveWorkspaceFile={handleSaveWorkspaceFile}
                onNotify={showToast}
              />
            </div>

            {mobileTab === 'files' && (
              <div className="flex-1 min-h-0 overflow-hidden">
                <FileExplorer
                  files={projectFiles}
                  activeFileId={activeFile.id}
                  showHeaderTitle={false}
                  linkedDirName={linkedDirHandle?.name ?? null}
                  termuxConnected={termuxConnectionState === 'connected'}
                  onPullFromTermux={() => syncFilesFromTermux(true)}
                  onLinkDirectory={handleLinkDirectory}
                  onSaveToDirectory={handleSaveToDirectory}
                  onSelectFile={(id) => {
                    setActiveFileId(id);
                    setMobileTab('editor');
                  }}
                  onCreateFile={handleCreateFile}
                  onRenameFile={handleRenameFile}
                  onDeleteFile={handleDeleteFile}
                  onRestoreFiles={handleRestoreScriptBackup}
                  onSyncBackupSdcard={handleSyncBackupToSdcard}
                  onNotify={showToast}
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* Phone navigation is provided by native Compose in Android builds. */}
      {isPhoneLayout && !window.DroidPyNative?.isNativeApp?.() && (
        <div data-legacy-workspace-chrome="true">
          <WorkspaceNavigation
            variant="phone"
            activeDestination={mobileTab === 'console' ? 'terminal' : mobileTab === 'files' ? 'files' : mobileTab === 'browser' ? 'browser' : 'editor'}
            labels={{
              editor: t('mob_editor'),
              terminal: t('mob_console'),
              files: t('mob_files'),
              browser: t('mob_browser'),
            }}
            onNavigate={navigatePhoneWorkspace}
            ariaLabel={t('nav_workspace')}
          />
        </div>
      )}

      {/* Full-screen Settings workspace, independent of the editor navigation shell. */}
      <SettingsWorkspace
        open={settingsWorkspaceOpen}
        section={settingsWorkspaceSection}
        onChangeSection={setSettingsWorkspaceSection}
        onClose={() => {
          setSettingsWorkspaceOpen(false);
          if (mobileTabRef.current === 'packages') setMobileTab(packageReturnTabRef.current);
        }}
        files={files}
        activeFile={activeFile}
        storagePath={storageBrowserPath}
        onStoragePathChange={setStorageBrowserPath}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onResetWorkspace={handleResetWorkspace}
        pyodideStatus={pyodideStatus}
        installedPackages={installedPackages}
        activePyodidePackage={activePyodidePackage}
        onInstallPackage={handleInstallPackage}
        onRefreshPackages={handleRefreshPackages}
        outdatedPackages={outdatedPyPackages}
        checkingOutdated={checkingOutdatedPkgs}
        upgradingPackages={upgradingPyPackages}
        onUpgradePackage={handleUpgradePyPackage}
        onUninstallPackage={handleUninstallPyPackage}
        onCheckAndUpgradeAll={handleCheckAndUpgradeAllPy}
        onUpgradeAllPackages={handleUpgradeAllPackages}
        onUpgradeAllTermux={handleUpgradeAllTermux}
        onUpgradeSingleTermuxPip={handleUpgradeSingleTermuxPip}
        outdatedTermuxPips={outdatedTermuxPips}
        checkingTermuxOutdated={checkingTermuxOutdated}
        onCheckTermuxOutdated={handleCheckTermuxOutdated}
        onUninstallInTermux={handleUninstallInTermux}
        upgradingTermux={upgradingTermux}
        termuxRunning={termuxRunning}
        termuxActiveTask={termuxActiveTask}
        appUpdateResult={appUpdateResult}
        checkingAppUpdate={checkingAppUpdate}
        onOpenUpdateModal={() => {
          setShowUpdateModal(true);
          if (!appUpdateResult && githubRepo) {
            void handleCheckAppUpdates(githubRepo, true);
          }
        }}
        linkedDirName={linkedDirHandle?.name ?? null}
        onLinkDirectory={handleLinkDirectory}
        onImportFromDirectory={handleImportFromDirectory}
        onSaveToDirectory={handleSaveToDirectory}
        engine={executionEngine}
        onChangeEngine={setExecutionEngine}
        termuxConfig={termuxConfig}
        onUpdateTermuxConfig={handleUpdateTermuxConfig}
        termuxConnectionState={termuxConnectionState}
        termuxError={termuxError}
        termuxHealth={termuxHealth}
        onTestTermuxConnection={handleTestTermuxConnection}
        onInstallInTermux={handleInstallInTermux}
        onRunInTermux={handleRunInTermux}
        onRunShellInTermux={handleRunShellInTermux}
        onGenerateRequirements={handleGenerateRequirements}
        onInstallRequirements={handleInstallRequirements}
        onSaveWorkspaceFile={handleSaveWorkspaceFile}
        onOpenHelp={() => setShowHelpModal(true)}
        onOpenLogs={() => setShowLogsModal(true)}
        backupStatus={backupStatus}
        onRestoreBackedUpPackages={handleRestoreBackedUpPackages}
        restoringBackup={restoringBackup}
        onCleanupProcesses={handleCleanupStuckProcesses}
        cleaningProcesses={cleaningProcesses}
        lastCleanupResult={lastCleanupResult}
        onRebuildPipCertifi={handleRebuildPipCertifi}
        onNotify={showToast}
      />

      {/* In-App User Guide & Interactive Tutorials */}
      <HelpTutorialModal
        open={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        onInsertSampleFile={(filename, content) => handleSaveWorkspaceFile(filename, content, true)}
        onNavigateBrowser={() => {
          tabletWorkspace.focusOutput('browser');
          setMobileTab('browser');
        }}
        onNavigateAndroid={() => {
          openSettingsWorkspace('android');
        }}
        onNotify={showToast}
      />

      {/* Full Application & Native Android Execution Logs Modal */}
      <AppExecutionLogModal
          executionEntries={entries}
        open={showLogsModal}
        onClose={() => setShowLogsModal(false)}
        termuxConfig={termuxConfig}
        termuxConnected={termuxConnectionState === 'connected'}
        onNotify={showToast}
      />

      {/* In-App Version Update & Changelog Modal */}
      <AppUpdateModal
        open={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        updateResult={appUpdateResult}
        checking={checkingAppUpdate}
        repoSlug={githubRepo}
        onChangeRepoSlug={(next) => {
          setGithubRepo(next);
          handleUpdateSettings({ githubRepo: next });
        }}
        onCheckNow={(override) => handleCheckAppUpdates(override, false)}
        onNotify={showToast}
      />

      {/* Compact Dismissible New Version Banner */}
      {appUpdateResult?.hasUpdate && appUpdateResult.latest && !updateBannerDismissed && !showUpdateModal && (
        <div className="fixed bottom-20 sm:bottom-5 right-3 sm:right-4 z-40 flex items-center gap-2 rounded-2xl border border-[var(--ide-accent)] bg-[var(--ide-sheet-bg)] px-3 py-2 text-xs shadow-xl max-w-[calc(100vw-24px)]">
          <Sparkles className="w-4 h-4 text-[var(--ide-accent)] shrink-0" />
          <span className="font-semibold text-[var(--ide-text)] truncate">
            {t('upd_banner_text', { ver: appUpdateResult.latest.version })}
          </span>
          <button
            type="button"
            onClick={() => setShowUpdateModal(true)}
            className="min-h-[32px] px-2.5 rounded-lg bg-[var(--ide-accent)] hover:bg-[var(--ide-accent-hover)] text-white text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            {t('upd_banner_cta')}
          </button>
          <button
            type="button"
            onClick={() => setUpdateBannerDismissed(true)}
            aria-label={t('btn_done')}
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[var(--ide-text-muted)] hover:text-[var(--ide-text)] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Offline Status Banner */}
      {!isOnline && (
        <div className="fixed bottom-20 sm:bottom-5 left-3 right-3 sm:right-auto z-50 flex items-center gap-2 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-medium shadow-lg max-w-[calc(100vw-24px)]">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span className="min-w-0 break-words">{t('offline_banner')}</span>
        </div>
      )}

      {/* Native-Style Android Toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2.5 rounded-2xl bg-slate-900/95 dark:bg-slate-100/95 text-white dark:text-slate-900 text-xs font-medium shadow-xl max-w-[calc(100vw-24px)] text-center break-words"
        >
          {toastMsg}
        </div>
      )}
      </div>
    </I18nProvider>
  );
}
