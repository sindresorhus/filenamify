import path from 'node:path';
import filenamify from './filenamify.js';

export default function filenamifyPath(filePath, options) {
	// Deliberately not `path.resolve`d: resolving would both make the result
	// depend on the current working directory and swallow inputs that name a
	// directory (`.`, `..`, `''`), returning it unsanitized instead.
	return path.join(path.dirname(filePath), filenamify(path.basename(filePath), options));
}
