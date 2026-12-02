import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';

// Bundle the actual TypeScript generator so this check exercises the same
// script template used by the UI rather than a duplicated fixture.
const bundle = await build({
  entryPoints: ['src/services/termuxBridge.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  write: false,
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`;
const {
  buildTermuxBridgeScript,
  buildTermuxRunFiles,
  buildTermuxRunRequest,
  resolveTermuxInstallTarget,
  buildTermuxUninstallCommand,
  buildTermuxPipUpgradeCommand,
  parseOutdatedPipJson,
  filterTermuxPipPackages,
} = await import(moduleUrl);

const activeRunFile = {
  name: 'same.py',
  relativePath: 'api/same.py',
  content: 'print("active editor buffer")',
};
assert.deepEqual(
  buildTermuxRunFiles(activeRunFile, [
    { name: 'same.py', relativePath: 'api/same.py', content: 'print("stale workspace copy")' },
    { name: 'helper.py', relativePath: 'common/helper.py', content: 'VALUE = 1' },
    { name: 'same.py', relativePath: 'api/same.py', content: 'print("later stale duplicate")' },
    { name: 'same.py', relativePath: 'models/same.py', content: 'MODEL = True' },
  ]),
  [
    { name: 'common/helper.py', content: 'VALUE = 1' },
    { name: 'models/same.py', content: 'MODEL = True' },
    { name: 'api/same.py', content: 'print("active editor buffer")' },
  ],
  'the complete project tree must be staged while the active editor buffer wins and is staged last'
);
assert.throws(
  () => buildTermuxRunFiles({ name: '../outside.py', content: '' }, []),
  /不安全的路徑/
);
assert.equal(
  buildTermuxRunRequest(
    { name: 'main.py', relativePath: 'api/main.py', content: 'print("entry")' },
    [{ name: 'main.py', relativePath: 'api/main.py', content: 'print("stale")' }]
  ).entry,
  'api/main.py',
  'streamed execution must launch the project-relative entry path'
);

const durationBundle = await build({
  entryPoints: ['src/utils/formatDuration.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  write: false,
});
const durationModuleUrl = `data:text/javascript;base64,${Buffer.from(durationBundle.outputFiles[0].text).toString('base64')}`;
const { formatDurationHMS } = await import(durationModuleUrl);
assert.equal(formatDurationHMS(456), '00:00:00.456', 'sub-second execution time must remain visible');
assert.equal(formatDurationHMS(2345), '00:00:02', 'normal durations must retain the compact clock format');

const token = 'a'.repeat(64);
const origin = 'https://droidpy-ci.example';
const generated = buildTermuxBridgeScript(token, origin);

assert.ok(generated.includes('TOKEN = "' + token + '"'));
assert.ok(generated.includes('ALLOWED_ORIGIN = "' + origin + '"'));
assert.ok(generated.includes('MAX_REQUEST_BYTES = 8 * 1024 * 1024'));
assert.ok(generated.includes('Access-Control-Allow-Origin", ALLOWED_ORIGIN'));
assert.ok(!generated.includes('Access-Control-Allow-Origin", "*"'));

// Request parsing and concurrency must remain bounded in the generated Python Bridge.
assert.ok(generated.includes('def _read_json_body(self):'));
assert.ok(generated.includes('self.headers.get_all("Transfer-Encoding")'));
assert.ok(generated.includes('self.headers.get_all("Content-Length")'));
assert.ok(generated.includes('Duplicate Content-Length'));
assert.ok(generated.includes('class BoundedThreadingHTTPServer(ThreadingHTTPServer):'));
assert.ok(generated.includes('request_queue_size = 16'));
assert.ok(generated.includes('threading.BoundedSemaphore(8)'));
assert.ok(generated.includes('self.send_header("Connection", "close")'));
assert.ok(generated.includes('self.close_connection = True'));
assert.ok(generated.includes('if self.path in ("/pause", "/resume"):'));
const pythonStreamStart = generated.indexOf('    def _stream_pty_command(self, cmd, shell=False, before_start=None):');
const pythonStreamEnd = generated.indexOf('    def _read_json_body(self):', pythonStreamStart);
assert.ok(pythonStreamStart >= 0 && pythonStreamEnd > pythonStreamStart);
const pythonStream = generated.slice(pythonStreamStart, pythonStreamEnd);
assert.ok(pythonStream.includes('client_disconnected = False'));
assert.ok(pythonStream.includes('def emit_stream_event(event):'));
assert.ok(pythonStream.includes('client_disconnected = True'));
assert.ok(pythonStream.includes('The HTTP client does not own the child process.'));
const disconnectHandlerStart = pythonStream.indexOf('def emit_stream_event(event):');
const disconnectHandlerEnd = pythonStream.indexOf('            while True:', disconnectHandlerStart);
assert.ok(disconnectHandlerStart >= 0 && disconnectHandlerEnd > disconnectHandlerStart);
assert.ok(!pythonStream.slice(disconnectHandlerStart, disconnectHandlerEnd).includes('os.killpg('), 'a dropped output socket must not kill the Python child');
const explicitStopStart = generated.indexOf('        if self.path == "/stop":');
const explicitStopEnd = generated.indexOf('        if self.path in ("/run"', explicitStopStart);
assert.ok(explicitStopStart >= 0 && explicitStopEnd > explicitStopStart);
assert.ok(generated.slice(explicitStopStart, explicitStopEnd).includes('os.killpg(pgid, signal.SIGKILL)'));

assert.ok(generated.includes('os.killpg(pgid, signal.SIGSTOP if should_pause else signal.SIGCONT)'));
assert.ok(generated.includes('def _normalize_shell_command(command):'));
assert.ok(generated.includes('python-polars'));
assert.ok(generated.includes('OPERATION_LOCK = threading.Lock()'), 'external Bridge must serialize all Termux operations');
assert.ok(generated.includes('def _stage_workspace_files(files):'), 'external Bridge must stage workspace files through one safe writer');
assert.ok(generated.includes('os.fsync(fp.fileno())') && generated.includes('os.replace(temp_path, target)'), 'external Bridge writes must be durable and atomic');
assert.ok(generated.includes('before_start=lambda: _stage_workspace_files(files)'), 'streaming run must reserve the process before staging workspace files');
assert.ok(generated.includes('ACTIVE_PROC["starting"]') && generated.includes('ACTIVE_PROC["stop_requested"]'), 'external Bridge must retain Stop requests during process startup');
assert.ok(generated.includes('if not OPERATION_LOCK.acquire(blocking=False)'), 'overlapping external Termux operations must be rejected');

const nativeInstalledPackages = ['python-numpy', 'python-polars', 'python-scipy'];
assert.equal(
  buildTermuxUninstallCommand('pip', 'polars', nativeInstalledPackages),
  'pkg uninstall -y python-polars',
  'TUR Polars must be removed through APT, not pip'
);
assert.equal(
  buildTermuxUninstallCommand('pip', 'numpy', nativeInstalledPackages),
  'pkg uninstall -y python-numpy',
  'APT-backed Python distributions must be removed through APT'
);
assert.equal(
  buildTermuxUninstallCommand('pip', 'polars', []),
  'pip uninstall -y polars',
  'a genuine PyPI Polars install must remain removable through pip'
);
assert.equal(
  buildTermuxUninstallCommand('pip', 'requests', nativeInstalledPackages),
  'pip uninstall -y requests',
  'ordinary PyPI packages must continue to uninstall through pip'
);
assert.deepEqual(
  filterTermuxPipPackages(['numpy', 'polars', 'requests'], nativeInstalledPackages),
  ['requests'],
  'native APT distributions must not be duplicated in the pip inventory'
);
assert.deepEqual(
  filterTermuxPipPackages(['numpy', 'requests']),
  ['requests'],
  'when APT inventory is unavailable, known native packages must be excluded conservatively'
);
const outdatedJson = JSON.stringify([
  { name: 'numpy', version: '1.0', latest_version: '2.0' },
  { name: 'polars', version: '1.0', latest_version: '2.0' },
  { name: 'requests', version: '1.0', latest_version: '2.0' },
]);
assert.deepEqual(
  parseOutdatedPipJson(outdatedJson, nativeInstalledPackages).map((item) => item.name),
  ['requests'],
  'APT-backed distributions must not be offered as pip upgrades'
);
assert.deepEqual(
  parseOutdatedPipJson(outdatedJson).map((item) => item.name),
  ['requests'],
  'unknown APT inventory must conservatively suppress native package pip upgrades'
);
assert.equal(
  buildTermuxPipUpgradeCommand(['numpy', 'polars', 'requests'], false, nativeInstalledPackages),
  'pip install --upgrade requests',
  'bulk pip upgrades must not overwrite native APT distributions'
);


assert.ok(generated.includes('index-url = https://pypi.org/simple'));
assert.ok(generated.includes('if not os.path.isfile(pip_conf_path):'));
assert.ok(generated.includes('with open(pip_conf_path, "x", encoding="utf-8") as fp:'));
assert.ok(generated.includes('Preserve an existing user pip configuration or private package index.'));
assert.ok(generated.includes('def _compatibility_install_command(package_name, trusted_host=False):'));
assert.ok(generated.includes('if package == "parsel":'));
assert.ok(generated.includes('if package == "scipy":'));
assert.ok(generated.includes('if package == "polars":'));
assert.ok(generated.includes('if package in ("scikit-learn", "sklearn"):'));
assert.ok(generated.includes('no verified Termux ARM64 / Python 3.14 prebuilt scikit-learn package is available'));
assert.ok(generated.includes('"pandas": "python-pandas"'));
assert.ok(generated.includes('"numpy": "python-numpy"'));
assert.ok(generated.includes('"matplotlib": "matplotlib"'));
assert.ok(generated.includes('"cryptography": "python-cryptography"'));
assert.ok(generated.includes('"apsw": "python-apsw"'));
assert.ok(generated.includes('"bcrypt": "python-bcrypt"'));
assert.ok(generated.includes('"brotli": "python-brotli"'));
assert.ok(generated.includes('"grpcio": "python-grpcio"'));
assert.ok(generated.includes('"msgpack": "python-msgpack"'));
assert.ok(generated.includes('"psutil": "python-psutil"'));
assert.ok(generated.includes('"pycryptodomex": "python-pycryptodomex"'));
assert.ok(generated.includes('"tflite-runtime": "python-tflite-runtime"'));
assert.ok(generated.includes('"torch": "python-torch"'));
assert.ok(generated.includes('"torchaudio": "python-torchaudio"'));
assert.ok(generated.includes('"torchvision": "python-torchvision"'));
assert.ok(generated.includes('"yt-dlp": "python-yt-dlp"'));
assert.ok(generated.includes('shlex.quote("DroidPy: no verified Termux ARM64 / Python 3.14 prebuilt scikit-learn package is available; on-device source builds are disabled.")'));
assert.ok(generated.includes('_compatibility_install_command(pkgs[0], trusted_host=trusted_host)'));






assert.ok(generated.includes('return re.sub(r"^(\\s*pkg\\s+install\\b)", r"\\1 -y"'));
assert.ok(generated.includes('BoundedThreadingHTTPServer(("127.0.0.1", 8765), DroidPyBridgeHandler)'));

// Android edge-to-edge system bars must stay transparent while app content respects insets.
const edgeToEdgeBuilder = await readFile('android/app/src/main/java/org/droidpy/app/MainActivity.kt', 'utf8');
assert.ok(edgeToEdgeBuilder.includes('WindowCompat.setDecorFitsSystemWindows(window, false)'));
assert.ok(edgeToEdgeBuilder.includes('window.statusBarColor = Color.TRANSPARENT'));
assert.ok(edgeToEdgeBuilder.includes('window.navigationBarColor = Color.TRANSPARENT'));
assert.ok(edgeToEdgeBuilder.includes('WindowInsetsCompat.Type.statusBars()'));
assert.ok(edgeToEdgeBuilder.includes('WindowInsetsCompat.Type.navigationBars()'));
assert.ok(edgeToEdgeBuilder.includes("setProperty('--droidpy-statusbar-inset'"));
assert.ok(edgeToEdgeBuilder.includes('fun setSystemBarAppearance(isDark: Boolean)'));
assert.ok(edgeToEdgeBuilder.includes('override fun onPageFinished(view: WebView?, url: String?)'));
const systemBarApp = await readFile('src/App.tsx', 'utf8');
assert.ok(systemBarApp.includes('window.DroidPyNative?.setSystemBarAppearance?.(meta.isDark)'));
const systemBarTypes = await readFile('src/types/ide.ts', 'utf8');
assert.ok(systemBarTypes.includes('setSystemBarAppearance?: (isDark: boolean) => void;'));
const systemBarCss = await readFile('src/index.css', 'utf8');
assert.ok(systemBarCss.includes('var(--droidpy-statusbar-inset, 0px)'));
assert.ok(systemBarCss.includes('var(--droidpy-navigationbar-inset, 0px)'));

const termuxBridgeSource = await readFile('src/services/termuxBridge.ts', 'utf8');
assert.ok(termuxBridgeSource.includes("hasPython: typeof res.hasPython === 'boolean' ? res.hasPython : !Boolean(res.embedded)"), 'legacy embedded health responses must not default missing Python to ready');
const androidMainActivity = await readFile('android/app/src/main/java/org/droidpy/app/MainActivity.kt', 'utf8');
const androidNativeBridge = await readFile('android/app/src/main/java/org/droidpy/app/EmbeddedTermuxBridge.kt', 'utf8');
const androidBuilder = `${androidMainActivity}\n${androidNativeBridge}`;

// Native and external Termux bridges emit NDJSON records terminated by real LF bytes.
// The client must split on an actual newline, not the two-character backslash+n sequence.
assert.ok(termuxBridgeSource.includes("buffer.split('\\n')"), 'NDJSON parser must split on real newline characters');
assert.ok(termuxBridgeSource.includes('const requestStartedAtMs = Date.now()'), 'streamed execution must retain a measured elapsed-time fallback');
assert.ok(termuxBridgeSource.includes('durationMs > 0 ? durationMs : (sawDone ? measuredElapsedMs : 0)'), 'completed streams with missing or zero duration must not display a false zero');
assert.ok(!termuxBridgeSource.includes("buffer.split('\\\\n')"), 'NDJSON parser must not split on a literal backslash+n sequence');

// Native diagnostics start a fresh session before recording the new process launch.
const nativeSessionReset = androidBuilder.indexOf('File(filesDir, "droidpy_native.log").writeText("", Charsets.UTF_8)');
const nativeSessionStart = androidBuilder.indexOf('appendActivityLog("Startup", "MainActivity.onCreate entered")');
assert.ok(nativeSessionReset >= 0 && nativeSessionStart > nativeSessionReset, 'native logs must be cleared before the first startup record');

// Native Bridge limits are checked against the actual generated Android source.
assert.ok(androidBuilder.includes('ThreadPoolExecutor('));
assert.ok(androidBuilder.includes('4, 8, 60L, TimeUnit.SECONDS, ArrayBlockingQueue<Runnable>(16)'));
assert.ok(androidBuilder.includes('RejectedExecutionException'));
assert.ok(androidBuilder.includes('serverSocket === localServer'));
assert.ok(androidBuilder.includes('oldExecutor?.shutdown()'));
assert.ok(!androidBuilder.includes('oldExecutor?.shutdownNow()'));
assert.ok(androidBuilder.includes('activeClientSockets.add(client)'));
assert.ok(androidBuilder.includes('activeClientSockets.remove(client)'));
assert.ok(androidBuilder.includes('private val bridgePort: Int get() = if (packageName.endsWith(".beta")) 8766 else 8765'));
assert.ok(androidBuilder.includes('port = bridgePort'));
assert.ok(androidBuilder.includes('fun getBridgeEndpoint(): String') && androidBuilder.includes('bridgePort}'));
assert.ok(androidBuilder.includes('webView.loadUrl("http://127.0.0.1:') && androidBuilder.includes('bridgePort}/")'));
const nativeTerminalControllerSource = await readFile('android/app/src/main/java/org/droidpy/app/ui/terminal/NativeTerminalController.kt', 'utf8');
assert.ok(nativeTerminalControllerSource.includes('fun runProject(entry: String, filesJson: String)'), 'native terminal must accept the editor project snapshot');
assert.ok(nativeTerminalControllerSource.includes('streamRequest("/run-stream", payload)'), 'native editor runs must use the workspace-staging PTY route');
const nativeTerminalActivitySource = await readFile('android/app/src/main/java/org/droidpy/app/MainActivity.kt', 'utf8');
assert.ok(nativeTerminalActivitySource.includes('fun runNativeScript(entry: String, filesJson: String)'), 'Android JavaScript bridge must forward editor runs to Compose terminal');
const nativeTerminalAppSource = await readFile('src/App.tsx', 'utf8');
assert.ok(nativeTerminalAppSource.includes('window.DroidPyNative?.runNativeScript?.('), 'native phone/portrait editor runs must be handed to the Compose terminal');
const nativeEndpointSource = await readFile('src/App.tsx', 'utf8');
assert.ok(nativeEndpointSource.includes('window.DroidPyNative?.getBridgeEndpoint?.()'));
assert.ok(nativeEndpointSource.includes('endpointUrl: nativeEndpoint || savedConfig.endpointUrl || DEFAULT_TERMUX_CONFIG.endpointUrl'));
const nativeBridgeTypes = await readFile('src/types/ide.ts', 'utf8');
assert.ok(nativeBridgeTypes.includes('getBridgeEndpoint?: () => string;'));
assert.ok(androidBuilder.includes('retainedBridge'));
assert.ok(androidBuilder.includes('Keeping embedded bridge alive across Activity configuration recreation'));
assert.ok(androidBuilder.includes('installCrashDiagnostics()'));
assert.ok(androidBuilder.includes('[FATAL] Uncaught exception'));
assert.ok(androidBuilder.includes('android.util.Log.i("DroidPy", "[$tag] $message")'), "startup diagnostics must mirror tagged messages to Logcat");
assert.ok(androidBuilder.includes('appendStartupLog("Bridge", "Starting embedded bridge")'));
assert.ok(androidBuilder.includes('Embedded bridge started successfully'));
assert.ok(androidBuilder.includes('Embedded bridge startup FAILED:'));
const nativeClientHandlerStart = androidBuilder.indexOf('private fun handleClient(socket: Socket) {');
const nativeClientHandlerEnd = androidBuilder.indexOf('private data class SafeProbeResponse', nativeClientHandlerStart);
assert.ok(nativeClientHandlerStart >= 0 && nativeClientHandlerEnd > nativeClientHandlerStart);
const nativeClientHandler = androidBuilder.slice(nativeClientHandlerStart, nativeClientHandlerEnd);
assert.ok(nativeClientHandler.includes('catch (_: java.io.IOException)'));
assert.ok(nativeClientHandler.includes('normal request teardown, not a fatal worker-thread crash'));
assert.ok(androidBuilder.includes('pid=${android.os.Process.myPid()}'));
assert.ok(androidBuilder.includes('onRenderProcessGone'));
assert.ok(androidBuilder.includes('Renderer process gone didCrash='));
assert.ok(androidBuilder.includes('onLowMemory callback'));
assert.ok(androidBuilder.includes('onTrimMemory level=$level'));
assert.ok(androidBuilder.includes('Stream client disconnected; continuing process'));
assert.ok(androidBuilder.includes('Process started pid='));
assert.ok(androidBuilder.includes('Process exited pid='));
assert.ok(androidBuilder.includes('activeProcessStopRequested'));
assert.ok(androidBuilder.includes('Stop endpoint invoked source=$stopSource operation=$stopOperation'));
assert.ok(androidBuilder.includes('Stop request: force stopping process tree pid='));
assert.ok(androidBuilder.includes('Process output read ended after explicit Stop'));
assert.ok(androidBuilder.includes('Run project entry requested: $entry'));
assert.ok(androidBuilder.includes('normalizeWorkspaceRelativePath'));
assert.ok(androidBuilder.includes('resolveWorkspaceRelativeFile'));
assert.ok(androidBuilder.includes('export PYTHONPATH='));

assert.ok(androidBuilder.includes('SD-card write request received'));
const sdcardReadStart = androidBuilder.indexOf('method == "POST" && path == "/sdcard/read"');
const sdcardReadEnd = androidBuilder.indexOf('method == "POST" && path == "/sdcard/write"', sdcardReadStart);
assert.ok(sdcardReadStart >= 0 && sdcardReadEnd > sdcardReadStart);
const sdcardRead = androidBuilder.slice(sdcardReadStart, sdcardReadEnd);
assert.ok(sdcardRead.includes('target.readBytes()') && sdcardRead.includes('fileWriteDiagnostic(sourceBytes)'), 'external file reads must record a content fingerprint before the editor receives them');
const streamShellStart = androidBuilder.indexOf('private fun streamShellCommand(');
const streamShellEnd = androidBuilder.indexOf('private fun corsHeaders(', streamShellStart);
assert.ok(streamShellStart >= 0 && streamShellEnd > streamShellStart);
assert.ok(androidBuilder.includes('"/terminal-stream"'), 'native Compose terminal must use the authenticated PTY stream route');
assert.ok(
  androidBuilder.includes('method == "POST" && (path == "/run-stream" || path == "/install-stream" || path == "/shell-stream" || path == "/terminal-stream")'),
  'native terminal PTY route must be dispatched to the streamed command handler'
);
assert.ok(androidBuilder.includes("pty.spawn([sys.argv[1], '-c', sys.argv[2]])"), 'native terminal commands must receive a PTY');
const nativeStreamShell = androidBuilder.slice(streamShellStart, streamShellEnd);
assert.ok(nativeStreamShell.includes('Stream client disconnected; continuing process'));
assert.ok(!nativeStreamShell.includes('proc.destroyForcibly()'), 'a dropped output socket must not kill the Python child');
assert.ok(nativeStreamShell.indexOf('val reserved = synchronized(activeProcessLock)') < nativeStreamShell.indexOf('beforeStart?.invoke()'));
assert.ok(nativeStreamShell.indexOf('out.write((') < nativeStreamShell.indexOf('beforeStart?.invoke()'), 'native stream readiness must be sent only after reserving the operation, but before staging');
assert.ok(androidBuilder.includes('writeFileAtomically(target, bytes)') && androidBuilder.includes('committed.contentEquals(bytes)'), 'native Bridge must verify the committed file bytes before execution');
assert.ok(generated.includes('committed.read() != content.encode("utf-8")'), 'external Bridge must verify committed file bytes before execution');
assert.ok(androidBuilder.includes('var snapshot = synchronized(activeProcessLock)') && androidBuilder.includes('Pair(activeProcess, activeProcessStarting)'), 'native Stop must atomically snapshot the active process and starting state');
const runLoggingSource = await readFile('src/App.tsx', 'utf8');
assert.ok(runLoggingSource.includes('${entryFile.name} exited with code ${res.exitCode}'));
assert.ok(runLoggingSource.includes('Finished ${entryFile.name}'));
assert.ok(androidBuilder.includes('Stop request: force stopping process tree pid='));
assert.ok(androidBuilder.includes('headerBuf.size() > 16 * 1024'));
assert.ok(androidBuilder.includes('len > 8 * 1024 * 1024'));
assert.ok(androidBuilder.includes('duplicateContentLength'));
assert.ok(androidBuilder.includes('headers.containsKey("transfer-encoding")'));
assert.ok(androidBuilder.includes('Only the explicit /stop action may terminate that process.'));
assert.ok(androidBuilder.includes('"/pause"'));
assert.ok(androidBuilder.includes('"/resume"'));
assert.ok(androidBuilder.includes('private fun signalActiveProcess(signal: Int): Boolean'));
const pauseSignalStart = androidBuilder.indexOf('private fun signalActiveProcess(signal: Int): Boolean');
const pauseSignalEnd = androidBuilder.indexOf('private fun runBufferedShellCommand', pauseSignalStart);
assert.ok(pauseSignalStart >= 0 && pauseSignalEnd > pauseSignalStart);
const pauseSignal = androidBuilder.slice(pauseSignalStart, pauseSignalEnd);
assert.ok(pauseSignal.includes('collectDescendants(rootPid, descendants)'));
assert.ok(pauseSignal.includes('descendants + rootPid'));
assert.ok(pauseSignal.includes('listOf(rootPid) + descendants.asReversed()'));
assert.ok(pauseSignal.includes('android.os.Process.sendSignal(targetPid, signal)'));
assert.ok(androidBuilder.includes('private fun normalizeShellCommand(command: String): String'));
assert.ok(androidBuilder.includes('val normalizedCommand = normalizeShellCommand(command)'));
assert.ok(androidBuilder.includes('ProcessBuilder(shFile.absolutePath, "-c", normalizedCommand)'));
assert.ok(androidBuilder.includes('"pandas" to "python-pandas"'));
assert.ok(androidBuilder.includes('"numpy" to "python-numpy"'));
assert.ok(androidBuilder.includes('"scipy" to "python-scipy"'));
assert.ok(androidBuilder.includes('index-url = https://pypi.org/simple'));
assert.ok(androidBuilder.includes('private fun resolvePackageCompatibilityCommand(target: String, trustedHost: Boolean = false, upgrade: Boolean = false): String?'));
assert.ok(androidBuilder.includes('"fastapi", "pydantic", "pydantic-core" ->'));
assert.ok(androidBuilder.includes('--only-binary=pydantic-core'));
assert.ok(androidBuilder.includes('https://termux-user-repository.github.io/pypi/'));
assert.ok(androidBuilder.includes('PIP_ONLY_BINARY=\\\"pydantic-core\\\"'));
assert.ok(androidBuilder.includes('"parsel" ->'));
assert.ok(androidBuilder.includes("w3lib>=2.6' parsel"));
assert.ok(androidBuilder.includes('"scipy" -> "pkg install -y python-scipy"'));
assert.ok(androidBuilder.includes('"polars" -> "pkg install -y tur-repo && pkg update -y && pkg install -y python-polars"'));
assert.ok(androidBuilder.includes('"scikit-learn", "sklearn" ->'));
assert.ok(androidBuilder.includes('no verified Termux ARM64 / Python 3.14 prebuilt scikit-learn package is available'));
assert.ok(androidBuilder.includes('else -> nativeTermuxPackageForPip(packageName)?.let { "pkg install -y $it" }'));
assert.ok(androidBuilder.includes('upgrade = mode == "pip-upgrade"'));
assert.ok(androidBuilder.includes('resolvePackageCompatibilityCommand(packageMatch.groupValues[1])'));


assert.ok(androidBuilder.includes('"polars" to "python-polars"'));
assert.ok(androidBuilder.includes('"matplotlib" to "matplotlib"'));
assert.ok(androidBuilder.includes('"apsw" to "python-apsw"'));
assert.ok(androidBuilder.includes('"bcrypt" to "python-bcrypt"'));
assert.ok(androidBuilder.includes('"brotli" to "python-brotli"'));
assert.ok(androidBuilder.includes('"grpcio" to "python-grpcio"'));
assert.ok(androidBuilder.includes('"msgpack" to "python-msgpack"'));
assert.ok(androidBuilder.includes('"psutil" to "python-psutil"'));
assert.ok(androidBuilder.includes('"pycryptodomex" to "python-pycryptodomex"'));
assert.ok(androidBuilder.includes('"tflite-runtime" to "python-tflite-runtime"'));
assert.ok(androidBuilder.includes('"torch" to "python-torch"'));
assert.ok(androidBuilder.includes('"torchaudio" to "python-torchaudio"'));
assert.ok(androidBuilder.includes('"torchvision" to "python-torchvision"'));
assert.ok(androidBuilder.includes('"yt-dlp" to "python-yt-dlp"'));
assert.ok(androidBuilder.includes('nativeTermuxPackageForPip(name)'));
assert.ok(androidBuilder.includes('val pipInstall = Regex('));
assert.ok(androidBuilder.includes('val packageMatch = pipInstall.find(command)'));
assert.ok(androidBuilder.includes('val pipPrefix ='));
assert.ok(androidBuilder.includes("pkg install -y python-lxml && $pythonCmd -m pip install $pipArgs 'w3lib>=2.6' parsel"));
assert.ok(androidBuilder.includes('val upgradeArg = if (upgrade) "--upgrade " else ""'));
assert.ok(androidBuilder.includes("pkg install --only-upgrade -y '$target'"));
assert.ok(androidBuilder.includes('private fun resolvePackageCompatibilityCommand(target: String, trustedHost: Boolean = false, upgrade: Boolean = false): String?'));
assert.ok(androidBuilder.includes('val nativeRestoreTargets = linkedSetOf<String>()'));
assert.ok(androidBuilder.includes('val remainingPips = mutableListOf<String>()'));
assert.ok(androidBuilder.includes('Restoring native Termux packages: '));
assert.ok(androidBuilder.includes('--prefer-binary'));
assert.ok(!androidBuilder.includes('val needsNumpy = needPips.any'));
assert.ok(androidBuilder.includes('ProcessBuilder(shFile.absolutePath, "-c", wrappedCommand)'));
assert.ok(androidBuilder.includes('activeProcessPidFile.takeIf { it.isFile }'));
assert.ok(androidBuilder.includes('wrappedCommand'));
assert.ok(androidBuilder.includes('private fun processPid(proc: Process): Int'));
assert.ok(androidBuilder.includes('processPid(proc)'));
// Native crawler browser calls must retain the injected Java bridge receiver.
const crawlerPanel = await readFile('src/components/CrawlerBrowserPanel.tsx', 'utf8');
assert.ok(crawlerPanel.includes('window.DroidPyNative.openCrawlerBrowser(clean, isDesktopUa);'));
assert.ok(!crawlerPanel.includes('const openBrowser = window.DroidPyNative?.openCrawlerBrowser'));
assert.ok(crawlerPanel.includes('Java bridge method can\'t be invoked on a non-injected object'));

// Native cookie capture must provide visible feedback and avoid silently
// closing the browser when the current page has no cookies.
const captureStart = androidBuilder.indexOf('private fun captureCrawlerCookiesAndReturn() {');
const captureEnd = androidBuilder.indexOf('private fun dp(value: Int)', captureStart);
assert.ok(captureStart >= 0 && captureEnd > captureStart);
const cookieCapture = androidBuilder.slice(captureStart, captureEnd);
assert.ok(cookieCapture.includes('Cookie capture requested'));
assert.ok(cookieCapture.includes('Cookie capture found no cookies'));
assert.ok(cookieCapture.includes('Cookie capture completed'));
assert.ok(cookieCapture.includes('Cookie capture failed'));
assert.ok(cookieCapture.includes('evaluateJavascript(js)'));
assert.ok(cookieCapture.includes('writeText(sessionJson.toString(2), Charsets.UTF_8)'));
assert.ok(androidBuilder.includes('Cookie capture button clicked'));

const terminalUi = await readFile('src/components/TerminalPanel.tsx', 'utf8');
assert.ok(!terminalUi.includes('onStopScript'), 'TerminalPanel must not render a second Stop control');
assert.ok(!terminalUi.includes('onTogglePause'), 'pause/resume belongs in the single workspace execution bar');
assert.ok(terminalUi.includes('disabled={executionBusy}'), 'engine switching must be disabled during an active job');
const appSource = await readFile('src/App.tsx', 'utf8');
assert.ok(appSource.includes('pauseTermuxProcess(termuxConfig)'));
assert.ok(appSource.includes('resumeTermuxProcess(termuxConfig)'));
assert.ok(appSource.split('onTogglePause: () => void handleToggleTermuxPause()').length - 1 >= 2, 'phone and tablet headers must both connect to the shared pause/resume controller');
const executionControls = await readFile('src/components/WorkspaceExecutionControls.tsx', 'utf8');
assert.ok(executionControls.includes('termuxPaused ? labels.resume : labels.pause'), 'the shared execution controls must expose the correct pause/resume state');
assert.ok(executionControls.includes('onStop') && executionControls.includes('onRun'), 'the shared execution controls must own Run and Stop presentation');
assert.ok(appSource.includes('termuxStopping'), 'Run must remain locked until Stop cleanup completes');
assert.ok(appSource.includes('termuxPauseBusy'), 'pause/resume requests must be serialized');
assert.ok(appSource.includes('termuxStopRequestedRef.current = true'), 'Stop intent must be latched before a pending script can launch');
assert.ok(appSource.includes('await scriptCompletion'), 'Stop must wait for the entire script start/cleanup routine');
assert.ok(appSource.includes('if (termuxStopRequestedRef.current) return;'), 'a pending script must re-check Stop before spawning');
assert.ok(appSource.includes('waitForActiveTermuxStreamReady'), 'Stop must wait until the native bridge has accepted an in-flight run request');
const stopHandlerStart = appSource.indexOf('const handleStopTermux = useCallback');
const stopHandlerEnd = appSource.indexOf('const handleCleanupStuckProcesses', stopHandlerStart);
assert.ok(stopHandlerStart >= 0 && stopHandlerEnd > stopHandlerStart);
const stopHandler = appSource.slice(stopHandlerStart, stopHandlerEnd);
assert.ok(stopHandler.indexOf('await stopTermuxProcess(termuxConfig, { source, operation })') < stopHandler.indexOf('await waitForActiveTermuxStream()'), 'native process must be stopped before waiting for its output stream');
assert.ok(!stopHandler.includes('setTermuxRunning(false)'), 'failed Stop must not unlock a still-running process');
assert.ok(appSource.includes('termuxScriptStartLockRef.current = true'));
assert.ok(appSource.includes('termuxScriptStartLockRef.current = false'));
const termuxBridgeUi = await readFile('src/services/termuxBridge.ts', 'utf8');
assert.ok(termuxBridgeUi.includes('activeStreamCompletion'));
assert.ok(termuxBridgeUi.includes('waitForActiveTermuxStream'));
assert.ok(termuxBridgeUi.includes('activeStreamReady'));
assert.ok(termuxBridgeUi.includes('waitForActiveTermuxStreamReady'));
assert.ok(termuxBridgeUi.includes('await completion'), 'Stop must wait for the old stream slot to be released');
assert.ok(androidBuilder.includes('activeProcess === proc'));
assert.ok(androidBuilder.includes('!proc.isAlive && activeProcess !== proc && !activeProcessStarting'));
assert.ok(androidBuilder.includes('activeProcessStarting'));
assert.ok(androidBuilder.includes('Stop arrived during process launch'));
const streamReservation = androidBuilder.indexOf('activeProcessStarting = true', streamShellStart);
const streamHeaders = androidBuilder.indexOf('HTTP/1.1 200 OK', streamShellStart);
assert.ok(streamReservation >= 0 && streamHeaders > streamReservation, 'native process start must be reserved before acknowledging the stream');
const streamReservationGuard = androidBuilder.indexOf('if (activeProcess != null || activeProcessStarting)', streamShellStart);
const workspaceStageCall = androidBuilder.indexOf('beforeStart?.invoke()', streamShellStart);
assert.ok(streamReservationGuard >= 0 && streamReservationGuard < workspaceStageCall, 'overlapping streamed operations must be rejected before touching workspace files');
assert.ok(androidBuilder.includes('Rejected overlapping streamed operation'));
assert.ok(androidBuilder.includes('另一個 Termux 工作仍在執行，已拒絕這次操作'));
assert.ok(androidBuilder.includes('java.io.FileOutputStream(temp).use'));
assert.ok(androidBuilder.includes('stream.fd.sync()'));
assert.ok(androidBuilder.includes('android.system.Os.rename(temp.absolutePath, target.absolutePath)'), 'workspace scripts must use an API-21-compatible atomic replacement');
assert.ok(androidBuilder.includes('Workspace file committed path=$name') && androidBuilder.includes('fileWriteDiagnostic(committedBytes)'));
assert.ok(androidBuilder.includes('private fun fileWriteDiagnostic(bytes: ByteArray): String'));
assert.ok(androidBuilder.includes('SD-card file committed name=$name') && androidBuilder.includes('SD-card file committed name=${target.name}'));
const atomicWriterStart = androidBuilder.indexOf('private fun writeFileAtomically(target: File, bytes: ByteArray): ByteArray');
const atomicWriterEnd = androidBuilder.indexOf('private fun resolveSdcardTarget', atomicWriterStart);
assert.ok(atomicWriterStart >= 0 && atomicWriterEnd > atomicWriterStart);
const atomicWriter = androidBuilder.slice(atomicWriterStart, atomicWriterEnd);
assert.ok(atomicWriter.includes('atomicFileWriteLock') && atomicWriter.includes('stream.fd.sync()') && atomicWriter.includes('android.system.Os.rename'));
assert.ok(atomicWriter.includes('committed.contentEquals(bytes)'), 'native atomic writer must verify persisted bytes');
const storageWriteStart = androidBuilder.indexOf('method == "POST" && path == "/sdcard/write"');
const storageWriteEnd = androidBuilder.indexOf('method == "POST" && path == "/sdcard/mkdir"', storageWriteStart);
assert.ok(storageWriteStart >= 0 && storageWriteEnd > storageWriteStart);
const storageWrite = androidBuilder.slice(storageWriteStart, storageWriteEnd);
assert.ok(storageWrite.includes('writeFileAtomically(target, bytes)'));
assert.ok(!storageWrite.includes('.writeText('), 'shared-storage writes must not truncate files in place');

assert.ok(androidBuilder.includes('streamShellCommand(out, shellCmd, stageWorkspaceFiles, packageOperationOverride)'), 'script staging must happen inside the reserved native operation');

assert.ok(androidBuilder.includes('code = -1'), 'intentional Stop must not be reported as script failure');
assert.ok(androidBuilder.includes('Requesting shared-storage permission on first launch'));
assert.ok(!androidBuilder.includes('private val executor = Executors.newCachedThreadPool()'));

// The Settings workspace opens its main tools directly; nested folder landing pages are retired.
const toolsHubSource = await readFile('src/components/ToolsAndPackages.tsx', 'utf8');
const settingsWorkspaceSource = await readFile('src/components/SettingsWorkspace.tsx', 'utf8');
assert.ok(settingsWorkspaceSource.includes('onOpenSdcardFile={(filename, content, filePath) => {') && settingsWorkspaceSource.includes('onClose();') && settingsWorkspaceSource.includes('onSaveWorkspaceFile(filename, content, true, filePath)'), 'the independent Settings file manager must close back to the editor and preserve the source path when importing files');
assert.ok(settingsWorkspaceSource.includes('onSaveWorkspaceFile(filename, content, true, filePath)'), 'all Settings file-manager import callbacks must forward their original path');
const externalFileSaveStart = appSource.indexOf('const handleSaveWorkspaceFile = useCallback');
const externalFileSaveEnd = appSource.indexOf('const handleUpdateSettings', externalFileSaveStart);
assert.ok(externalFileSaveStart >= 0 && externalFileSaveEnd > externalFileSaveStart);
const externalFileSave = appSource.slice(externalFileSaveStart, externalFileSaveEnd);
assert.ok(externalFileSave.includes('externalPath?: string'));
assert.ok(externalFileSave.includes('file.externalPath === externalPath'), 'external files must be matched by their original path, not basename alone');
assert.ok(externalFileSave.includes('{ externalPath }'), 'opening an external file must retain its original path for save-before-run');
assert.ok(toolsHubSource.includes("const [activeWindow, setActiveWindow] = useState<ToolWindowId | null>(null)"));
assert.ok(toolsHubSource.includes('const renderHubOptionList ='));
assert.ok(toolsHubSource.includes("if (activeSubView === 'packages')"));
assert.ok(toolsHubSource.includes('renderHubOptionList(packageHubOptions'), 'the package center must open native and sandbox package destinations directly');
assert.ok(!/renderFolderList|renderFolderContents|setTermuxFolder|setPackageFolder|setStorageFolder|setSettingsFolder|activeFolderLabel/.test(toolsHubSource), 'nested folder landing pages and folder-specific back states must be removed');

// A second streamed action must never cancel the currently running Python job.
// Only the explicit Stop control is allowed to abort its AbortController.

assert.ok(termuxBridgeSource.includes('已有 Termux 工作正在執行'));
assert.ok(termuxBridgeSource.includes('def _compatibility_install_command(package_name, trusted_host=False):'));
assert.ok(termuxBridgeSource.includes('package == "parsel"'));
assert.ok(termuxBridgeSource.includes('w3lib<2.6'));
assert.ok(termuxBridgeSource.includes('pkg install -y python-lxml && '));
assert.ok(termuxBridgeSource.includes('shlex.join(_build_pip_cmd(["w3lib<2.6", "parsel"]'));
assert.ok(termuxBridgeSource.includes('pkg install -y python-scipy'));
assert.ok(termuxBridgeSource.includes('normalized_cmd = _normalize_shell_command(cmd_str)'));
assert.ok(termuxBridgeSource.includes('Rewrite only a single, unambiguous pip install'));
assert.ok(!termuxBridgeSource.includes('_scikit_learn_source_install_command'));



assert.ok(termuxBridgeSource.includes('pip_prefix = r"(?:(?:[^\\\\s;&|]*/)?python'));

assert.ok(!termuxBridgeSource.includes("  abortActiveTermuxStream();\n  const controller = new AbortController();"));
const abortHelperStart = termuxBridgeSource.indexOf('export async function abortActiveTermuxStream(): Promise<void> {');
const abortHelperEnd = termuxBridgeSource.indexOf('\n}', abortHelperStart);
assert.ok(abortHelperStart >= 0 && abortHelperEnd > abortHelperStart);
assert.ok(!termuxBridgeSource.slice(abortHelperStart, abortHelperEnd).includes('activeStreamController = null'));
assert.ok(termuxBridgeSource.includes('return { exitCode: -1, durationMs: 0 };'));
assert.ok(termuxBridgeSource.includes('settleCompletion();'), 'stream completion must release waiters on every exit path');
assert.ok(termuxBridgeSource.includes('橋接請求（${path}）'));
assert.ok(termuxBridgeSource.includes('    30000\n  );\n}\n\nexport async function createSdcardFolder'));

// Exercise the actual crawler cookie helpers: cookie scope must be part of identity,
// and Set-Cookie attributes must survive JSON export and generated Python requests code.
const crawlerBundle = await build({
  entryPoints: ['src/utils/crawlerSession.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  write: false,
});
const crawlerModuleUrl = `data:text/javascript;base64,${Buffer.from(crawlerBundle.outputFiles[0].text).toString('base64')}`;
const {
  buildCookiesJsonContent,
  buildPythonCrawlerScript,
  mergeCookieLists,
  normalizeUrlInput,
  parseRawCrawlerInput,
  parseSetCookieLines,
} = await import(crawlerModuleUrl);
const scopedCookies = mergeCookieLists(
  [
    { name: 'sid', value: 'old-a', enabled: true, domain: '.example.com', path: '/a' },
    { name: 'sid', value: 'old-b', enabled: true, domain: '.example.com', path: '/b' },
  ],
  [{ name: 'sid', value: 'new-a', enabled: true, domain: '.example.com', path: '/a' }]
);
assert.equal(scopedCookies.length, 2);
assert.equal(scopedCookies.find((cookie) => cookie.path === '/a')?.value, 'new-a');
const parsedSetCookies = parseSetCookieLines([
  'sid=secret; Domain=.example.com; Path=/account; HttpOnly; Secure; SameSite=None; Max-Age=3600',
]);
assert.equal(parsedSetCookies.length, 1);
assert.equal(parsedSetCookies[0].domain, '.example.com');
assert.equal(parsedSetCookies[0].path, '/account');
assert.equal(parsedSetCookies[0].httpOnly, true);
assert.equal(parsedSetCookies[0].secure, true);
assert.equal(parsedSetCookies[0].sameSite, 'None');
assert.ok((parsedSetCookies[0].expiresAt ?? 0) > Math.floor(Date.now() / 1000));
const imported = parseRawCrawlerInput(JSON.stringify({
  cookies: [{ name: 'sid', value: 'secret', domain: '.example.com', path: '/account', secure: true, httpOnly: true, sameSite: 'Lax', expiresAt: 2000000000 }],
}));
assert.equal(imported.cookies[0].domain, '.example.com');
assert.equal(imported.cookies[0].secure, true);
const netscapeImported = parseRawCrawlerInput(
  '# Netscape HTTP Cookie File\n#HttpOnly_.example.com\tTRUE\t/account\tTRUE\t2000000000\tsid\tsecret'
);
assert.equal(netscapeImported.cookies.length, 1);
assert.equal(netscapeImported.cookies[0].httpOnly, true);
assert.equal(netscapeImported.cookies[0].secure, true);
assert.equal(netscapeImported.cookies[0].path, '/account');
const crawlerSession = {
  url: 'https://example.com/account',
  userAgent: 'DroidPy CI',
  cookies: parsedSetCookies,
  extraHeaders: {},
  capturedAt: Date.now(),
};
const cookieJson = JSON.parse(buildCookiesJsonContent(crawlerSession));
assert.equal(cookieJson.cookie_list[0].sameSite, 'None');
assert.equal(cookieJson.cookie_list[0].secure, true);
const generatedCrawler = buildPythonCrawlerScript(crawlerSession);
assert.ok(generatedCrawler.includes('from requests.cookies import create_cookie'));
assert.ok(generatedCrawler.includes('data.get("cookie_list") or []'));
assert.ok(generatedCrawler.includes('sess.cookies.set_cookie(cookie)'));
assert.ok(generatedCrawler.includes('cookie.domain_specified = False'));
assert.ok(generatedCrawler.includes('target_url = urlparse(url)'));
assert.ok(generatedCrawler.includes('target_url.path or "/"'));
assert.ok(generatedCrawler.includes('cookie_expires = int(expires_value) if expires_value is not None else None'));
assert.equal(normalizeUrlInput('example.com'), 'https://example.com/');
assert.throws(() => normalizeUrlInput('javascript:alert(1)'), /網址無效/);
const crawlerTempDir = await mkdtemp(path.join(os.tmpdir(), 'droidpy-crawler-check-'));
try {
  const crawlerFile = path.join(crawlerTempDir, 'crawler_session.py');
  await writeFile(crawlerFile, generatedCrawler, 'utf8');
  const result = spawnSync('python3', ['-m', 'py_compile', crawlerFile], { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`Generated crawler Python failed py_compile:\n${result.stdout}\n${result.stderr}`);
  }
} finally {
  await rm(crawlerTempDir, { recursive: true, force: true });
}

const browserPanel = await readFile('src/components/CrawlerBrowserPanel.tsx', 'utf8');
assert.ok(browserPanel.includes('safeAddressHref'));
assert.ok(browserPanel.includes('setProbeResult(null);'));
assert.ok(browserPanel.includes('if (isNativeApk) {'));
assert.ok(browserPanel.includes('window.DroidPyNative?.openCrawlerBrowser'));
assert.ok(browserPanel.includes('window.DroidPyNative.openCrawlerBrowser(clean, isDesktopUa);'));
assert.ok(!browserPanel.includes('const openBrowser = window.DroidPyNative?.openCrawlerBrowser'));
assert.ok(browserPanel.includes('const handleOpenNativeBrowser = () => {\n    navigateTo(urlInput);'));
assert.ok(browserPanel.includes('Host-only cookie'));
assert.ok(browserPanel.includes('sandbox="allow-scripts allow-forms allow-popups"'));
assert.ok(!browserPanel.includes('allow-same-origin'));
assert.ok(androidBuilder.includes('settings.allowFileAccess = false'));
assert.ok(androidBuilder.includes('settings.allowContentAccess = false'));
assert.ok(androidBuilder.includes('WebSettings.MIXED_CONTENT_NEVER_ALLOW'));
assert.ok(androidBuilder.includes('handler?.cancel()'));

// Native buffered shell commands must wait with a timeout before reading output,
// redirect output to a bounded temporary file, and return diagnostic stderr.
const bufferedShellStart = androidBuilder.indexOf('private fun runBufferedShellCommand(command: String): JSONObject {');
const bufferedShellEnd = androidBuilder.indexOf('private fun streamShellCommand', bufferedShellStart);
assert.ok(bufferedShellStart >= 0 && bufferedShellEnd > bufferedShellStart);
const bufferedShell = androidBuilder.slice(bufferedShellStart, bufferedShellEnd);
assert.ok(bufferedShell.includes('pb.redirectOutput(logFile)'));
assert.ok(bufferedShell.includes('proc.waitFor(120, java.util.concurrent.TimeUnit.SECONDS)'));
assert.ok(bufferedShell.includes('2L * 1024L * 1024L'));
assert.ok(bufferedShell.includes('.put("stderr", stripAnsiForLog(stderrText))'));
assert.ok(!bufferedShell.includes('proc.inputStream.bufferedReader(Charsets.UTF_8).readText()'));

// Shared-storage state backups must fail closed if JSON sanitization fails;
// otherwise malformed state could leak the per-install bridge credential.
const backupWriterStart = androidBuilder.indexOf('fun writePersistedState(json: String)');
assert.ok(backupWriterStart >= 0);
const backupWriter = androidBuilder.slice(backupWriterStart, backupWriterStart + 2200);
assert.ok(backupWriter.includes('val backupJson = JSONObject(json).apply {'));
assert.ok(backupWriter.includes('optJSONObject("termuxConfig")?.put("token", "")'));
assert.ok(!backupWriter.includes('catch (_: Exception) {\n                            json'));


assert.throws(() => buildTermuxBridgeScript('', origin), /權杖無效/);
assert.throws(() => buildTermuxBridgeScript(token, 'file:///tmp/app'), /網頁來源/);

const tempDir = await mkdtemp(path.join(os.tmpdir(), 'droidpy-bridge-check-'));
try {
  const pythonFile = path.join(tempDir, 'droidpy_bridge.py');
  await writeFile(pythonFile, generated, 'utf8');
  const result = spawnSync('python3', ['-m', 'py_compile', pythonFile], { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`Generated Termux Bridge Python failed py_compile:\n${result.stdout}\n${result.stderr}`);
  }
} finally {
  await rm(tempDir, { recursive: true, force: true });
}

// Package installation routing: Python archives must use pip, native extensions should use Termux binaries.
const cases = [
  ['pip', 'numpy', 'pkg', 'python-numpy'],
  ['pip', 'scipy', 'pkg', 'python-scipy'],
  ['pip', 'pandas', 'pkg', 'python-pandas'],
  ['pip', 'Pillow', 'pkg', 'python-pillow'],
  ['pip', 'PIL', 'pkg', 'python-pillow'],
  ['pip', 'lxml', 'pkg', 'python-lxml'],
  ['pip', 'cryptography', 'pkg', 'python-cryptography'],
  ['pip', 'matplotlib', 'pkg', 'matplotlib'],
  ['pip', 'apsw', 'pkg', 'python-apsw'],
  ['pip', 'bcrypt', 'pkg', 'python-bcrypt'],
  ['pip', 'brotli', 'pkg', 'python-brotli'],
  ['pip', 'grpcio', 'pkg', 'python-grpcio'],
  ['pip', 'msgpack', 'pkg', 'python-msgpack'],
  ['pip', 'psutil', 'pkg', 'python-psutil'],
  ['pip', 'pycryptodomex', 'pkg', 'python-pycryptodomex'],
  ['pip', 'tflite-runtime', 'pkg', 'python-tflite-runtime'],
  ['pip', 'torch', 'pkg', 'python-torch'],
  ['pip', 'torchaudio', 'pkg', 'python-torchaudio'],
  ['pip', 'torchvision', 'pkg', 'python-torchvision'],
  ['pip', 'yt-dlp', 'pkg', 'python-yt-dlp'],
  ['pkg', 'matplotlib', 'pkg', 'matplotlib'],
  ['pkg', 'numpy', 'pkg', 'python-numpy'],
  ['pkg', './dist/library.tar.gz', 'pip', './dist/library.tar.gz'],
  ['pkg', '/sdcard/Download/library.tgz', 'pip', '/sdcard/Download/library.tgz'],
  ['pkg', 'https://example.invalid/library.whl', 'pip', 'https://example.invalid/library.whl'],
  ['pkg', 'library.zip', 'pip', 'library.zip'],
  ['pkg', 'library.tar.bz2', 'pip', 'library.tar.bz2'],
  ['pkg', 'library.tar.xz', 'pip', 'library.tar.xz'],
  ['pkg', '-r requirements.txt', 'pip', '-r requirements.txt'],
  ['pkg', './local-package.deb', 'pkg', './local-package.deb'],
  ['pip', './local-package.deb', 'pkg', './local-package.deb'],
  ['pkg', 'pandas==2.2.0', 'pip', 'pandas==2.2.0'],
  ['pkg', 'Pillow[extra]', 'pip', 'Pillow[extra]'],
  ['pkg', 'https://example.invalid/pkg.tar.gz', 'pip', 'https://example.invalid/pkg.tar.gz'],
  ['pip', 'numpy==2.0.0', 'pip', 'numpy==2.0.0'],
  ['pip', 'Pillow[extra]', 'pip', 'Pillow[extra]'],
  ['pip', 'requests pandas', 'pip', 'requests pandas'],
];
for (const [inputMode, input, expectedMode, expectedTarget] of cases) {
  const resolved = resolveTermuxInstallTarget(inputMode, input);
  assert.equal(resolved.mode, expectedMode, `${inputMode} ${input} mode`);
  assert.equal(resolved.target, expectedTarget, `${inputMode} ${input} target`);
}

// Execute the actual generated Python route functions to verify direct terminal installs.
const routeTestFile = path.join(os.tmpdir(), 'droidpy-package-route-test.py');
const routeSourceFile = path.join(os.tmpdir(), 'droidpy-route-generated.py');
const routeTest = [
  'import ast, os, re, shlex, sys, tempfile, threading, time',
  'source = open(sys.argv[1], encoding="utf-8").read()',
  'tree = ast.parse(source)',
  'wanted = {"_compatibility_install_command", "_normalize_shell_command", "_stage_workspace_files", "_reserve_process_start", "_set_active", "_clear_active"}',
  'nodes = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in wanted]',
  'assert {node.name for node in nodes} == wanted',
  'namespace = {"re": re, "shlex": shlex, "os": os, "tempfile": tempfile, "threading": threading, "time": time, "PROC_LOCK": threading.Lock(), "ACTIVE_PROC": {"pid": None, "pgid": None, "master_fd": None, "started_at": 0.0, "paused": False, "starting": False, "stop_requested": False}, "_build_pip_cmd": lambda args, trusted_host=False: ["pip", "install", *args]}',
  'exec(compile(ast.Module(body=nodes, type_ignores=[]), "<package-routes>", "exec"), namespace)',
  'expected = {"numpy": "python-numpy", "pandas": "python-pandas", "pillow": "python-pillow", "pil": "python-pillow", "lxml": "python-lxml", "cryptography": "python-cryptography", "matplotlib": "matplotlib", "apsw": "python-apsw", "bcrypt": "python-bcrypt", "brotli": "python-brotli", "grpcio": "python-grpcio", "msgpack": "python-msgpack", "psutil": "python-psutil", "pycryptodomex": "python-pycryptodomex", "tflite-runtime": "python-tflite-runtime", "torch": "python-torch", "torchaudio": "python-torchaudio", "torchvision": "python-torchvision", "yt-dlp": "python-yt-dlp", "scipy": "python-scipy"}',
  'for name, target in expected.items():',
  '    command = "pkg install -y " + shlex.quote(target)',
  '    assert namespace["_compatibility_install_command"](name) == command, (name, namespace["_compatibility_install_command"](name))',
  '    assert namespace["_normalize_shell_command"]("pip install " + name) == command, (name, namespace["_normalize_shell_command"]("pip install " + name))',
  'assert namespace["_normalize_shell_command"]("pip install numpy==2.0.0") == "pip install numpy==2.0.0"',
  'assert namespace["_normalize_shell_command"]("pip install requests pandas") == "pip install requests pandas"',
  'assert namespace["_normalize_shell_command"]("pip install scikit-learn").startswith("echo ")',
  'with tempfile.TemporaryDirectory() as workspace:',
  '    namespace["WORKSPACE"] = workspace',
  '    namespace["_stage_workspace_files"]([{"name": "db/same.py", "content": "nested"}, {"name": "same.py", "content": "active"}])',
  '    with open(os.path.join(workspace, "db", "same.py"), encoding="utf-8") as fp: assert fp.read() == "nested"',
  '    with open(os.path.join(workspace, "same.py"), encoding="utf-8") as fp: assert fp.read() == "active"',
  '    try: namespace["_stage_workspace_files"]([{"name": "../escape.py", "content": "blocked"}])',
  '    except ValueError: pass',
  '    else: raise AssertionError("workspace traversal must be rejected")',
  '    assert not os.path.exists(os.path.join(os.path.dirname(workspace), "escape.py")), "unsafe paths must not write outside workspace"',
  '    assert not any(name.endswith(".tmp") for name in os.listdir(os.path.join(workspace, "db"))), "atomic staging must clean temporary files"',
  'assert namespace["_reserve_process_start"]() is True',
  'with namespace["PROC_LOCK"]: namespace["ACTIVE_PROC"]["stop_requested"] = True',
  'assert namespace["_set_active"](123, 123, None) is True, "a Stop arriving during startup must be retained"',
  'namespace["_clear_active"]()',
  'assert namespace["ACTIVE_PROC"]["starting"] is False and namespace["ACTIVE_PROC"]["pgid"] is None'
];
await writeFile(routeTestFile, routeTest.join('\n'), 'utf8');
await writeFile(routeSourceFile, generated, 'utf8');
try {
  const result = spawnSync('python3', [routeTestFile, routeSourceFile], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`Generated package route test failed:\n${result.stdout}\n${result.stderr}`);
} finally {
  await rm(routeTestFile, { force: true });
  await rm(routeSourceFile, { force: true });
}
assert.ok(generated.includes('cmd = [sys.executable, "-m", "pip", "install", "--prefer-binary"]'));
console.log('Generated Termux Bridge token/origin checks and Python syntax validation passed.');
