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
// deliberately left alone, as both are printable and legal in a filename.
// An unpaired surrogate has no UTF-8 encoding, so it can never be part of a real filename.
// The lookarounds match only an *unpaired* surrogate, so well-formed pairs (astral characters) survive.
const reUnsafeChars = /[\p{Control}\p{Format}\p{Line_Separator}\p{Paragraph_Separator}\u{FFFE}\u{FFFF}]|(?<![\u{D800}-\u{DBFF}])[\u{DC00}-\u{DFFF}]|[\u{D800}-\u{DBFF}](?![\u{DC00}-\u{DFFF}])/gv;
// Derived from the same pattern so the two cannot drift apart.
const reUnsafeCharsTest = new RegExp(reUnsafeChars.source, 'v');
const isZeroWidthJoiner = char => char === '\u{200D}';
const reRepeatedReservedCharacters = /(?<reserved>[\u{0}-\u{1F}"*\/:<>?\\\|]){2,}/gv; // eslint-disable-line no-control-regex, regexp/no-control-character

// For validating replacement string - only truly reserved characters, not trailing spaces/periods
const reReplacementReservedCharacters = /[\u{0}-\u{1F}"*\/:<>?\\\|]/v; // eslint-disable-line no-control-regex, regexp/no-control-character

// Normalize various Unicode whitespace characters to regular space
// This is `\s` minus the plain space, the line/paragraph separators (handled as
// control characters), and the BOM, so that regular spaces are left untouched.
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
	const candidate = (baseWithoutTrailingSpaces + replacement + extension).replace(reTrailingDotsAndSpaces, '');

	return reWindowsReservedName.test(candidate)
		? baseWithoutTrailingSpaces + '!' + extension
		: candidate;
}

export default function filenamify(string, options) {
	if (typeof string !== 'string') {
		throw new TypeError('Expected a string');
	}

	// A default parameter only covers `undefined`, so `null` still needs handling here.
	options ??= {};

	const replacement = options.replacement ?? '!';

	if (typeof replacement !== 'string') {
		throw new TypeError('The `replacement` option must be of type string');
	}

	const allowedLength = options.maxLength ?? MAX_FILENAME_LENGTH;
	if (!Number.isSafeInteger(allowedLength) || allowedLength < 0) {
		throw new TypeError('The `maxLength` option must be a non-negative integer');
	}

	const hasReservedChars = reReplacementReservedCharacters.test(replacement);
	const hasUnsafeChars = [...replacement].some(char => reUnsafeCharsTest.test(char) && !isZeroWidthJoiner(char));

	if (hasReservedChars || hasUnsafeChars) {
		throw new Error('Replacement string cannot contain reserved filename characters');
	}

	// Normalize to NFC first to stabilize byte representation and length calculations across platforms.
	string = string.normalize('NFC');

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
	string = string.replaceAll(reUnsafeChars, char => isZeroWidthJoiner(char) ? char : replacement);

	// Trim trailing spaces and periods again (in case replacement created new ones)
	string = string.replace(reTrailingDotsAndSpaces, '');

	// Truncate before Windows reserved name check (truncation can create reserved names)
	string = truncateFilename(string, allowedLength);

	// Strip trailing spaces/periods after truncation (truncation can create them)
	string = string.replace(reTrailingDotsAndSpaces, '');

	// Fall back only once truncation is done, since truncating can empty the name.
	// An empty name is not a filename: it resolves to the directory itself.
	if (string.length === 0) {
		// Use the replacement with trailing spaces/periods stripped, truncating it
		// too so that `maxLength` is still honored wherever the budget allows.
		string = truncateFilename(replacement.replace(reTrailingDotsAndSpaces, ''), allowedLength);
		// Truncation can cut right after a space or period, so strip once more.
		string = string.replace(reTrailingDotsAndSpaces, '');
		// If still empty and replacement wasn't explicitly empty, use '!' as fallback
		if (string.length === 0 && replacement.length > 0) {
			string = '!';
		}
	}

	// Check for Windows reserved names after truncation and stripping
	// Windows compatibility takes precedence over maxLength, so the result may exceed it
	string = ensureNonWindowsReservedName(string, replacement);

	return string;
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
