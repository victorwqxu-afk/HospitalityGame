import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist-taptap');
const releaseDir = path.join(rootDir, 'release');

const MAX_ZIP_BYTES = 20 * 1024 * 1024; // 20 MB TapTap H5 recommended ceiling

function fail(msg) {
  console.error(`\n❌ [pack:taptap] ${msg}`);
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = String(pkg.version || '0.1.0').trim();
const indexHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
  fail('dist-taptap/index.html not found. Run "npm run build:taptap" first.');
}

const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');

// Audit classic non-module compatibility (prevents file:// and WebView CORS white screen)
if (/type\s*=\s*["']?module\b/i.test(indexHtml)) {
  fail('Found type="module" in dist-taptap/index.html. Check vite.taptap.config.ts.');
}
if (/\bcrossorigin\b/i.test(indexHtml)) {
  fail('Found "crossorigin" attribute in dist-taptap/index.html. Check vite.taptap.config.ts.');
}
if (/rel\s*=\s*["']?modulepreload\b/i.test(indexHtml)) {
  fail('Found rel="modulepreload" in dist-taptap/index.html. Check vite.taptap.config.ts.');
}

const rootDivIdx = indexHtml.search(/<div\b[^>]*\bid=(["'])root\1/i);
const firstScriptIdx = indexHtml.search(/<script\b[^>]*\bsrc=/i);
if (rootDivIdx === -1 || firstScriptIdx === -1 || firstScriptIdx < rootDivIdx) {
  fail('Classic <script src=...> must appear after <div id="root"> in dist-taptap/index.html.');
}

// Audit all <script src="..."> and <link href="..."> paths to guarantee relative sub-path safety
const assetMatches = [...indexHtml.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/gi)];
const referencedFiles = [];

for (const match of assetMatches) {
  const ref = match[1].trim();
  if (!ref || ref.startsWith('data:')) continue;
  if (ref.startsWith('/') || /^https?:\/\//i.test(ref)) {
    fail(`Found non-relative asset reference in dist-taptap/index.html: "${ref}". Check vite.taptap.config.ts base: './'.`);
  }
  const normalized = ref.replace(/^\.\//, '');
  const resolved = path.join(distDir, normalized);
  if (!fs.existsSync(resolved)) {
    fail(`Referenced asset missing from dist-taptap/: "${ref}"`);
  }
  referencedFiles.push(normalized);
}

const assetsDir = path.join(distDir, 'assets');
if (fs.existsSync(assetsDir)) {
  for (const fn of fs.readdirSync(assetsDir)) {
    if (!fn.endsWith('.js')) continue;
    const jsContent = fs.readFileSync(path.join(assetsDir, fn), 'utf8');
    if (/\bimport\.meta\b/.test(jsContent)) {
      fail(`Found "import.meta" inside dist-taptap/assets/${fn}. IIFE bundle cannot contain import.meta.`);
    }
  }
}

fs.mkdirSync(releaseDir, { recursive: true });
const zipName = `revpar-tycoon-taptap-h5-v${version}.zip`;
const zipPath = path.join(releaseDir, zipName);
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

// Package only H5 root index.html + assets/ (omit source maps)
const entriesToPack = ['index.html'];
if (fs.existsSync(assetsDir)) {
  entriesToPack.push('assets');
}

let packed = false;
const zipCmd = spawnSync(
  'zip',
  ['-r', '-q', zipPath, ...entriesToPack, '-x', '*.map', '*.DS_Store', '__MACOSX/*'],
  { cwd: distDir, encoding: 'utf8' },
);

if (zipCmd.status === 0) {
  packed = true;
} else {
  // Fallback to Python zipfile module when system zip binary is unavailable
  const pyScript = `
import os, sys, zipfile
dist_dir, zip_path = sys.argv[1], sys.argv[2]
roots = sys.argv[3:]
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
    for item in roots:
        full = os.path.join(dist_dir, item)
        if os.path.isfile(full):
            zf.write(full, item)
        elif os.path.isdir(full):
            for dirpath, _, filenames in os.walk(full):
                for fn in sorted(filenames):
                    if fn.endswith('.map') or fn == '.DS_Store':
                        continue
                    fp = os.path.join(dirpath, fn)
                    zf.write(fp, os.path.relpath(fp, dist_dir))
`;
  const pyCmd = spawnSync('python3', ['-c', pyScript, distDir, zipPath, ...entriesToPack], {
    encoding: 'utf8',
  });
  if (pyCmd.status === 0) {
    packed = true;
  } else {
    fail(`Failed to create zip archive.\nzip: ${zipCmd.stderr}\npython3: ${pyCmd.stderr}`);
  }
}

if (!packed || !fs.existsSync(zipPath)) {
  fail('Release zip was not created.');
}

const stat = fs.statSync(zipPath);
if (stat.size > MAX_ZIP_BYTES) {
  fail(
    `Release archive ${(stat.size / 1024 / 1024).toFixed(2)} MB exceeds ${(MAX_ZIP_BYTES / 1024 / 1024).toFixed(0)} MB limit.`,
  );
}

const kb = (stat.size / 1024).toFixed(1);
console.log('✅ TapTap H5 release package verified & built:');
console.log(`   Archive : ${path.relative(rootDir, zipPath)} (${kb} KB)`);
console.log(`   Root    : index.html + ${referencedFiles.length} relative asset(s)`);
console.log('\nNext TapTap CLI commands:');
console.log(`   taptap-cli package upload --app-id <YOUR_APP_ID> --file ${path.relative(rootDir, zipPath)} --version ${version} --dry-run`);
console.log(`   taptap-cli package upload --app-id <YOUR_APP_ID> --file ${path.relative(rootDir, zipPath)} --version ${version}`);
