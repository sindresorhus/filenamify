import path from 'node:path';
import filenamify from './filenamify.js';

export default function filenamifyPath(filePath, options) {
	// Deliberately not `path.resolve`d: resolving would both make the result
	// depend on the current working directory and swallow inputs that name a
	// directory (`.`, `..`, `''`), returning it unsanitized instead.
	const {dir: directory, base: basename} = path.parse(filePath);

	// A path must end in a filename. An empty replacement can delete the name
	// outright, and joining an empty component collapses the path back to a
	// directory, so fall back the same way `filenamify` does.
	const filename = filenamify(basename, options) || '!';

	// Joining a bare Windows drive with a filename adds a root separator.
	return path.sep === '\\' && /^[A-Za-z]:$/v.test(directory)
		? directory + filename
		: path.join(directory, filename);
}
