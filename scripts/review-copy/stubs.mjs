/**
 * Builds typed stubs from the declarations that the TypeScript compiler emits. Implementation text is
 * never read into a stub, so it cannot leak by accident.
 */
import path from 'node:path';
import ts from 'typescript';
import { opaqueReturns, WITHHELD_COMMENT } from './config.mjs';

const printer = ts.createPrinter({ removeComments: true });

const resolveImport = (fromFile, specifier, exists) => {
    if (!specifier.startsWith('.')) return null;
    const base = path.posix.join(path.posix.dirname(fromFile), specifier);
    return [`${base}.ts`, `${base}/index.ts`].find(exists) ?? null;
};

/** Emits the declaration of each withheld file, without comments. */
export function emitDeclarations(root, project, files) {
    const configPath = path.join(root, project, 'tsconfig.json');
    const { config } = ts.readConfigFile(configPath, ts.sys.readFile);
    const { options, fileNames } = ts.parseJsonConfigFileContent(config, ts.sys, path.dirname(configPath));
    const program = ts.createProgram(fileNames, {
        ...options, noEmit: false, declaration: true, emitDeclarationOnly: true, removeComments: true, sourceMap: false,
    });
    const declarations = new Map();
    for (const file of files) {
        const source = program.getSourceFile(path.join(root, file));
        if (!source) throw new Error(`${file} is not part of ${configPath}`);
        const { diagnostics } = program.emit(source, (_name, text) => declarations.set(file, text), undefined, true);
        if (diagnostics.length) {
            throw new Error(ts.flattenDiagnosticMessageText(diagnostics[0].messageText, '\n'));
        }
    }
    return declarations;
}

/** Collects which exports of withheld files a retained file uses, and which members of those exports. */
export function collectUsage(file, text, isWithheld, exists, usage) {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const localNames = new Map();
    const use = (target, name) => {
        const names = usage.get(target) ?? usage.set(target, new Map()).get(target);
        return names.get(name) ?? names.set(name, new Set()).get(name);
    };
    const visit = node => {
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            const target = node.moduleSpecifier && resolveImport(file, node.moduleSpecifier.text, exists);
            if (target && isWithheld(target)) {
                const clause = ts.isImportDeclaration(node) ? node.importClause : node.exportClause;
                if (clause?.name) localNames.set(clause.name.text, use(target, 'default'));
                const elements = clause?.namedBindings?.elements ?? clause?.elements ?? [];
                for (const { name, propertyName } of elements) {
                    localNames.set(name.text, use(target, (propertyName ?? name).text));
                }
            }
        }
        if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
            localNames.get(node.expression.text)?.add(node.name.text);
        }
        ts.forEachChild(node, visit);
    };
    visit(source);
}

const isExported = node => node.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword);

const print = (node, source) => printer.printNode(ts.EmitHint.Unspecified, node, source);

const referencedNames = node => {
    const names = new Set();
    const visit = child => {
        if (ts.isIdentifier(child)) names.add(child.text);
        ts.forEachChild(child, visit);
    };
    visit(node);
    return names;
};

function callable(node, source, label) {
    const parameters = node.parameters
        .map(parameter => print(parameter, source).replace(/^(\.{3})?(\w+)/, '$1_$2'))
        .join(', ');
    const typeParameters = node.typeParameters?.length
        ? `<${node.typeParameters.map(parameter => print(parameter, source)).join(', ')}>` : '';
    const returnType = opaqueReturns[label] ?? print(node.type, source);
    const statement = returnType.startsWith('Promise<') ? 'return Promise.reject(' : 'throw ';
    const end = returnType.startsWith('Promise<') ? ');' : ';';
    return {
        signature: `${typeParameters}(${parameters}): ${returnType}`,
        body: `{\n    // ${WITHHELD_COMMENT}\n    ${statement}new NotIncludedError('${label}')${end}\n}`,
    };
}

const indent = text => text.replace(/^(?=.)/gm, '    ');

function stubObject(name, type, members, source, file) {
    const properties = [];
    for (const member of type.members) {
        const memberName = member.name?.getText(source);
        if (!members.has(memberName)) continue;
        const callableNode = ts.isMethodSignature(member) ? member
            : member.type && ts.isFunctionTypeNode(member.type) ? member.type : null;
        if (!callableNode) throw new Error(`${file}: ${name}.${memberName} is used but is not a function. Hide it behind a function first.`);
        const { signature, body } = callable(callableNode, source, `${name}.${memberName}`);
        properties.push(`${memberName}${signature} ${body},`);
    }
    return `{\n${indent(properties.join('\n\n'))}\n}`;
}

/**
 * Returns the stub of one file. `usage` maps each needed export to the members that are read from it.
 * Everything else is dropped, so unused internals stay private.
 */
export function createStub(file, declaration, usage, errorImport) {
    const source = ts.createSourceFile(file, declaration, ts.ScriptTarget.Latest, true);
    const statements = [...source.statements];
    const defaultName = statements.find(ts.isExportAssignment)?.expression.getText(source);
    const needed = new Map([...usage].map(([name, members]) => [name === 'default' ? defaultName : name, members]));

    const nameOf = statement => statement.name?.text
        ?? (ts.isVariableStatement(statement) ? statement.declarationList.declarations[0].name.text : undefined);

    const output = new Map();
    const queue = [...needed.keys()];
    while (queue.length) {
        const name = queue.shift();
        if (output.has(name)) continue;
        const statement = statements.find(candidate => nameOf(candidate) === name);
        if (!statement) continue; // Imported from another module, handled below
        const prefix = isExported(statement) || name !== defaultName ? 'export ' : '';
        let text;
        if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
            text = print(statement, source);
        } else if (ts.isFunctionDeclaration(statement)) {
            const { signature, body } = callable(statement, source, name);
            text = `${prefix}function ${name}${signature} ${body}`;
        } else if (ts.isVariableStatement(statement)) {
            const { type } = statement.declarationList.declarations[0];
            if (type && ts.isFunctionTypeNode(type)) {
                const { signature, body } = callable(type, source, name);
                text = `${prefix}const ${name} = ${signature} => ${body};`;
            } else if (type && ts.isTypeLiteralNode(type)) {
                text = `${prefix}const ${name} = ${stubObject(name, type, needed.get(name) ?? new Set(), source, file)};`;
            } else {
                throw new Error(`${file}: the constant ${name} is used outside withheld code. Hide it behind a function first.`);
            }
        } else {
            throw new Error(`${file}: ${name} has a form that cannot be stubbed`);
        }
        output.set(name, text);
        const parsed = ts.createSourceFile('stub.ts', text, ts.ScriptTarget.Latest, true);
        for (const reference of referencedNames(parsed)) queue.push(reference);
    }

    const body = [...output.values()].join('\n\n');
    const used = referencedNames(ts.createSourceFile('stub.ts', body, ts.ScriptTarget.Latest, true));
    const imports = [];
    for (const statement of statements.filter(ts.isImportDeclaration)) {
        const { name, namedBindings } = statement.importClause ?? {};
        const parts = [];
        if (name && used.has(name.text)) parts.push(name.text);
        if (namedBindings && ts.isNamespaceImport(namedBindings) && used.has(namedBindings.name.text)) {
            parts.push(`* as ${namedBindings.name.text}`);
        } else if (namedBindings?.elements) {
            const elements = namedBindings.elements.filter(element => used.has(element.name.text));
            if (elements.length) parts.push(`{ ${elements.map(element => element.getText(source)).join(', ')} }`);
        }
        if (parts.length) imports.push(`import ${parts.join(', ')} from '${statement.moduleSpecifier.text}';`);
    }
    if (body.includes('NotIncludedError')) imports.push(`import { NotIncludedError } from '${errorImport}';`);

    const ending = usage.has('default') ? `\n\nexport default ${defaultName};` : '';
    return `${imports.length ? `${imports.join('\n')}\n\n` : ''}${body}${ending}\n`;
}
