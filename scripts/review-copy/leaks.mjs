/** Looks for text of withheld and excluded files inside the finished copy. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { publicTypes } from './config.mjs';

const MIN_LINE_LENGTH = 30;
const MIN_STRING_LENGTH = 14;

const normalize = line => line.trim().replace(/\s+/g, ' ');

/** Comments, code lines and text literals that are long enough to be recognisable. */
function getFragments(file, text) {
    const fragments = new Set(text.split('\n').map(normalize).filter(line => line.length >= MIN_LINE_LENGTH));
    if (!file.endsWith('.ts')) return fragments;

    const visit = node => {
        if (ts.isImportDeclaration(node)) return;
        const value = ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node) ? node.text : '';
        for (const line of value.split('\n').map(normalize)) {
            if (line.length >= MIN_STRING_LENGTH) fragments.add(line);
        }
        ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
    return fragments;
}

/** Names and value types are part of the interface that stubs keep. Text in quotes never is. */
const isInterface = line => publicTypes.includes(line) || !/['"`]/.test(line) && (
    /^(export )?(default |const |interface |type )?\w+( extends \w+)?( =)? ?[{;]?$/.test(line)
    || /^\w+\??: [\w.<>[\], |]+;$/.test(line)
    || /^(export )?type \w+ = [\w<>,.[\] |]+;$/.test(line)
    || /^\): [\w<>[\]]+ \{$/.test(line));

const isImport = line => /^(import |\} from )/.test(line);

export function findLeaks({ root, target, withheldFiles, stubs, retained, replacements }) {
    const readRoot = file => readFileSync(path.join(root, file), 'utf8');
    // Text that the retained originals contain as well is not specific to withheld code
    const shared = normalize(retained.filter(file => /\.(ts|md|json|yml|mjs)$/.test(file)).map(readRoot).join('\n'));

    const copied = execFileSync('find', ['.', '-type', 'f', '-not', '-path', './.git/*', '-not', '-name', 'package-lock.json'],
        { cwd: target, encoding: 'utf8' }).trim().split('\n');
    const copy = new Map(copied.map(file => [file, normalize(readFileSync(path.join(target, file), 'utf8'))]));

    const leaks = [];
    for (const source of withheldFiles) {
        for (const fragment of getFragments(source, readRoot(source))) {
            if (isImport(fragment) || shared.includes(fragment)) continue;
            for (const [file, text] of copy) {
                if (isInterface(fragment) && stubs.has(file.slice(2))) continue;
                if (text.includes(fragment)) leaks.push(`${file} contains text of ${source}: ${fragment.slice(0, 100)}`);
            }
        }
    }
    for (const [file, text] of copy) {
        for (const [secret] of replacements) if (text.includes(secret)) leaks.push(`${file} contains ${secret}`);
        if (/(^|\/)(\.env(?!\.example)|dist|docs\/private)(\/|$)|\.map$/.test(file)) leaks.push(`${file} must not be copied`);
    }
    return leaks;
}
