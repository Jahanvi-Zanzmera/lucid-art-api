export type Primitive = string | number | boolean | null | undefined;

function isPlainObject(value: any): boolean {
    if (value === null || typeof value !== 'object') return false;
    return Object.prototype.toString.call(value) === '[object Object]';
}

function isObjectId(value: any): boolean {
    return (
        value && typeof value === 'object' && (
            value._bsontype === 'ObjectID' || value.constructor?.name === 'ObjectId'
        )
    );
}

export function renameId<T extends Record<string, any>>(doc: T): T {
    if (!isPlainObject(doc)) {
        return doc;
    }
    // A shallow copy avoids mutating the original. Spreading a Mongoose document would copy its
    // internals, including fields that its toJSON hides.
    const copy: any = { ...(typeof doc.toJSON === 'function' ? doc.toJSON() : doc) };
    if (copy._id !== undefined) {
        copy.id = isObjectId(copy._id) ? String(copy._id) : copy._id;
        delete copy._id;
    }
    return copy as T;
}

export function renameIdDeep<T>(input: T, visited = new WeakSet<any>()): T {
    // Preserve primitives
    if (input === null || typeof input !== 'object') {
        return input;
    }

    // Preserve Dates
    if (input instanceof Date) {
        return input;
    }

    // Convert ObjectId-like values to strings
    if (isObjectId(input)) {
        return String(input) as unknown as T;
    }

    // Handle arrays
    if (Array.isArray(input)) {
        return input.map((item) => renameIdDeep(item, visited)) as unknown as T;
    }

    // Only process plain objects; leave other instances intact
    if (!isPlainObject(input)) {
        return input;
    }

    // Check for circular references
    if (visited.has(input)) {
        return input;
    }
    visited.add(input);

    const renamed = renameId(input as any);
    const result: any = { ...renamed };
    for (const key of Object.keys(result)) {
        result[key] = renameIdDeep(result[key], visited);
    }
    return result as T;
}
