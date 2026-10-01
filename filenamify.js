import filenameReservedRegex, {windowsReservedNameRegex} from 'filename-reserved-regex';

// Doesn't make sense to have longer filenames
const MAX_FILENAME_LENGTH = 100;

const reRelativePath = /^\.+[\/\\]|^\.+$/v;
// The `^` alternative stops these two from being quadratic. Without it, an unanchored trailing
// match like /[. ]+$/ is quadratic, because every start position rescans the whole run.
const reTrailingDotsAndSpaces = /(?:^|(?<=[^ .]))[ .]+$/v;
const reTrailingSpaces = /(?:^|(?<=[^ ])) +$/v;
const reWindowsReservedName = windowsReservedNameRegex();

// Remove all problematic characters except zero-width joiner (\u200D) needed for emoji.
// The two trailing noncharacters are stripped explicitly; U+FFFC and U+FFFD are
// deliberately left alone, as both are printable and legal in a filename. The
// unassigned code points U+FFF0-U+FFF8 below them are left alone for the same
// reason, consistent with U+FDD0-U+FDEF which were never stripped.
const reUnsafeCharacter = /[[\p{Control}\p{Format}\p{Line_Separator}\p{Paragraph_Separator}\u{FFFE}\u{FFFF}]--\u{200D}]/v;
// Use the same pattern for validation and replacement.
const reUnsafeCharacters = new RegExp(reUnsafeCharacter.source, 'gv');

// An unpaired surrogate has no UTF-8 encoding, so it can never be part of a real
// filename. The `v` flag treats a well-formed pair as a single code point, so
// this pattern matches only unpaired surrogates.
const reUnpairedSurrogate = /\p{Surrogate}/gv;
const reRepeatedReservedCharacters = /(?<reserved>[\u{0}-\u{1F}"*\/:<>?\\\|]){2,}/gv; // eslint-disable-line no-control-regex, regexp/no-control-character

// For validating replacement string - only truly reserved characters, not trailing spaces/periods
const reReplacementReservedCharacters = /[\u{0}-\u{1F}"*\/:<>?\\\|]/v; // eslint-disable-line no-control-regex, regexp/no-control-character

// Normalize various Unicode whitespace characters to regular space
// This is `\s` minus the plain space, the line/paragraph separators (replaced by
// the unsafe-character pass) and the BOM, so regular spaces are left untouched.
const reUnicodeWhitespace = /[\t\n\v\f\r\u{A0}\u{1680}\u{2000}-\u{200A}\u{202F}\u{205F}\u{3000}]+/gv;

// Every grapheme cluster in pure ASCII is a single code unit except CR LF, which
// forms one two-unit cluster, so a string containing CR must go through the
// segmenter instead of being sliced.
const reSliceableAscii = /[\P{ASCII}\r]/v;

let segmenter;
function getSegmenter() {
	segmenter ??= new Intl.Segmenter(undefined, {granularity: 'grapheme'});
	return segmenter;
}

function truncateFilename(filename, maxLength) {
	if (filename.length <= maxLength) {
		return filename;
	}

	const extensionIndex = filename.lastIndexOf('.');

	// No extension - simple truncation
	if (extensionIndex === -1) {
		return truncateByGraphemeBudget(filename, maxLength);
	}

	// Has extension - preserve it and truncate base
	const base = filename.slice(0, extensionIndex);
	const extension = filename.slice(extensionIndex);
	const baseBudget = Math.max(0, maxLength - extension.length);
	const truncatedBase = truncateByGraphemeBudget(base, baseBudget);

	// Strip trailing spaces from base (not periods - they're not trailing in final filename)
	return truncatedBase.replace(reTrailingSpaces, '') + extension;
}

function ensureNonWindowsReservedName(filename, replacement) {
	if (!reWindowsReservedName.test(filename)) {
		return filename;
	}

	const extensionIndex = filename.indexOf('.');
	const base = extensionIndex === -1 ? filename : filename.slice(0, extensionIndex);
	const baseWithoutTrailingSpaces = base.replace(reTrailingSpaces, '');
	const extension = extensionIndex === -1 ? '' : filename.slice(extensionIndex);
	const candidate = (baseWithoutTrailingSpaces + replacement + extension).replace(reTrailingDotsAndSpaces, '').normalize('NFC');

	return reWindowsReservedName.test(candidate)
		? baseWithoutTrailingSpaces + '!' + extension
		: candidate;
}

export default function filenamify(string, options = {}) {
	if (typeof string !== 'string') {
		throw new TypeError('Expected a string');
	}

	// Only omitted options or `undefined` select the default options object.
	if (typeof options !== 'object' || options === null) {
		throw new TypeError('Expected an options object');
	}

	const {replacement: requestedReplacement = '!', maxLength = MAX_FILENAME_LENGTH} = options;
	if (typeof requestedReplacement !== 'string') {
		throw new TypeError('The `replacement` option must be of type string');
	}

	if (!Number.isSafeInteger(maxLength) || maxLength < 0) {
		throw new TypeError('The `maxLength` option must be a non-negative safe integer');
	}

	// An ill-formed replacement would smuggle an unpaired surrogate into the output.
	if (reReplacementReservedCharacters.test(requestedReplacement)
		|| reUnsafeCharacter.test(requestedReplacement)
		|| !requestedReplacement.isWellFormed()) {
		throw new Error('Replacement string cannot contain reserved filename characters');
	}

	const replacement = requestedReplacement.replaceAll(reUnicodeWhitespace, ' ').normalize('NFC');

	// Only scan ill-formed strings, before deleting characters could join two unpaired surrogates.
	if (!string.isWellFormed()) {
		string = string.replaceAll(reUnpairedSurrogate, () => replacement);
	}

	// Normalize Unicode whitespace to single spaces
	string = string.replaceAll(reUnicodeWhitespace, ' ');

	if (replacement.length > 0) {
		string = string.replaceAll(reRepeatedReservedCharacters, '$<reserved>');
	}

	// Trim trailing spaces and periods (Windows rule) - do this BEFORE replacements
	// so they get stripped rather than replaced
	string = string.replace(reTrailingDotsAndSpaces, '');

	string = string.replace(reRelativePath, () => replacement);
	string = string.replace(filenameReservedRegex(), () => replacement);
	string = string.replaceAll(reUnsafeCharacters, () => replacement);

	// Strip leading spaces and trim the end again, since replacements can create spaces and dots.
	string = string.trimStart().replace(reTrailingDotsAndSpaces, '');

	// Normalize to NFC before measuring length. Replacing or deleting characters can create new compositions.
	string = string.normalize('NFC');

	// Truncate before Windows reserved name check (truncation can create reserved names)
	string = truncateFilename(string, maxLength);

	// Strip trailing spaces/periods after truncation (truncation can create them)
	string = string.replace(reTrailingDotsAndSpaces, '');

	// Fall back only once truncation is done, since truncating can empty the name.
	// An empty name is not a filename: it resolves to the directory itself.
	if (string.length === 0 && replacement.length > 0) {
		// Remove leading spaces before applying the budget, then strip trailing dots and spaces.
		const fallback = truncateByGraphemeBudget(replacement.trimStart(), maxLength);
		// A replacement that leaves nothing usable falls back to '!'.
		string = fallback.replace(reTrailingDotsAndSpaces, '') || '!';
	}

	// Check for Windows reserved names after truncation and stripping
	// Windows compatibility takes precedence over maxLength, so the result may exceed it
	return ensureNonWindowsReservedName(string, replacement);
}

function truncateByGraphemeBudget(input, budget) {
	if (input.length <= budget) {
		return input;
	}

	// Slicing is equivalent to segmenting here, and avoids by far the most
	// expensive code path.
	if (!reSliceableAscii.test(input)) {
		return input.slice(0, budget);
	}

	let count = 0;
	let output = '';
	for (const {segment} of getSegmenter().segment(input)) {
		const next = count + segment.length;
		if (next > budget) {
			break;
		}

		output += segment;
		count = next;
	}

	return output;
}
