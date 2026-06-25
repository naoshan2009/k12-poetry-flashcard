const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Static assets to track for versioning
const STATIC_ASSETS = [
  'index.html',
  'css/fonts.css',
  'css/styles.css',
  'js/constants.js',
  'js/storage.js',
  'js/srs.js',
  'js/poems.js',
  'js/ui.js',
  'js/speech.js',
  'js/app.js',
  'poems.json',
  'manifest.json',
  'icon-192.svg',
  'icon-512.svg'
];

// Calculate hash based on file modification times
function calculateVersion() {
  const hashes = [];
  
  for (const file of STATIC_ASSETS) {
    const filePath = path.join(__dirname, file);
    try {
      const stat = fs.statSync(filePath);
      // Use mtimeMs for millisecond precision
      hashes.push(`${file}:${stat.mtimeMs}`);
    } catch (err) {
      console.warn(`Warning: ${file} not found, skipping`);
    }
  }
  
  // Create hash from all file timestamps
  const content = hashes.join('|');
  const hash = crypto.createHash('md5').update(content).digest('hex').slice(0, 8);
  
  // Extract date components for human-readable version
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  
  return `v${dateStr}.${hash}`;
}

// Update service-worker.js with new version
function updateServiceWorker(newVersion) {
  const swPath = path.join(__dirname, 'service-worker.js');
  let content = fs.readFileSync(swPath, 'utf8');
  
  // Replace CACHE_NAME value
  const oldVersion = content.match(/const CACHE_NAME = ['"](.+?)['"]/)[1];
  content = content.replace(
    /const CACHE_NAME = ['"].+?['"]/,
    `const CACHE_NAME = 'k12-poetry-${newVersion}'`
  );
  
  fs.writeFileSync(swPath, content, 'utf8');
  
  return { oldVersion, newVersion: `k12-poetry-${newVersion}` };
}

// Main
if (require.main === module) {
  console.log('Calculating version based on file modification times...');
  const version = calculateVersion();
  console.log(`New version: k12-poetry-${version}`);
  
  const result = updateServiceWorker(version);
  console.log(`Updated service-worker.js: ${result.oldVersion} → ${result.newVersion}`);
  
  // List tracked files
  console.log('\nTracked files:');
  for (const file of STATIC_ASSETS) {
    const filePath = path.join(__dirname, file);
    try {
      const stat = fs.statSync(filePath);
      const size = stat.size > 1024 * 1024 
        ? `${(stat.size / 1024 / 1024).toFixed(2)}MB` 
        : `${(stat.size / 1024).toFixed(1)}KB`;
      console.log(`  ${file} (${size}) - ${stat.mtime.toISOString()}`);
    } catch (err) {
      console.log(`  ${file} - NOT FOUND`);
    }
  }
}

module.exports = { calculateVersion, updateServiceWorker };
