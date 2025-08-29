#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// Read current version
const versionPath = path.join(__dirname, 'version.json');
const indexPath = path.join(__dirname, 'frontend', 'index.html');

if (!fs.existsSync(versionPath)) {
  console.error('❌ version.json not found');
  process.exit(1);
}

const versionData = JSON.parse(fs.readFileSync(versionPath, 'utf8'));
let [major, minor, patch] = versionData.version.split('.').map(Number);

// Increment version based on argument
const increment = process.argv[2] || 'patch';

switch (increment) {
  case 'major':
    major++;
    minor = 0;
    patch = 0;
    break;
  case 'minor':
    minor++;
    patch = 0;
    break;
  case 'patch':
  default:
    patch++;
    break;
}

const newVersion = `${major}.${minor}.${patch}`;

// Update version.json
versionData.version = newVersion;
versionData.buildDate = new Date().toISOString().split('T')[0];

fs.writeFileSync(versionPath, JSON.stringify(versionData, null, 2));

// Update index.html
let indexContent = fs.readFileSync(indexPath, 'utf8');
indexContent = indexContent.replace(
  /<span id="app-version" class="version-badge">v[\d.]+<\/span>/,
  `<span id="app-version" class="version-badge">v${newVersion}</span>`
);

fs.writeFileSync(indexPath, indexContent);

console.log(`✅ Version updated to v${newVersion}`);
console.log(`📅 Build date: ${versionData.buildDate}`);
console.log('🚀 Ready for deployment!');