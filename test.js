import path from 'node:path';
import {Buffer} from 'node:buffer';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import filenamify, {filenamifyPath} from './index.js';

const directoryName = path.dirname(fileURLToPath(import.meta.url));

// The characters Windows rejects anywhere in a filename.
const reWindowsReservedCharacter = /["*\/:<>?\\\|]/v;
// The device names Windows rejects, written out rather than imported, so a change to the implementation cannot quietly relax them.
const reWindowsReservedName = /^(?:con|prn|aux|nul|conin\$|conout\$|com[\d\u{B2}\u{B3}\u{B9}]|lpt[\d\u{B2}\u{B3}\u{B9}]) *(?:\..*)?$/iv;
const reControlLikeCharacter = /[\p{Control}\p{Format}\p{Line_Separator}\p{Paragraph_Separator}\u{FFFE}\u{FFFF}]/v;
const reTrailingDotOrSpace = /[ .]$/v;
const reNothingButDotsAndSpaces = /^[ .]*$/v;

const filenamifyPathBasename = name => path.basename(filenamifyPath(path.join(directoryName, name)));

// Return the error a call throws, so a table of inputs can be compared at once.
// Only the name is compared in bulk, since Node appends the received value to
// its own messages and that wording is not ours to pin.
const throwsFrom = callback => {
	try {
		callback();
	} catch (error) {
		return error;
	}
};

const fill = (value, count) => Array.from({length: count}, () => value);

test('filenamify()', () => {
	assert.equal(filenamify('foo/bar'), 'foo!bar');
	assert.equal(filenamify('foo//bar'), 'foo!bar');
	assert.equal(filenamify('//foo//bar//'), '!foo!bar!');
	assert.equal(filenamify(String.raw`foo\\\bar`), 'foo!bar');
	assert.equal(filenamify('foo/bar', {replacement: '🐴🐴'}), 'foo🐴🐴bar');
	assert.equal(filenamify('////foo////bar////', {replacement: '(('}), '((foo((bar((');
	assert.equal(filenamify('foo\u{0}bar'), 'foo!bar');
	assert.equal(filenamify('.'), '!');
	assert.equal(filenamify('..'), '!');
	assert.equal(filenamify('./'), '!');
	assert.equal(filenamify('../'), '!');
	assert.equal(filenamify('!.foo'), '!.foo');
	assert.equal(filenamify('foo.!'), 'foo.!');
	assert.equal(filenamify('foo.bar.'), 'foo.bar');
	assert.equal(filenamify('foo.bar..'), 'foo.bar');
	assert.equal(filenamify('foo.bar...'), 'foo.bar');
	assert.equal(filenamify('con'), 'con!');
	assert.equal(filenamify('foo/bar/nul'), 'foo!bar!nul');
	assert.equal(filenamify('con', {replacement: '🐴🐴'}), 'con🐴🐴');
	assert.equal(filenamify('c/n', {replacement: 'o'}), 'cono');
	assert.equal(filenamify('c/n', {replacement: 'con'}), 'cconn');
	assert.equal(filenamify('.dotfile'), '.dotfile');
	assert.equal(filenamify('my <file name-', {replacement: '-'}), 'my -file name-');
	assert.equal(filenamify('--<abc->>>--', {replacement: '-'}), '---abc----');
	assert.equal(filenamify('-<<abc>-', {replacement: '-'}), '--abc--');
	assert.equal(filenamify('my <file name<', {replacement: '-'}), 'my -file name-');
	assert.equal(filenamify('my <file name<'), 'my !file name!');
});

test('filenamifyPath()', () => {
	assert.equal(filenamifyPathBasename('foo:bar'), 'foo!bar');
	assert.equal(
		filenamifyPathBasename('This? This is very long filename that will lose its extension when passed into filenamify, which could cause issues.csv'),
		'This! This is very long filename that will lose its extension when passed into filenamify, which.csv',
	);
	// Test trailing spaces/periods with filenamifyPath
	assert.equal(filenamifyPathBasename('foo. '), 'foo');
	assert.equal(filenamifyPathBasename('bar ...'), 'bar');
});

test('filenamify length', () => {
	// Basename length: 152
	const filename = 'this/is/a/very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_long_filename.txt';
	assert.equal(filenamify(path.basename(filename)), 'very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_v.txt');
	assert.equal(
		filenamify(path.basename(filename), {maxLength: 180}),
		'very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_long_filename.txt',
	);

	// File extension longer than `maxLength` - base gets truncated to 0
	assert.equal(filenamify('foo.asdfghjkl', {maxLength: 5}), '.asdfghjkl');

	// Basename length: 148
	const filenameNoExt = 'very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_long_filename';
	assert.equal(filenamify(filenameNoExt), 'very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_very_');
	assert.equal(filenamify(filenameNoExt, {maxLength: 20}), 'very_very_very_very_');
	assert.equal(filenamify('.asdfghjkl', {maxLength: 2}), '.asdfghjkl');
});

test('grapheme-aware truncation', () => {
	// Test emoji sequences that should not be split
	assert.equal(filenamify('👨‍👩‍👧‍👦👨‍👩‍👧‍👦👨‍👩‍👧‍👦', {maxLength: 20}), '👨‍👩‍👧‍👦');
	assert.equal(filenamify('test👨‍👩‍👧‍👦.txt', {maxLength: 12}), 'test.txt');

	// Test surrogate pairs (mathematical bold capital A)
	assert.equal(filenamify('𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀𝐀', {maxLength: 10}), '𝐀𝐀𝐀𝐀𝐀');

	// Test combining characters
	assert.equal(filenamify('é́é́é́é́é́é́é́é́é́é́', {maxLength: 10}), 'é́é́é́é́é́');

	// Test flag emojis (regional indicator symbols)
	assert.equal(filenamify('🇺🇸🇬🇧🇫🇷🇩🇪🇯🇵🇨🇳🇰🇷🇮🇹🇪🇸🇨🇦', {maxLength: 12}), '🇺🇸🇬🇧🇫🇷');

	// Test with extension and grapheme clusters - emoji families are 11 chars each
	assert.equal(filenamify('👨‍👩‍👧‍👦👨‍👩‍👧‍👦👨‍👩‍👧‍👦.txt', {maxLength: 15}), '👨‍👩‍👧‍👦.txt');
	assert.equal(filenamify('test👨‍👩‍👧‍👦👨‍👩‍👧‍👦.txt', {maxLength: 30}), 'test👨‍👩‍👧‍👦👨‍👩‍👧‍👦.txt');
});

test('Unicode normalization', () => {
	// Test NFC normalization (é vs e + combining acute)
	const decomposed = 'cafe\u{301}'; // Lowercase e + combining acute
	const precomposed = 'café'; // Precomposed lowercase é
	assert.equal(filenamify(decomposed), filenamify(precomposed));

	// Test that normalization happens before length check
	assert.equal(filenamify('cafe\u{301}abc', {maxLength: 6}), 'caféab');
});

test('edge cases', () => {
	// Empty string
	assert.equal(filenamify(''), '!');

	// Only reserved characters
	assert.equal(filenamify('///'), '!');
	assert.equal(filenamify('<<<>>>'), '!');

	// Extension exactly at maxLength
	assert.equal(filenamify('test.txt', {maxLength: 8}), 'test.txt');

	// Extension longer than maxLength - base truncated to 0
	assert.equal(filenamify('a.verylongextension', {maxLength: 5}), '.verylongextension');

	// No extension, exact maxLength
	assert.equal(filenamify('exact', {maxLength: 5}), 'exact');

	// Windows reserved names with different cases
	assert.equal(filenamify('CoN'), 'CoN!');
});

test('repeated reserved characters', () => {
	// Test that consecutive reserved characters are collapsed
	assert.equal(filenamify('foo<<<<bar', {replacement: '!'}), 'foo!bar');
	assert.equal(filenamify('foo::::bar', {replacement: '!'}), 'foo!bar');
	assert.equal(filenamify('foo////bar', {replacement: '!'}), 'foo!bar');

	// Test with empty replacement
	assert.equal(filenamify('foo<<<<bar', {replacement: ''}), 'foobar');
	assert.equal(filenamify('foo::::bar', {replacement: ''}), 'foobar');
});

test('control characters and Unicode', () => {
	// Test bidirectional control characters (security issue #39)
	assert.equal(filenamify('bar\u{202E}cod.bat'), 'bar!cod.bat');
	assert.equal(filenamify('hello\u{202D}world'), 'hello!world');
	assert.equal(filenamify('test\u{202A}\u{202B}\u{202C}'), 'test!!!');

	// Test various control characters
	assert.equal(filenamify('foo\u{0}bar'), 'foo!bar'); // Null character
	assert.equal(filenamify('foo\u{7F}bar'), 'foo!bar'); // Delete character
	assert.equal(filenamify('foo\u{80}bar'), 'foo!bar'); // C1 control
	assert.equal(filenamify('foo\u{200B}bar'), 'foo!bar'); // Zero-width space
	assert.equal(filenamify('foo\u{FEFF}bar'), 'foo!bar'); // BOM
	assert.equal(filenamify('foo\u{2028}bar'), 'foo!bar'); // Line separator
	assert.equal(filenamify('foo\u{2029}bar'), 'foo!bar'); // Paragraph separator

	// Test Unicode whitespace normalization
	assert.equal(filenamify('foo\u{A0}bar'), 'foo bar'); // Non-breaking space
	assert.equal(filenamify('foo\u{2000}bar'), 'foo bar'); // En quad
	assert.equal(filenamify('foo\u{3000}bar'), 'foo bar'); // Ideographic space
	assert.equal(filenamify('foo  \u{A0}  \u{2000}  bar'), 'foo        bar'); // Multiple Unicode spaces normalized but regular spaces preserved
	assert.equal(filenamify('foo\t\n\rbar'), 'foo bar'); // Tab, newline, carriage return
	assert.equal(filenamify('CON\u{A0}.txt'), 'CON!.txt'); // Unicode whitespace normalization creates a Windows reserved name

	// Combined test with control chars and reserved chars
	assert.equal(filenamify('foo\u{202E}/bar:baz\u{200B}.txt'), 'foo!!bar!baz!.txt');
});

test('replacement with spaces and periods (issue #45)', () => {
	// Test that spaces work as replacement in normal cases
	assert.equal(filenamify('foo/bar', {replacement: ' '}), 'foo bar');
	assert.equal(filenamify('foo:bar', {replacement: ' '}), 'foo bar');

	// Test that trailing spaces are handled correctly
	assert.equal(filenamify('foo/', {replacement: ' '}), 'foo');
	assert.equal(filenamify('foo<', {replacement: ' '}), 'foo');

	// Test edge case: only invalid characters with space replacement
	assert.equal(filenamify('///', {replacement: ' '}), '!'); // Fallback to '!'
	assert.equal(filenamify('<<<', {replacement: ' '}), '!');

	// Test periods as replacement
	assert.equal(filenamify('foo/bar', {replacement: '.'}), 'foo.bar');
	assert.equal(filenamify('foo/', {replacement: '.'}), 'foo');
	assert.equal(filenamify('///', {replacement: '.'}), '!'); // Fallback to '!'

	// Test replacement ending with space
	assert.equal(filenamify('foo/bar', {replacement: '- '}), 'foo- bar');
	assert.equal(filenamify('foo/', {replacement: '- '}), 'foo-');
	assert.equal(filenamify('///', {replacement: '- '}), '-'); // Trailing space stripped

	// Test replacement ending with period
	assert.equal(filenamify('foo/bar', {replacement: '-.'}), 'foo-.bar');
	assert.equal(filenamify('foo/', {replacement: '-.'}), 'foo-');
	assert.equal(filenamify('///', {replacement: '-.'}), '-'); // Trailing period stripped

	// Test spaces in the middle
	assert.equal(filenamify('foo/bar', {replacement: 'a b'}), 'fooa bbar');
	assert.equal(filenamify('///', {replacement: 'a b'}), 'a b');
});

test('combined transformations', () => {
	// Test NFC normalization + control chars + trailing spaces + truncation
	const input = 'café\u{202E}\u{200B}...  ';
	assert.equal(filenamify(input), 'café!!');

	// With maxLength
	const longInput = 'test\u{202E}\u{200B}' + 'x'.repeat(100) + '...  ';
	assert.equal(filenamify(longInput, {maxLength: 10}), 'test!!' + 'x'.repeat(4));

	// Everything problematic - control chars get replaced, then trailing dots/spaces removed
	assert.equal(filenamify('\u{202E}\u{200B}\u{0}...   '), '!!!');
	assert.equal(filenamify('   \u{200B}\u{202E}   ', {replacement: 'x'}), 'xx'); // Leading spaces are removed
});

test('leading spaces are removed after sanitizing the filename', () => {
	assert.equal(filenamify('\vreport.txt'), 'report.txt');
	assert.equal(filenamify('\freport.txt'), 'report.txt');
	assert.equal(filenamify('?report.txt', {replacement: '\u{A0}'}), 'report.txt');
	assert.equal(filenamify(' \tCON.txt'), 'CON!.txt');
	assert.equal(filenamify('   report.txt', {maxLength: 8}), 'repo.txt');
	assert.equal(filenamify('', {replacement: '   report', maxLength: 3}), 'rep');
});

test('Windows reserved names edge cases', () => {
	// Reserved names without extensions get suffix
	assert.equal(filenamify('CON'), 'CON!');
	assert.equal(filenamify('con'), 'con!');
	assert.equal(filenamify('Com'), 'Com'); // COM without a port number is not reserved

	// Reserved names with extensions get suffix before the extension
	assert.equal(filenamify('CON.txt'), 'CON!.txt');
	assert.equal(filenamify('con.txt'), 'con!.txt');
	assert.equal(filenamify('NUL.tar.gz'), 'NUL!.tar.gz');
	assert.equal(filenamify('COM1.log'), 'COM1!.log');
	assert.equal(filenamify('LPT9.csv'), 'LPT9!.csv');

	// With numbers
	assert.equal(filenamify('COM1'), 'COM1!');
	assert.equal(filenamify('LPT9'), 'LPT9!');
	assert.equal(filenamify('COM0'), 'COM0!'); // Preserve existing conservative behavior
	assert.equal(filenamify('LPT0'), 'LPT0!');

	// Windows ignores spaces before the extension when matching reserved names
	assert.equal(filenamify('CON .txt'), 'CON!.txt');
	assert.equal(filenamify('con  .txt'), 'con!.txt');
	assert.equal(filenamify('COM1 .txt'), 'COM1!.txt');
	assert.equal(filenamify('CONX .txt'), 'CONX .txt');

	// Replacements that would leave the name reserved fall back to a safe suffix
	assert.equal(filenamify('CON .txt', {replacement: ''}), 'CON!.txt');
	assert.equal(filenamify('CON .txt', {replacement: ' '}), 'CON!.txt');
	assert.equal(filenamify('CON .txt', {replacement: '.'}), 'CON!.txt');
	assert.equal(filenamify('CON .txt', {replacement: ' .x'}), 'CON!.txt');
	assert.equal(filenamify('CON.txt', {replacement: ''}), 'CON!.txt');
	assert.equal(filenamify('CON', {replacement: ''}), 'CON!');
	assert.equal(filenamify('CON', {replacement: ' '}), 'CON!');
	assert.equal(filenamify('CON', {replacement: '.'}), 'CON!');
	assert.equal(filenamify('CON', {replacement: 'x '}), 'CONx');
	assert.equal(filenamify('CON', {replacement: 'x.'}), 'CONx');
	assert.equal(filenamify('CON .txt', {replacement: '🐴'}), 'CON🐴.txt');
	assert.equal(filenamify('CONTEXT', {maxLength: 3, replacement: ''}), 'CON!');
	assert.equal(filenamify('C/ON.txt', {replacement: ''}), 'CON!.txt');

	// Additional Windows device names
	assert.equal(filenamify('conin$.txt'), 'conin$!.txt');
	assert.equal(filenamify('CONOUT$ .txt'), 'CONOUT$!.txt');
	assert.equal(filenamify('COM¹.txt'), 'COM¹!.txt');
	assert.equal(filenamify('COM².txt'), 'COM²!.txt');
	assert.equal(filenamify('LPT³ .txt'), 'LPT³!.txt');
});

test('replacement edge cases', () => {
	// Empty replacement
	assert.equal(filenamify('foo/bar', {replacement: ''}), 'foobar');

	// Zero-width joiner should be allowed in replacement
	assert.equal(filenamify('foo/bar', {replacement: '\u{200D}'}), 'foo‍bar');

	// Multiple character replacement
	assert.equal(filenamify('a/b/c', {replacement: '--'}), 'a--b--c');

	// JavaScript replacement tokens are treated literally
	assert.equal(filenamify('foo/bar', {replacement: '$&'}), 'foo$&bar');
	assert.equal(filenamify('foo/bar', {replacement: '$$'}), 'foo$$bar');
	assert.equal(filenamify('foo/bar', {replacement: '$`'}), 'foo$`bar');
	assert.equal(filenamify('foo/bar', {replacement: '$\''}), 'foo$\'bar');
	assert.equal(filenamify('../foo', {replacement: '$&'}), '$&foo');
});

test('file extension edge cases', () => {
	// Multiple dots - last dot is extension separator
	assert.equal(filenamify('file.backup.old.txt', {maxLength: 15}), 'file.backup.txt');
	assert.equal(filenamify('file.backup.old.txt', {maxLength: 10}), 'file.b.txt');

	// Extension-only files
	assert.equal(filenamify('.gitignore'), '.gitignore');
	assert.equal(filenamify('.gitignore...'), '.gitignore');

	// File with dots - last dot is extension
	assert.equal(filenamify('file.name.here', {maxLength: 10}), 'file..here'); // "file.name" + ".here"
	assert.equal(filenamify('file.name.here', {maxLength: 8}), 'fil.here'); // "fil" + ".here"

	// No dots
	assert.equal(filenamify('filename', {maxLength: 8}), 'filename');
	assert.equal(filenamify('verylongfilename', {maxLength: 8}), 'verylong');
});

test('truncation edge cases', () => {
	// Truncation creating Windows reserved names (must add suffix for Windows compatibility)
	assert.equal(filenamify('CONTEXT', {maxLength: 3}), 'CON!');
	assert.equal(filenamify('CON' + 'x'.repeat(200), {maxLength: 3}), 'CON!');
	assert.equal(filenamify('PRNTHING', {maxLength: 3}), 'PRN!');
	assert.equal(filenamify('COM1EXTRA', {maxLength: 4}), 'COM1!');
	assert.equal(filenamify('AUXILIARY', {maxLength: 3}), 'AUX!');
	assert.equal(filenamify('CONTEXT.txt', {maxLength: 7}), 'CON!.txt');

	// Truncation creating trailing spaces (must be stripped for Windows compatibility)
	assert.equal(filenamify('hello world', {maxLength: 6}), 'hello');
	assert.equal(filenamify('foo bar baz', {maxLength: 8}), 'foo bar');
	assert.equal(filenamify('ab cd ef', {maxLength: 6}), 'ab cd');

	// Truncation creating trailing periods (must be stripped for Windows compatibility)
	assert.equal(filenamify('test. . .', {maxLength: 6}), 'test');
	assert.equal(filenamify('dots....', {maxLength: 6}), 'dots');

	// Truncation with extension - trailing spaces/periods in base should be stripped
	assert.equal(filenamify('hello world test.txt', {maxLength: 16}), 'hello world.txt');
	assert.equal(filenamify('test.. .txt', {maxLength: 8}), 'test.txt');
});

test('trailing spaces and periods', () => {
	// Test removal of trailing spaces and periods
	assert.equal(filenamify('x.   ..'), 'x');
	assert.equal(filenamify('foo. '), 'foo');
	assert.equal(filenamify('foo '), 'foo');
	assert.equal(filenamify('foo.'), 'foo');
	assert.equal(filenamify('foo...'), 'foo');
	assert.equal(filenamify('foo   '), 'foo');
	assert.equal(filenamify('foo. . .'), 'foo');
	assert.equal(filenamify(' . . '), '!');
	assert.equal(filenamify('...'), '!');
	assert.equal(filenamify(' '.repeat(3)), '!');

	// With custom replacement
	assert.equal(filenamify(' . . ', {replacement: 'x'}), 'x');
	assert.equal(filenamify('...', {replacement: 'y'}), 'y');

	// Combined with other transformations
	assert.equal(filenamify('foo/bar.  '), 'foo!bar');
	assert.equal(filenamify('foo:bar ...'), 'foo!bar');

	// Windows reserved names with trailing spaces/periods
	assert.equal(filenamify('con .'), 'con!');
	assert.equal(filenamify('aux...'), 'aux!');
	assert.equal(filenamify('nul  '), 'nul!');

	// With maxLength and trailing spaces/periods
	assert.equal(filenamify('hello world.  ', {maxLength: 11}), 'hello world');
	assert.equal(filenamify('test...', {maxLength: 4}), 'test');

	// Ensure internal spaces/periods are not removed
	assert.equal(filenamify('foo. .bar'), 'foo. .bar');
	assert.equal(filenamify('foo  bar'), 'foo  bar');
	assert.equal(filenamify('foo...bar'), 'foo...bar');
});

test('lone surrogates', () => {
	// An unpaired surrogate has no UTF-8 encoding, so it can never reach the filesystem.
	const loneHigh = String.fromCodePoint(0xD8_00);
	const loneLow = String.fromCodePoint(0xDC_00);

	assert.equal(filenamify(`a${loneHigh}b`), 'a!b');
	assert.equal(filenamify(`a${loneLow}b`), 'a!b');
	assert.equal(filenamify(loneHigh), '!');
	assert.equal(filenamify(loneLow), '!');
	assert.ok(filenamify(`a${loneHigh}b`).isWellFormed());
	assert.ok(filenamify(`${loneHigh}${loneHigh}`, {replacement: '🐴'}).isWellFormed());

	// A well-formed pair is a real character and must survive untouched.
	assert.equal(filenamify('a\u{1F600}b'), 'a\u{1F600}b');
	assert.ok(filenamify('a\u{1F600}b').isWellFormed());

	// Even where NFC changes the code points, the pair is preserved, not split.
	assert.equal(filenamify('a\u{1D15E}b'), 'a\u{1D15E}b'.normalize('NFC'));
	assert.ok(filenamify('a\u{1D15E}b').isWellFormed());
	assert.ok(filenamify('a\u{1D15E}b').codePointAt(1) > 0xFF_FF);

	// A pair whose character is itself a format character is stripped on purpose.
	assert.equal(filenamify('a\u{E0001}b'), 'a!b');
	assert.equal(filenamify('a\u{110BD}b'), 'a!b');

	// Nor may a lone surrogate be smuggled back in through the replacement.
	assert.throws(() => filenamify('a/b', {replacement: loneHigh}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('a/b', {replacement: loneLow}), {message: 'Replacement string cannot contain reserved filename characters'});
});

test('deleting characters does not pair lone surrogates', () => {
	const options = {replacement: ''};
	assert.equal(filenamify(`a${String.fromCodePoint(0xDB_40)}\u{200B}${String.fromCodePoint(0xDC_01)}b`, options), 'ab');
	assert.equal(filenamify(`a${String.fromCodePoint(0xD8_3D)}?${String.fromCodePoint(0xDE_00)}b`, options), 'ab');
});

test('truncating to nothing still yields a usable filename', () => {
	// An empty name is not a filename: it resolves to the directory itself.
	assert.equal(filenamify('hello', {maxLength: 0}), '!');
	assert.equal(filenamify('hello world', {maxLength: 0}), '!');
	assert.equal(filenamify('con', {maxLength: 0}), '!');
	assert.equal(filenamify('', {maxLength: 0}), '!');
	assert.equal(filenamify('///', {maxLength: 0}), '!');
	assert.equal(filenamify('a'.repeat(200), {maxLength: 0}), '!');

	// An explicitly empty replacement is the one case that still yields an empty name.
	assert.equal(filenamify('hello', {maxLength: 0, replacement: ''}), '');
	assert.equal(filenamify('hello', {maxLength: 0, replacement: ' '}), '!');
	assert.equal(filenamify('hello', {maxLength: 0, replacement: '.'}), '!');

	// A budget smaller than a whole grapheme empties the base but keeps the extension.
	assert.equal(filenamify('😀.txt', {maxLength: 1}), '.txt');
});

test('maxLength validation', () => {
	// An invalid maxLength used to be silently ignored, so the caller got back a name
	// longer than the limit they asked for. Fail loudly instead.
	const invalidLengths = [-1, -100, NaN, 2.5, Infinity, Number.MAX_SAFE_INTEGER + 1, '5', true, null];
	const errors = invalidLengths.map(maxLength => throwsFrom(() => filenamify('foo', {maxLength})));
	assert.deepEqual(errors.map(error => error?.name), fill('TypeError', invalidLengths.length));
	assert.deepEqual(errors.map(error => error?.message), fill('The `maxLength` option must be a non-negative safe integer', invalidLengths.length));

	// Omitting it (or passing undefined, like `replacement`) means the default.
	assert.equal(filenamify('foo', {maxLength: undefined}), 'foo');
	assert.equal(filenamify('foo', {}), 'foo');
	assert.equal(filenamify('foo'), 'foo');

	// The default still applies to a long name with no maxLength given.
	assert.equal(filenamify('a'.repeat(200)).length, 100);
});

test('replacement must be a string', () => {
	// A non-string replacement used to either throw an unrelated error
	// ("replacement is not iterable") or, for arrays, silently act as `''`
	// and delete the reserved characters instead of replacing them.
	const invalidReplacements = [5, true, {}, [], Symbol('x'), null];
	const errors = invalidReplacements.map(replacement => throwsFrom(() => filenamify('a/b', {replacement})));
	assert.deepEqual(errors.map(error => error?.name), fill('TypeError', invalidReplacements.length));
	assert.deepEqual(errors.map(error => error?.message), fill('The `replacement` option must be of type string', invalidReplacements.length));

	// Omitting it (or passing undefined) means the default.
	assert.equal(filenamify('a/b', {replacement: undefined}), 'a!b');
	assert.equal(filenamify('a/b'), 'a!b');

	// An explicitly empty string is still the way to delete reserved characters.
	assert.equal(filenamify('a/b', {replacement: ''}), 'ab');
});

test('options must be an object when provided', () => {
	// An explicitly provided primitive is invalid, including `null` from `JSON.parse`.
	assert.equal(filenamify('a/b'), 'a!b');
	assert.equal(filenamify('a/b', undefined), 'a!b');
	assert.equal(filenamify('a/b', {}), 'a!b');
	assert.equal(filenamify('con'), 'con!');

	const invalidOptions = [null, 42, true, ''];
	assert.deepEqual(invalidOptions.map(options => throwsFrom(() => filenamify('a/b', options))?.name), fill('TypeError', invalidOptions.length));
	assert.deepEqual(invalidOptions.map(options => throwsFrom(() => filenamifyPath('foo:bar', options))?.name), fill('TypeError', invalidOptions.length));
});

test('the input must be a string', () => {
	// A non-string used to reach `normalize` and fail there, or be coerced.
	const notAString = [5, true, null, undefined, {}, ['a/b'], Symbol('x'), 10n, () => {}];
	assert.deepEqual(
		notAString.map(input => throwsFrom(() => filenamify(input))?.name),
		fill('TypeError', notAString.length),
	);

	assert.equal(throwsFrom(() => filenamify(5)).message, 'Expected a string');

	// The path helper reports the same thing, from `path` itself.
	assert.deepEqual(
		[5, null].map(input => throwsFrom(() => filenamifyPath(input))?.name),
		fill('TypeError', 2),
	);

	// A primitive string is accepted, including one holding an ill-formed code unit.
	assert.equal(filenamify('a/b'), 'a!b');
	assert.ok(filenamify(String.fromCodePoint(0xD8_00)).isWellFormed());
});

test('filenamifyPath does not resolve against the current working directory', () => {
	// `path.resolve` made the result depend on process.cwd(), so the same input
	// produced a different string depending on where the program happened to run.
	// A relative path in stays relative out, so the result cannot contain the cwd.
	assert.equal(filenamifyPath('foo:bar'), 'foo!bar');
	assert.equal(filenamifyPath('foo:bar').startsWith(directoryName), false);

	// A path that names a directory is still sanitized into a filename.
	assert.equal(filenamifyPath('.'), '!');
	assert.equal(filenamifyPath('..'), '!');
	assert.equal(filenamifyPath(''), '!');
	assert.equal(filenamifyPath('a/b/'), path.normalize('a/b'));
	assert.equal(filenamifyPath('a/b/c:1'), path.normalize('a/b/c!1'));
	assert.equal(filenamifyPath('/foo:bar'), path.normalize('/foo!bar'));
});

// eslint-disable-next-line node-test/no-skip-test -- Drive-relative paths are specific to Windows.
test('filenamifyPath keeps Windows drive-relative paths relative', {skip: path.sep !== '\\'}, () => {
	assert.equal(filenamifyPath('C:report?.txt'), 'C:report!.txt');
	assert.equal(filenamifyPath('C:.'), 'C:!');
	assert.equal(filenamifyPath('C:'), 'C:!');
	assert.equal(filenamifyPath('C:directory/../report?.txt'), 'C:report!.txt');
	assert.equal(filenamifyPath('C:/report?.txt'), String.raw`C:\report!.txt`);
});

// eslint-disable-next-line node-test/no-skip-test -- UNC roots are specific to Windows.
test('filenamifyPath adds a filename inside a UNC root', {skip: path.sep !== '\\'}, () => {
	const expected = String.raw`\\server\share\!`;
	assert.equal(filenamifyPath('//server/share'), expected);
	assert.equal(filenamifyPath('//server/share/'), expected);
	assert.equal(filenamifyPath('//server/share', {replacement: ''}), expected);
	assert.equal(filenamifyPath('//server/share/report?.txt'), String.raw`\\server\share\report!.txt`);
});

test('U+FFFC and U+FFFD are legal in filenames', () => {
	// The stripped range ran to the end of the block and swallowed the two
	// printable characters in it, replacing them as if they were noncharacters.
	assert.equal(filenamify('\u{FFFC}'), '\u{FFFC}');
	assert.equal(filenamify('\u{FFFD}'), '\u{FFFD}');
	assert.equal(filenamify('report\u{FFFD}final'), 'report\u{FFFD}final');
	assert.equal(filenamify('\u{FFFC}.txt'), '\u{FFFC}.txt');

	// The invisible interlinear annotation marks and the noncharacters stay stripped.
	assert.equal(filenamify('\u{FFF9}'), '!');
	assert.equal(filenamify('\u{FFFA}'), '!');
	assert.equal(filenamify('\u{FFFB}'), '!');
	assert.equal(filenamify('\u{FFFE}'), '!');
	assert.equal(filenamify('\u{FFFF}'), '!');
	assert.equal(filenamify('\u{FFFE}\u{FFFF}'), '!!');

	// U+FDD0 is a noncharacter but sits outside the range, so it was never stripped.
	assert.equal(filenamify('\u{FDD0}'), '\u{FDD0}');
});

test('vertical tab and form feed normalize like other whitespace', () => {
	// TAB, LF and CR all normalize to a space. VT and FF are their exact peers in
	// both `\s` and `\p{Control}`, but were missing from the whitespace class, so
	// they fell through to the control-character pass and became the replacement.
	assert.equal(filenamify('a\u{B}b'), 'a b');
	assert.equal(filenamify('a\u{C}b'), 'a b');
	assert.equal(filenamify('a\tb'), 'a b');
	assert.equal(filenamify('a\nb'), 'a b');
	assert.equal(filenamify('a\rb'), 'a b');
	assert.equal(filenamify('a\u{B}b\u{C}c'), 'a b c');
	assert.equal(filenamify('a\t\n\r\u{B}\u{C}b'), 'a b');

	// They normalize to a plain space rather than being replaced.
	assert.equal(filenamify('a\u{B}b', {replacement: '🐴'}), 'a b');
	assert.equal(filenamify('a\u{B}\u{B}b', {replacement: '🐴'}), 'a b');

	// CR LF collapses to a single space, which is what keeps it out of the ASCII
	// slicing fast path: it is the one ASCII pair that forms one two-unit
	// grapheme cluster, and a CR that survived to truncation would be split.
	assert.equal(filenamify('a\r\nb'), 'a b');
	assert.equal(filenamify('a\r\nb\r\nc'), 'a b c');
	assert.equal(filenamify('a\rb\nc'), 'a b c');
	assert.equal(filenamify('\r\n'), '!');

	// Still just whitespace: they are collapsed and stripped like a normal space.
	assert.equal(filenamify('a\u{B}'), 'a');
	assert.equal(filenamify('a\u{B}', {replacement: ' '}), 'a');
	assert.equal(filenamify('\u{B}', {replacement: ''}), '');
});

test('replacement accepts only characters valid in a filename', () => {
	// Format characters are rejected alongside the reserved set, not just the
	// control characters the readme used to mention.
	assert.throws(() => filenamify('x<y', {replacement: 'a​b'}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('x<y', {replacement: 'a‌b'}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('x<y', {replacement: 'a\u{61C}b'}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('x<y', {replacement: 'a\u{AD}b'}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('x<y', {replacement: 'a\u{FEFF}b'}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('x<y', {replacement: 'a\u{202E}b'}), {message: 'Replacement string cannot contain reserved filename characters'});

	// The zero-width joiner is the one format character that is allowed.
	assert.equal(filenamify('x<y', {replacement: '‍'}), 'x‍y');
	assert.equal(filenamify('a👨‍👩‍👧‍👦b'), 'a👨‍👩‍👧‍👦b');

	// Only U+FFFE and U+FFFF are rejected as noncharacters. The rest of the
	// noncharacter set, and the unassigned block above it, are accepted, which is
	// what the input path does with them too.
	const keptNoncharacters = [0xFD_D0, 0xFD_EF, 0xFF_F0, 0xFF_F8].map(codePoint => String.fromCodePoint(codePoint));
	assert.deepEqual(
		keptNoncharacters.map(character => filenamify('x<y', {replacement: character})),
		keptNoncharacters.map(character => `x${character}y`),
	);

	const strippedNoncharacters = [0xFF_FE, 0xFF_FF].map(codePoint => String.fromCodePoint(codePoint));
	assert.deepEqual(
		strippedNoncharacters.map(character => throwsFrom(() => filenamify('x<y', {replacement: character}))?.message),
		fill('Replacement string cannot contain reserved filename characters', strippedNoncharacters.length),
	);

	// The replacement is used whenever it yields a non-reserved name.
	assert.equal(filenamify('CON', {replacement: '🐴'}), 'CON🐴');
	assert.equal(filenamify('CON', {replacement: 'xx'}), 'CONxx');
});

test('the fallback name is truncated to maxLength too', () => {
	// When truncation empties the name the replacement is used, still truncated
	// so that `maxLength` is honored wherever the budget allows.
	assert.equal(filenamify('😀', {maxLength: 1, replacement: 'abc'}), 'a');
	assert.equal(filenamify('...', {replacement: 'xx', maxLength: 1}), 'x');
	assert.equal(filenamify('...', {maxLength: 3, replacement: 'abcdef'}), 'abc');

	// When not even the first grapheme fits, the single '!' is used, which is the
	// one case that necessarily exceeds the budget.
	assert.equal(filenamify('...', {replacement: '🐴', maxLength: 1}), '!');
	assert.equal(filenamify('hello', {maxLength: 0, replacement: 'a-long-replacement'}), '!');
	assert.equal(filenamify('hello', {maxLength: 0, replacement: 'a.report'}), '!');

	// The fallback itself is still stripped of trailing dots and spaces.
	assert.equal(filenamify('hello', {maxLength: 0, replacement: 'abc. '}), '!');
	assert.equal(filenamify('hello', {maxLength: 0, replacement: '...'}), '!');
	assert.equal(filenamify('hello', {maxLength: 0, replacement: ' '.repeat(3)}), '!');

	// Dots in the fallback are ordinary characters and do not reserve part of the budget.
	assert.equal(filenamify('...', {replacement: 'a.b ', maxLength: 3}), 'a.b');
	assert.equal(filenamify('...', {replacement: 'a.b ', maxLength: 4}), 'a.b');
	assert.equal(filenamify('...', {replacement: 'a.b ', maxLength: 2}), 'a');
});

test('ASCII truncation takes a fast path that matches segmentation', () => {
	// Pure ASCII is sliced directly, since every grapheme cluster there is one
	// code unit. Check that against an independent walk of the segmenter.
	const truncateBySegments = (input, budget) => {
		let count = 0;
		let output = '';
		for (const {segment} of new Intl.Segmenter(undefined, {granularity: 'grapheme'}).segment(input)) {
			const next = count + segment.length;
			if (next > budget) {
				break;
			}

			output += segment;
			count = next;
		}

		return output;
	};

	assert.equal(filenamify('a'.repeat(150), {maxLength: 100}), 'a'.repeat(100));
	assert.equal(filenamify('a'.repeat(150), {maxLength: 100}), truncateBySegments('a'.repeat(150), 100));
	assert.equal(filenamify('a'.repeat(150), {maxLength: 7}), 'aaaaaaa');
	assert.equal(filenamify('a'.repeat(150), {maxLength: 7}), truncateBySegments('a'.repeat(150), 7));
	assert.equal(filenamify('a'.repeat(150), {maxLength: 0}), '!');

	// Names with an extension, which is where the base/extension split applies.
	assert.equal(filenamify(`${'a'.repeat(150)}.txt`, {maxLength: 100}), `${'a'.repeat(96)}.txt`);
	assert.equal(filenamify(`${'a'.repeat(150)}.txt`, {maxLength: 100}), truncateBySegments('a'.repeat(150), 100 - '.txt'.length) + '.txt');

	// A single non-ASCII character anywhere must disable the fast path.
	assert.equal(filenamify(`😀${'a'.repeat(150)}`, {maxLength: 100}), '😀' + 'a'.repeat(98));
	assert.equal(filenamify(`😀${'a'.repeat(150)}`, {maxLength: 100}), truncateBySegments(`😀${'a'.repeat(150)}`, 100));
	assert.equal(filenamify(`${'a'.repeat(150)}😀`, {maxLength: 100}), 'a'.repeat(100));
	assert.equal(filenamify(`é${'a'.repeat(150)}`, {maxLength: 100}), 'éa'.repeat(1) + 'a'.repeat(98));
});

test('the truncated fallback has no trailing dot or space', () => {
	// Truncating the fallback can cut right after a space or period, which would
	// leave a name Windows rejects. Strip again after truncating.
	assert.equal(filenamify('...', {replacement: 'ab cd', maxLength: 3}), 'ab');
	assert.equal(filenamify('.', {replacement: 'ab cd', maxLength: 3}), 'ab');
	assert.equal(filenamify('.', {replacement: 'x y', maxLength: 2}), 'x');
	assert.equal(filenamify('.', {replacement: 'a b', maxLength: 2}), 'a');
	assert.equal(filenamify('.', {replacement: 'ab.', maxLength: 3}), 'ab');
	assert.equal(filenamify('.', {replacement: 'a.b.c', maxLength: 4}), 'a.b');
	assert.equal(filenamify('.', {replacement: 'a b c', maxLength: 4}), 'a b');

	// A replacement that is nothing but spaces and periods still falls back to '!'.
	assert.equal(filenamify('.', {replacement: '. .', maxLength: 3}), '!');
	assert.equal(filenamify('.', {replacement: ' . ', maxLength: 3}), '!');

	// Nothing but the fallback is ever affected; ordinary names still get stripped.
	assert.equal(filenamify('foo <bar ', {maxLength: 3}), 'foo');
	assert.equal(filenamify('foo<bar.', {replacement: 'ab cd', maxLength: 5}), 'fooab');
});

test('reapplying the length limit can shorten a Windows reserved-name suffix', () => {
	// These names stay the same when the reserved-name suffix fits within `maxLength`.
	assert.equal(filenamify(filenamify('AUX', {replacement: 'xx'}), {replacement: 'xx'}), 'AUXxx');
	assert.equal(filenamify(filenamify('con..COM1', {replacement: 'xx'}), {replacement: 'xx'}), 'conxx..COM1');
	assert.equal(filenamify(filenamify('con.txt.txt')), 'con!.txt.txt');
	assert.equal(filenamify(filenamify('AUX', {replacement: 'xx', maxLength: 5}), {replacement: 'xx', maxLength: 5}), 'AUXxx');
	assert.equal(filenamify(filenamify('a/b‮c', {replacement: '🐴'}), {replacement: '🐴'}), 'a🐴b🐴c');

	// When the suffix pushes the result past `maxLength`, the next pass can shorten it.
	// If the budget leaves no room for a suffix, it is added again.
	const tight = {replacement: 'xx', maxLength: 4};
	const once = filenamify('AUX', tight);
	const twice = filenamify(once, tight);
	const thrice = filenamify(twice, tight);

	assert.equal(once, 'AUXxx');
	assert.equal(twice, 'AUXx');
	assert.equal(thrice, twice);
	assert.equal(filenamify('CON-copy', {replacement: '-copy', maxLength: 3}), 'CON-copy');

	// The result is a valid filename at every step.
	assert.doesNotMatch(once, reWindowsReservedCharacter);
	assert.doesNotMatch(twice, reWindowsReservedCharacter);
	assert.doesNotMatch(once, reTrailingDotOrSpace);
	assert.doesNotMatch(twice, reTrailingDotOrSpace);
});

test('replacement whitespace is normalized before it can change the name on a second pass', () => {
	const options = {replacement: '\u{A0}'};
	const filename = filenamify('a?b', options);
	assert.equal(filename, 'a b');
	assert.equal(filenamify(filename, options), filename);
});

test('normalizing a reserved-name suffix prevents it from accumulating', () => {
	const options = {replacement: '\u{A0}.'};
	const filename = filenamify('CON.txt', options);
	assert.equal(filename, 'CON!.txt');
	assert.equal(filenamify(filename, options), filename);
});

test('replacement and deletion can create new NFC compositions before truncation', () => {
	assert.equal(filenamify('a?\u{301}b', {replacement: 'e', maxLength: 3}), 'aéb');
	assert.equal(filenamify('a?\u{301}b', {replacement: '', maxLength: 2}), 'áb');
	assert.equal(filenamify('?', {replacement: 'e\u{301}', maxLength: 1}), 'é');
	assert.equal(filenamify('CON', {replacement: '\u{301}'}), 'COŃ');
});

test('a base longer than the extension still collapses to just the extension', () => {
	// Guards the interaction between the extension-preserving split and the ASCII
	// slicing fast path: a budget smaller than the extension must empty the base
	// entirely rather than slice from a negative offset.
	assert.equal(filenamify(`${'x'.repeat(50)}.txt`, {maxLength: 3}), '.txt');
	assert.equal(filenamify(`${'x'.repeat(50)}.txt`, {maxLength: 4}), '.txt');
	assert.equal(filenamify('verylongbasename.txt', {maxLength: 4}), '.txt');
	assert.equal(filenamify(`${'x'.repeat(50)}.txt`, {maxLength: 5}), 'x.txt');
	assert.equal(filenamify(`${'x'.repeat(50)}.tar.gz`, {maxLength: 6}), 'xxx.gz');
	assert.equal(filenamify(`${'x'.repeat(50)}.txt`, {maxLength: 7}), 'xxx.txt');
	assert.equal(filenamify(`${'x'.repeat(50)}.txt`, {maxLength: 8}), 'xxxx.txt');

	// The same for a non-ASCII base, which takes the segmenter path.
	assert.equal(filenamify(`${'\u{E9}'.repeat(50)}.txt`, {maxLength: 3}), '.txt');
	assert.equal(filenamify(`${'\u{1F600}'.repeat(50)}.txt`, {maxLength: 5}), '.txt');
});

test('a replacement never leaves a trailing dot or space at the end', () => {
	// A replacement ending in a dot or space must not survive at the end of the
	// name, whichever replacement pass created it.
	assert.equal(filenamify('a\u{0}', {replacement: '.'}), 'a');
	assert.equal(filenamify('a\u{0}', {replacement: ' '}), 'a');
	assert.equal(filenamify('a\u{202E}', {replacement: '.'}), 'a');
	assert.equal(filenamify('a\u{202E}\u{202E}', {replacement: '. '}), 'a');
	assert.equal(filenamify('a<', {replacement: '.'}), 'a');
	assert.equal(filenamify('a<', {replacement: ' '}), 'a');
	assert.equal(filenamify('a<', {replacement: '- '}), 'a-');
	assert.equal(filenamify('a<', {replacement: '..'}), 'a');
	assert.equal(filenamify('a<b<', {replacement: '.'}), 'a.b');
	assert.equal(filenamify('\u{0}', {replacement: '.'}), '!');
	assert.equal(filenamify('\u{202E}', {replacement: '. '}), '!');

	// In the middle nothing is stripped: only the trailing occurrence is.
	assert.equal(filenamify('a<b', {replacement: '.'}), 'a.b');
	assert.equal(filenamify('a.b.c', {replacement: '.'}), 'a.b.c');

	// Stripping before truncation matters: a trailing dot left in place would be
	// read as an extension and take its length out of the base's budget.
	assert.equal(filenamify('ab<', {replacement: '.', maxLength: 2}), 'ab');
	assert.equal(filenamify('abc<', {replacement: '.', maxLength: 3}), 'abc');
	assert.equal(filenamify('abcd<', {replacement: ' ', maxLength: 3}), 'abc');
	assert.equal(filenamify('abcd<', {replacement: '.', maxLength: 4}), 'abcd');
	assert.equal(filenamify('abcd<', {replacement: '..', maxLength: 4}), 'abcd');
});

test('the documented examples match the implementation', () => {
	// Guards the readme and the type definitions against drifting from the code.
	assert.equal(filenamify('<foo/bar>'), '!foo!bar!');
	assert.equal(filenamify('foo:"bar"', {replacement: '🐴'}), 'foo🐴bar🐴');
	assert.equal(filenamifyPath('foo:bar'), 'foo!bar');
	assert.equal(filenamify('CON', {replacement: '🐴'}), 'CON🐴');
	assert.equal(filenamify('CON', {replacement: ''}), 'CON!');

	// Prose claims made in the readme.
	assert.doesNotMatch(filenamify(String.raw`<>:"/\|?*`), reWindowsReservedCharacter);
	assert.equal(filenamify('foo.'), 'foo');
	assert.equal(filenamify('foo '), 'foo');
	assert.equal(filenamify('a'.repeat(200)).length, 100);
	assert.equal(filenamify(`${'a'.repeat(200)}.txt`), `${'a'.repeat(96)}.txt`);
	assert.equal(filenamify('a\u{202E}b').includes('\u{202E}'), false);
	assert.equal(filenamify('a\u{A0}b'), 'a b');
	assert.equal(filenamify('a\u{2000}b'), 'a b');
	assert.equal(filenamify('a\u{3000}b'), 'a b');
});

test('the reserved-name suffix may exceed maxLength by the length of replacement', () => {
	// The suffix added to avoid a Windows reserved name is `replacement`, so the
	// overshoot is bounded by its length, not by one character.
	assert.equal(filenamify('CON', {replacement: 'xxx', maxLength: 4}), 'CONxxx');
	assert.equal(filenamify('CON', {replacement: 'a.b.c', maxLength: 4}), 'CONa.b.c');
	assert.equal(filenamify('con', {replacement: 'con', maxLength: 3}), 'concon');
	assert.equal(filenamify('...', {replacement: 'CON', maxLength: 3}), 'CONCON');
	assert.equal(filenamify('CON', {replacement: 'abcdefgh', maxLength: 5}), 'CONabcdefgh');

	// The fallback is a single character, so it overshoots by at most one.
	assert.equal(filenamify('hello', {maxLength: 0, replacement: 'abcdefgh'}), '!');

	// Every result is still a valid filename however far it overshoots.
	const overshooting = filenamify('CON', {replacement: 'xxx', maxLength: 4});
	assert.equal(overshooting, 'CONxxx');
	assert.doesNotMatch(overshooting, reWindowsReservedCharacter);
	assert.doesNotMatch(overshooting, reTrailingDotOrSpace);
});

test('an empty replacement deletes rather than replaces', () => {
	// Documented behavior: the only case that yields an empty, unusable name.
	assert.equal(filenamify('///', {replacement: ''}), '');
	assert.equal(filenamify('...', {replacement: ''}), '');
	assert.equal(filenamify('', {replacement: ''}), '');
	assert.equal(filenamify('foo/bar', {replacement: ''}), 'foobar');
	assert.equal(filenamify('CON', {replacement: ''}), 'CON!');

	// Through the path helper the final component is still kept, since a path has
	// to end in a filename, but with the same fallback `filenamify` uses.
	assert.equal(filenamifyPath('x/:', {replacement: ''}), path.normalize('x/!'));
	assert.equal(filenamifyPath('x/:'), path.normalize('x/!'));

	// A non-empty replacement never produces an empty name.
	assert.equal(filenamify('///', {replacement: '!'}), '!');
	assert.equal(filenamify('///', {replacement: ' '}), '!');
	assert.equal(filenamify('///', {replacement: '.'}), '!');
});

test('maxLength counts UTF-16 code units', () => {
	// Documented behavior: a 100-code-unit name can be well over 255 bytes.
	const name = filenamify('あ'.repeat(200));
	assert.equal(name.length, 100);
	assert.ok(Buffer.byteLength(name, 'utf8') > 255);
	assert.equal(filenamify('😀'.repeat(100)), '😀'.repeat(50));
});

test('filenamifyPath always ends in a filename', () => {
	// An empty replacement can delete the filename entirely. Joining an empty
	// component collapses the path to a directory, so a caller could be handed
	// `foo` or `.` where a file name was expected.
	assert.equal(filenamifyPath('foo/???', {replacement: ''}), path.normalize('foo/!'));
	assert.equal(filenamifyPath('a/..', {replacement: ''}), path.normalize('a/!'));
	assert.equal(filenamifyPath('?', {replacement: ''}), '!');
	assert.equal(filenamifyPath('a/???', {replacement: ''}), path.normalize('a/!'));
	assert.equal(filenamifyPath('/', {replacement: ''}), path.normalize('/!'));

	// The default replacement never had this problem.
	assert.equal(filenamifyPath('foo/???'), path.normalize('foo/!'));
	assert.equal(filenamifyPath('?'), '!');

	// `filenamify` on its own still returns an empty string, since deleting the
	// reserved characters is what an empty replacement asks for.
	assert.equal(filenamify('???', {replacement: ''}), '');

	// The final component is a usable filename, not a directory.
	assert.doesNotMatch(path.basename(filenamifyPath('foo/???', {replacement: ''})), /^[ .]*$/v);
	assert.doesNotMatch(path.basename(filenamifyPath('?', {replacement: ''})), /^[ .]*$/v);
});

test('filenamifyPath normalizes the path like path.join', () => {
	// Documented behavior: not resolved, but still normalized.
	assert.equal(filenamifyPath('a/../b/c'), path.normalize('b/c'));
	assert.equal(filenamifyPath('a/./b'), path.normalize('a/b'));
	assert.equal(filenamifyPath('x//y'), path.normalize('x/y'));
	assert.equal(filenamifyPath('a/b/.'), path.normalize('a/b/!'));
	assert.equal(filenamifyPath('/a/../b'), path.normalize('/b'));
	assert.equal(filenamifyPath('./foo:bar'), 'foo!bar');
});

test('truncation keeps whole grapheme clusters within the base', () => {
	// One enormous cluster cannot fit in any sane budget, so the base is dropped
	// rather than cut in half, and this must not go quadratic.
	const combining = '\u{301}'.repeat(20_000);
	assert.equal(filenamify(`a${combining}.txt`), '.txt');

	// Regional indicators pair up into flags, so an odd one out is not split.
	const flags = '\u{1F1FA}\u{1F1F8}'.repeat(200);
	const flagOutput = filenamify(flags, {maxLength: 100});
	assert.equal(flagOutput.length % 4, 0);
	assert.ok(flagOutput.startsWith('\u{1F1FA}\u{1F1F8}'));

	// The base ends before the last dot, even if that dot shares a grapheme with the preceding character.
	assert.equal(filenamify('a\u{D4E}.txt', {maxLength: 5}), 'a.txt');
});

test('the options object is not mutated and can be reused', () => {
	const options = {replacement: '-', maxLength: 20};
	assert.deepEqual(options, {replacement: '-', maxLength: 20});

	// The same object reused gives the same answers as an equivalent literal.
	assert.equal(filenamify('aaa/bbb/ccc.txt', options), 'aaa-bbb-ccc.txt');
	assert.equal(filenamify('zzz/yyy.txt', options), filenamify('zzz/yyy.txt', {replacement: '-', maxLength: 20}));
	assert.deepEqual(options, {replacement: '-', maxLength: 20});
});

test('filenamifyPath sanitizes exactly what filenamify does', () => {
	// The path helper must replace the final component with the same name
	// filenamify would produce, leaving the directory untouched.
	const viaPath = (name, replacement, maxLength) => path.basename(
		filenamifyPath(`some/dir/${name}`, {replacement, maxLength}),
	);

	// The path helper substitutes '!' when the name sanitizes to nothing.
	assert.equal(viaPath('con', '!', undefined), 'con!');
	assert.equal(viaPath('CON.txt', '.', 3), '.txt');
	assert.equal(viaPath('foo.', '!', undefined), 'foo');
	assert.equal(viaPath('...', '.', undefined), '!');
	assert.equal(viaPath('foo bar', '!', undefined), 'foo bar');
	assert.equal(viaPath('é', '🐴', 0), '!');
	assert.equal(viaPath('!!!.docx', '!', undefined), '!!!.docx');
	assert.equal(viaPath('a:b*c?d', '.', 30), 'a.b.c.d');
	assert.equal(viaPath('x'.repeat(60), '!', 30), 'x'.repeat(30));

	// The directory part is never sanitized or reordered.
	assert.equal(filenamifyPath('a<b/c:d'), path.normalize('a<b/c!d'));
	assert.equal(filenamifyPath('a:b/c<d'), path.normalize('a:b/c!d'));
});

test('a long extension can discard the base entirely', () => {
	// The extension is always preserved whole, so once it fills the budget the
	// base is dropped. That silently turns distinct names into one name, and
	// turns a visible file into a hidden one.
	const longExtension = `.report-${'x'.repeat(120)}`;
	assert.equal(filenamify(`alpha${longExtension}`), filenamify(`bravo${longExtension}`));
	assert.ok(filenamify(`alpha${longExtension}`).startsWith('.'));
	assert.ok(!filenamify(`alpha${longExtension}`).includes('alpha'));
	assert.ok(!filenamify(`alpha${longExtension}`).includes('bravo'));

	// The same happens at a small maxLength, well before the 100 character default.
	assert.equal(filenamify('alpha.report.pdf', {maxLength: 3}), '.pdf');
	assert.equal(filenamify('bravo.report.pdf', {maxLength: 3}), '.pdf');
	assert.equal(filenamify('alpha.report.pdf', {maxLength: 5}), 'a.pdf');
	assert.equal(filenamify('charlie.report.pdf', {maxLength: 5}), 'c.pdf');

	// A name that was already hidden stays exactly as it was.
	assert.equal(filenamify('.pdf'), '.pdf');
	assert.equal(filenamify('.gitignore', {maxLength: 2}), '.gitignore');
});

test('every input and option combination obeys the documented invariants', () => {
	// The tests above pin one input each. This one crosses the inputs that have
	// historically broken this library with the options that interact with them
	// and holds every combination to the same rules, so an edge case nobody
	// thought to assert still has to come out a usable filename.
	//
	// How far a result may exceed `maxLength` is not checked here, since that
	// depends on the extension being preserved and on the reserved-name suffix
	// rather than on any single rule. The focused tests above pin each of those.

	const inputs = [
		'',
		'.',
		'..',
		'...',
		'.gitignore',
		'.gitignore...',
		'!',
		'foo.',
		'foo ',
		'foo. . .',
		'CON',
		'con',
		'CoN',
		'NUL.txt',
		'aux...',
		'COM1',
		'LPT9',
		'conin$',
		'con .txt',
		'CONX .txt',
		'CONTEXT',
		'CONTEXT.txt',
		'foo/bar',
		'foo//bar',
		String.raw`foo\\bar`,
		'///',
		'<foo/bar>',
		'a:b*c?d',
		'x'.repeat(30),
		'foo\u{0}bar',
		'foo\u{7}bar',
		'bar\u{202E}cod.bat',
		'foo\u{200B}bar',
		'foo\u{FEFF}bar',
		'foo\u{2028}bar',
		'foo\u{2029}bar',
		'a\u{A0}b',
		'a\u{B}b',
		'a\u{C}b',
		'a\tb',
		'a\nb',
		'a\rb',
		'a\u{B}\rb\u{C}c',
		'\u{FFFC}',
		'\u{FFFD}',
		'\u{FDD0}',
		'\u{FFFE}',
		'\u{FFFF}',
		'a\u{D800}b',
		'a\u{DC00}b',
		'a😀b',
		'👨‍👩‍👧‍👦',
		'🇺🇸🇬🇧',
		'café',
		'é',
		'é'.repeat(60),
		'x'.repeat(150),
		`${'x'.repeat(150)}.txt`,
		`${'x'.repeat(150)}.tar.gz`,
		`alpha.report${'.x'.repeat(130)}`,
		'hello world test.txt',
		'test.. .txt',
		'ab.cd.ef',
	];

	const optionSets = [
		{},
		{replacement: ''},
		{replacement: ' '},
		{replacement: '.'},
		{replacement: '..'},
		{replacement: '- '},
		{replacement: '.x'},
		{replacement: '🐴'},
		{replacement: '\u{200D}'},
		{replacement: 'a.b.c'},
		{replacement: 'CON'},
		{maxLength: 0},
		{maxLength: 1},
		{maxLength: 3},
		{maxLength: 8},
		{maxLength: 100},
		{replacement: '', maxLength: 0},
		{replacement: 'xx', maxLength: 4},
		{replacement: 'ab cd', maxLength: 3},
		{replacement: '.', maxLength: 2},
	];

	const violations = [];
	const record = (context, output, rule) => {
		violations.push(`${context} -> ${JSON.stringify(output)}: ${rule}`);
	};

	for (const input of inputs) {
		for (const options of optionSets) {
			const context = `${JSON.stringify(input)} ${JSON.stringify(options)}`;
			const {replacement = '!'} = options;
			const output = filenamify(input, options);

			if (!output.isWellFormed()) {
				record(context, output, 'not well-formed UTF-8');
			}

			if (reWindowsReservedCharacter.test(output)) {
				record(context, output, 'keeps a reserved character');
			}

			// The zero-width joiner is the one character the pass deliberately keeps.
			if (reControlLikeCharacter.test(output.replaceAll('\u{200D}', ''))) {
				record(context, output, 'keeps a control or format character');
			}

			if (reTrailingDotOrSpace.test(output)) {
				record(context, output, 'ends in a dot or a space');
			}

			if (reWindowsReservedName.test(output)) {
				record(context, output, 'is a Windows reserved name');
			}

			// An explicitly empty replacement is the one documented way to get nothing.
			if (replacement !== '') {
				if (output === '') {
					record(context, output, 'is empty');
				}

				if (reNothingButDotsAndSpaces.test(output)) {
					record(context, output, 'is not a filename');
				}
			}

			// The result stays in NFC even when a Windows suffix is added after truncation.
			if (output !== output.normalize('NFC')) {
				record(context, output, 'is not in NFC');
			}

			// A path always ends in a filename that obeys the same rules.
			const basename = path.basename(filenamifyPath(`dir/${input}`, options));
			if (!basename.isWellFormed()
				|| reNothingButDotsAndSpaces.test(basename)
				|| reTrailingDotOrSpace.test(basename)
				|| reWindowsReservedCharacter.test(basename)
				|| reWindowsReservedName.test(basename)) {
				record(context, basename, 'the path helper returned an unusable name');
			}
		}
	}

	assert.deepEqual(violations, []);
});

test('the browser entry point stays free of node builtins', async () => {
	// The readme documents `filenamify/browser` as the import to use when the
	// bundle is shipped through webpack or similar, which only works while the
	// module pulls in nothing that needs a polyfill. Nothing else here would
	// notice a `node:path` import creeping in.
	const source = await readFile(new URL('filenamify.js', import.meta.url), 'utf8');
	assert.doesNotMatch(source, /from 'node:/v);

	// It is the same function, and the documented example still holds.
	const {default: browserFilenamify, ...browserExports} = await import('filenamify/browser');
	assert.deepEqual(browserExports, {});
	assert.equal(browserFilenamify, filenamify);
	assert.equal(browserFilenamify('<foo/bar>'), '!foo!bar!');
});
