/**
 * Creates the client review copy next to this repository.
 *
 * Usage: node scripts/review-copy/build.mjs [--replace]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { excluded, replacements, withheld } from './config.mjs';
import { findLeaks } from './leaks.mjs';
import { scrub, templates } from './scrub.mjs';
import { collectUsage, createStub, emitDeclarations } from './stubs.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const target = path.resolve(root, `../${path.basename(root)}-client-review`);
const MARKER = 'REVIEW.md';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
const matches = (file, patterns) => patterns.some(pattern => pattern.endsWith('/') ? file.startsWith(pattern) : file === pattern);
const isBinary = buffer => buffer.includes(0);

if (git(root, 'status', '--porcelain').trim()) throw new Error('Commit your changes first: the copy is built from tracked files.');
if (existsSync(target)) {
    if (!process.argv.includes('--replace')) throw new Error(`${target} exists. Pass --replace to rebuild it.`);
    if (!existsSync(path.join(target, MARKER))) throw new Error(`${target} was not created by this script, so it is left alone.`);
    rmSync(target, { recursive: true });
}

const tracked = git(root, 'ls-files').trim().split('\n').filter(file => lstatSync(path.join(root, file)).isFile());
for (const pattern of [...withheld, ...excluded]) {
    if (!tracked.some(file => matches(file, [pattern]))) throw new Error(`config.mjs lists ${pattern}, which does not exist`);
}
const isWithheld = file => matches(file, withheld);
const exists = file => tracked.includes(file);
const retained = tracked.filter(file => !isWithheld(file) && !matches(file, excluded));

const write = (file, content) => {
    mkdirSync(path.dirname(path.join(target, file)), { recursive: true });
    writeFileSync(path.join(target, file), content);
};

write(MARKER, 'Being built.\n'); // Lets a failed build be replaced

const usage = new Map();
for (const file of retained) {
    const buffer = readFileSync(path.join(root, file));
    const content = isBinary(buffer) ? buffer : scrub(file, buffer.toString('utf8'));
    write(file, content);
    if (file.endsWith('.ts')) collectUsage(file, content, isWithheld, exists, usage);
}

const declarations = new Map([
    ...emitDeclarations(root, '.', tracked.filter(file => isWithheld(file) && file.startsWith('src/'))),
    ...emitDeclarations(root, 'serverless', tracked.filter(file => isWithheld(file) && file.startsWith('serverless/'))),
]);
const stubs = new Map();
for (let size = -1; size !== JSON.stringify([...stubs]).length;) {
    size = JSON.stringify([...stubs]).length;
    for (const [file, names] of usage) {
        const errorFile = file.startsWith('serverless/') ? 'serverless/src/shared/notIncluded' : 'src/utils/notIncluded';
        const relative = path.posix.relative(path.posix.dirname(file), errorFile);
        const stub = createStub(file, declarations.get(file), names, relative.startsWith('.') ? relative : `./${relative}`);
        stubs.set(file, stub);
        collectUsage(file, stub, isWithheld, exists, usage); // Types that a stub takes from other withheld files
    }
}
for (const [file, stub] of stubs) write(file, stub);

const omitted = tracked.filter(file => isWithheld(file) && !stubs.has(file));
for (const [file, content] of Object.entries(templates({ stubs: [...stubs.keys()].sort() }))) write(file, content);

/** Packages that only withheld code uses would hint at how it works. */
function removeUnusedPackages(project) {
    const manifestPath = path.join(target, project, 'package.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const sources = execFileSync('grep', ['-rhoE', String.raw`(from|require\(|import\() ?['"][^.'"][^'"]*|^import ['"][^'"]+`, 'src', 'tests'],
        { cwd: path.join(target, project), encoding: 'utf8' });
    const isUsed = name => sources.split('\n').some(line => {
        const imported = line.slice(line.search(/['"]/) + 1);
        return imported === name || imported.startsWith(`${name}/`);
    });
    const removed = Object.keys(manifest.dependencies).filter(name => !isUsed(name));
    const typesOf = name => `@types/${name.replace(/^@(.+)\//, '$1__')}`;
    for (const name of removed) {
        delete manifest.dependencies[name];
        delete manifest.devDependencies[typesOf(name)];
    }
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    if (removed.length) {
        execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: path.dirname(manifestPath) });
    }
    return removed;
}
const removedPackages = [...removeUnusedPackages('.'), ...removeUnusedPackages('serverless')];

const privateTests = excluded.filter(file => file.includes('tests/') || file.startsWith('src/'));
const leaks = findLeaks({ root, target, withheldFiles: tracked.filter(file => isWithheld(file) || file.startsWith('docs/private/') || privateTests.includes(file)), stubs, retained, replacements });
if (leaks.length) {
    console.error(`Business logic found in the copy, nothing was committed:\n${leaks.join('\n')}`);
    process.exit(1);
}

git(target, 'init', '--quiet', '--initial-branch=main');
// A neutral author, so the copy does not reveal who or what wrote the original commits
git(target, 'config', 'user.name', path.basename(root));
git(target, 'config', 'user.email', 'noreply@example.invalid');
git(target, 'add', '--all');
git(target, 'commit', '--quiet', '--message', 'Client review copy');

console.info(`${target}\n${retained.length} files copied, ${stubs.size} stubs, ${omitted.length} internal files left out`);
console.info(`Packages removed: ${removedPackages.join(', ') || 'none'}`);
