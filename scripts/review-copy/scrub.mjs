/** Removes private details from files that are copied, and writes the files that only the copy has. */
import { privateSections, replacements, withoutComments, WITHHELD_COMMENT } from './config.mjs';

/** Fails loudly when the source changed, so a rule can never silently stop working. */
function edit(file, text, pattern, replacement) {
    const result = text.replace(pattern, replacement);
    if (result === text) throw new Error(`${file}: the scrub rule ${pattern} no longer matches`);
    return result;
}

const removeComments = text => text
    .replace(/^\s*\/\*\*?[\s\S]*?\*\/\n/gm, '')
    .replace(/^\s*\/\/.*\n/gm, '')
    .replace(/[ \t]+\/\/ .*$/gm, '');

/** Examples and long descriptions in the API docs can state terms, prices or how a feature works. */
const scrubDocs = text => text
    .replace(/^ \*\s+example: .*\n/gm, '')
    .replace(/^ \* {5}description: .*\n/gm, '');

const rules = {
    'src/model/artwork.model.ts': (file, text) => edit(file, text, /\n\s+weights: \{[^}]*\},/, ''),
    'src/model/user.model.ts': (file, text) => edit(file, text, /, weights: \{[^}]*\}/, ''),
    'src/model/platform-settings.model.ts': (file, text) => edit(file, text, /, default: (?:\[[^\]]*\]|[^,}\s]+)/g, ''),
    'CLAUDE.md': (file, text) => privateSections.reduce(
        (result, title) => edit(file, result, new RegExp(`## ${title.replace(/[()]/g, '\\$&')}\\n[\\s\\S]*?(?=\\n## |$)`), ''),
        text.replace(/ The only exception is response streaming.*$/m, ''),
    ).replace(/\n{3,}/g, '\n\n').trimEnd() + '\n',
    'README.md': (file, text) => edit(file, text, '## Setup',
        '> This is a review copy. Business logic was replaced with stubs. See [REVIEW.md](REVIEW.md).\n\n## Setup'),
};

export function scrub(file, original) {
    let text = original;
    if (withoutComments.includes(file)) text = removeComments(text);
    if (file.startsWith('src/docs/')) text = scrubDocs(text);
    if (rules[file]) text = rules[file](file, text);
    return replacements.reduce((result, [from, to]) => result.replaceAll(from, to), text);
}

const source = body => `${body}\n`;

export const templates = ({ stubs }) => ({
    'src/utils/notIncluded.ts': source(`import { CustomError } from '../middleware/errorHandler';

/** Thrown by every stub, so a withheld function can never look like a working one. */
export class NotIncludedError extends CustomError {
    constructor(name: string) {
        super(\`\${name} is not included in review copy\`, 501, true, 'NOT_INCLUDED');
    }
}`),
    'serverless/src/shared/notIncluded.ts': source(`/** Thrown by every stub, so a withheld function can never look like a working one. */
export class NotIncludedError extends Error {
    constructor(name: string) {
        super(\`\${name} is not included in review copy\`);
        this.name = 'NotIncludedError';
    }
}`),
    'tests/reviewCopy.test.ts': source(`import './helpers/env';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculatePlatformFee } from '../src/service/payment/pricing.service';

test('withheld functions say that they are not included', async () => {
    await assert.rejects(calculatePlatformFee(100), { statusCode: 501, message: /not included in review copy/ });
});`),
    'REVIEW.md': `# About this review copy

This copy is for judging code quality, structure and security. It installs, builds, type checks, lints and passes its tests.

## What is withheld

The product's own rules are not included: pricing and checkout, license assignment, search and ranking, statistics, moderation, the assistant and its prompts, recommendations, license texts, onboarding questions and the watermark method.

Each withheld file was replaced with a typed stub that has the interface the rest of the code uses. Every function in it contains this comment and throws a "not included in review copy" error:

\`\`\`
${WITHHELD_COMMENT}
\`\`\`

Nothing in this copy imitates a withheld result. Parts of the assistant that only withheld code uses are left out completely, and so are the tests of withheld rules.

Default values for fees and payouts, search weights, examples in the API docs and names of live infrastructure were also removed or replaced.

## What works

Sign-up, sign-in, sessions, profiles, projects, uploads, notifications, email templates, access control, validation, security headers, rate limits and error handling are the real code.

Endpoints that depend on a stub answer with an error of status 501, or 500 where the controller has its own error handling. This includes public listings, cart, checkout and statistics.

## Check it

You need Node.js 20 or later.

\`\`\`bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
\`\`\`

Integration tests are skipped without a MongoDB replica set. To include them:

\`\`\`bash
MONGODB_TEST_URI="mongodb://127.0.0.1:27017/?replicaSet=rs0" npm test
\`\`\`

The Lambda functions are checked separately:

\`\`\`bash
cd serverless
npm ci
npm run typecheck
npm test
\`\`\`

## Stubs

${stubs.map(file => `- \`${file}\``).join('\n')}
`,
});
