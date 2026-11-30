import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const settingsFile = path.join(androidDir, 'settings.gradle.kts');

if (!fs.existsSync(settingsFile)) {
  throw new Error(
    '受版本控制的 Android Gradle 專案不存在；拒絕從 TypeScript 模板自動生成 APK 專案。'
  );
}

const workspaceDir = path.join(androidDir, 'app', 'src', 'main', 'assets', 'workspace');
fs.mkdirSync(workspaceDir, { recursive: true });

const defaultWorkspaceFiles = [
  { name: '未命名.py', content: '' },
];

for (const file of defaultWorkspaceFiles) {
  const target = path.join(workspaceDir, file.name);
  if (!fs.existsSync(target)) {
    fs.writeFileSync(target, file.content, 'utf8');
  }
}

const outputDir = process.env.DROIDPY_ANDROID_BUILD === 'true' ? 'dist-android' : 'dist';
const distDir = path.join(rootDir, outputDir);
const wwwDir = path.join(androidDir, 'app', 'src', 'main', 'assets', 'www');
if (fs.existsSync(distDir)) {
  fs.rmSync(wwwDir, { recursive: true, force: true });
  fs.mkdirSync(wwwDir, { recursive: true });
  fs.cpSync(distDir, wwwDir, { recursive: true, force: true });
  console.log(`已將 ${outputDir} 相容資產同步至 Android assets/www。`);
}

console.log('Android 專案來源：受版本控制的 Kotlin / Gradle 原始碼。');
console.log('已確認預設 Python 工作區資產。');
