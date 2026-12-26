#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const rootDir = resolve(new URL('..', import.meta.url).pathname);
const targetVersion = process.argv[2];

if (!targetVersion) {
  console.error('Usage: node scripts/sync-versions.mjs <version>');
  process.exit(1);
}

const packageFiles = [
  'package.json',
  'projects/ui-grid/package.json',
  'projects/ui-grid-core/package.json',
  'projects/ui-grid-react/package.json',
  'projects/ui-grid-solid/package.json',
  'projects/ui-grid-vanilla/package.json',
  'projects/ui-grid-vanilla-wasm/package.json',
];

const packageLockFiles = [
  'package-lock.json',
  'projects/ui-grid/package-lock.json',
  'projects/ui-grid-core/package-lock.json',
  'projects/ui-grid-react/package-lock.json',
  'projects/ui-grid-solid/package-lock.json',
  'projects/ui-grid-vanilla/package-lock.json',
  'projects/ui-grid-vanilla-wasm/package-lock.json',
];

const internalPackages = [
  '@ornery/ui-grid',
  '@ornery/ui-grid-core',
  '@ornery/ui-grid-react',
  '@ornery/ui-grid-solid',
  '@ornery/ui-grid-vanilla',
  '@ornery/ui-grid-vanilla-wasm',
];

function updatePackageJson(filePath) {
  const absolutePath = resolve(rootDir, filePath);
  const raw = readFileSync(absolutePath, 'utf8');
  const pkg = JSON.parse(raw);

  if (typeof pkg.version === 'string') {
    pkg.version = targetVersion;
  }

  for (const depField of [
    'dependencies',
    'devDependencies',
    'peerDependencies',
    'optionalDependencies',
  ]) {
    const deps = pkg[depField];
    if (!deps || typeof deps !== 'object') continue;

    for (const name of internalPackages) {
      if (deps[name] && !deps[name].startsWith('file:')) {
        deps[name] = withExistingPrefix(deps[name], targetVersion);
      }
    }
  }

  syncPeerDependenciesMeta(pkg);

  writeFileSync(absolutePath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  console.log(`updated ${filePath}`);
}

function withExistingPrefix(current, version) {
  if (current.startsWith('file:')) return current;
  if (current.startsWith('^')) return `^${version}`;
  if (current.startsWith('~')) return `~${version}`;
  return version;
}

function updatePackageLock(filePath) {
  const absolutePath = resolve(rootDir, filePath);
  const raw = readFileSync(absolutePath, 'utf8');
  const lock = JSON.parse(raw);

  if (typeof lock.version === 'string') {
    lock.version = targetVersion;
  }

  if (lock.packages && typeof lock.packages === 'object') {
    for (const [pkgPath, pkg] of Object.entries(lock.packages)) {
      if (!pkg || typeof pkg !== 'object') continue;

      const localManifest = resolve(dirname(absolutePath), pkgPath, 'package.json');
      const isReleasePackage = packageFiles.some((file) => resolve(rootDir, file) === localManifest);
      if (pkgPath === '' || (isReleasePackage && pkg.link !== true)) {
        pkg.version = targetVersion;
      }

      for (const depField of [
        'dependencies',
        'devDependencies',
        'peerDependencies',
        'optionalDependencies',
      ]) {
        const deps = pkg[depField];
        if (!deps || typeof deps !== 'object') continue;

        for (const name of internalPackages) {
          if (deps[name] && !deps[name].startsWith('file:')) {
            deps[name] = withExistingPrefix(deps[name], targetVersion);
          }
        }
      }

      syncPeerDependenciesMeta(pkg);
    }
  }

  if (lock.dependencies && typeof lock.dependencies === 'object') {
    for (const [name, dep] of Object.entries(lock.dependencies)) {
      if (!internalPackages.includes(name) || !dep || typeof dep !== 'object') continue;
      dep.version = targetVersion;
    }
  }

  writeFileSync(absolutePath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
  console.log(`updated ${filePath}`);
}

function syncPeerDependenciesMeta(pkg) {
  const peerDependenciesMeta = pkg.peerDependenciesMeta;
  if (!peerDependenciesMeta || typeof peerDependenciesMeta !== 'object') {
    return;
  }

  const peerDependencies =
    pkg.peerDependencies && typeof pkg.peerDependencies === 'object' ? pkg.peerDependencies : {};

  for (const name of internalPackages) {
    if (peerDependenciesMeta[name] && !peerDependencies[name]) {
      delete peerDependenciesMeta[name];
    }
  }

  if (Object.keys(peerDependenciesMeta).length === 0) {
    delete pkg.peerDependenciesMeta;
  }
}

for (const file of packageFiles) {
  updatePackageJson(file);
}

for (const file of packageLockFiles) {
  updatePackageLock(file);
}

console.log(`\nVersion sync complete: ${targetVersion}`);
