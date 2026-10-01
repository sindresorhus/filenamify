import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import filenamify, {filenamifyPath} from './index.js';

const directoryName = path.dirname(fileURLToPath(import.meta.url));

const filenamifyPathBasename = name => path.basename(filenamifyPath(path.join(directoryName, name)));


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

	// Replacement validation
	assert.throws(() => filenamify('test', {replacement: '<'}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('test', {replacement: '\u{0}'}), {message: 'Replacement string cannot contain reserved filename characters'});

	// Extension exactly at maxLength
	assert.equal(filenamify('test.txt', {maxLength: 8}), 'test.txt');

	// Extension longer than maxLength - base truncated to 0
	assert.equal(filenamify('a.verylongextension', {maxLength: 5}), '.verylongextension');

	// No extension, exact maxLength
	assert.equal(filenamify('exact', {maxLength: 5}), 'exact');

	// Windows reserved names with different cases
	assert.equal(filenamify('CON'), 'CON!');
	assert.equal(filenamify('con'), 'con!');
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

test('replacement validation', () => {
	// Test that control characters in replacement throw error
	assert.throws(() => filenamify('test', {replacement: '\u{0}'}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('test', {replacement: '\u{202E}'}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('test', {replacement: 'a\u{200B}b'}), {message: 'Replacement string cannot contain reserved filename characters'});

	// Test that truly reserved characters throw error
	assert.throws(() => filenamify('test', {replacement: '<'}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('test', {replacement: 'a/b'}), {message: 'Replacement string cannot contain reserved filename characters'});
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
	assert.equal(filenamify('   \u{200B}\u{202E}   ', {replacement: 'x'}), '   xx'); // Leading spaces preserved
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
	assert.equal(filenamify('///', {replacement: ''}), ''); // Empty when replacement is empty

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

	// Nor may a lone surrogate be smuggled back in through the replacement.
	assert.throws(() => filenamify('a/b', {replacement: loneHigh}), {message: 'Replacement string cannot contain reserved filename characters'});
	assert.throws(() => filenamify('a/b', {replacement: loneLow}), {message: 'Replacement string cannot contain reserved filename characters'});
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

	// Still just whitespace: they are collapsed and stripped like a normal space.
	assert.equal(filenamify('a\u{B}'), 'a');
	assert.equal(filenamify('a\u{B}', {replacement: ' '}), 'a');
	assert.equal(filenamify('\u{B}', {replacement: ''}), '');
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
	assert.equal(filenamifyPath('a/b/'), 'a/b');
	assert.equal(filenamifyPath('a/b/c:1'), 'a/b/c!1');
	assert.equal(filenamifyPath('/foo:bar'), '/foo!bar');
});

test('maxLength validation', () => {
	// An invalid maxLength used to be silently ignored, so the caller got back a name
	// longer than the limit they asked for. Fail loudly instead.
	assert.throws(() => filenamify('foo', {maxLength: -1}), {message: 'The `maxLength` option must be a non-negative integer'});
	assert.throws(() => filenamify('foo', {maxLength: -100}), {message: 'The `maxLength` option must be a non-negative integer'});
	assert.throws(() => filenamify('foo', {maxLength: NaN}), {message: 'The `maxLength` option must be a non-negative integer'});
	assert.throws(() => filenamify('foo', {maxLength: 2.5}), {message: 'The `maxLength` option must be a non-negative integer'});
	assert.throws(() => filenamify('foo', {maxLength: Infinity}), {message: 'The `maxLength` option must be a non-negative integer'});
	assert.throws(() => filenamify('foo', {maxLength: '5'}), {message: 'The `maxLength` option must be a non-negative integer'});
	assert.throws(() => filenamify('foo', {maxLength: true}), {message: 'The `maxLength` option must be a non-negative integer'});

	// Omitting it (or passing undefined/null, like `replacement`) means the default.
	assert.equal(filenamify('foo', {maxLength: undefined}), 'foo');
	assert.equal(filenamify('foo', {maxLength: null}), 'foo');
	assert.equal(filenamify('foo', {}), 'foo');
	assert.equal(filenamify('foo'), 'foo');

	// The default still applies to a long name with no maxLength given.
	assert.equal(filenamify('a'.repeat(200)).length, 100);
	assert.equal(filenamify('a'.repeat(200), {maxLength: null}).length, 100);
});

test('replacement must be a string', () => {
	// A non-string replacement used to either throw an unrelated error
	// ("replacement is not iterable") or, for arrays, silently act as `''`
	// and delete the reserved characters instead of replacing them.
	assert.throws(() => filenamify('a/b', {replacement: 5}), {message: 'The `replacement` option must be of type string'});
	assert.throws(() => filenamify('a/b', {replacement: true}), {message: 'The `replacement` option must be of type string'});
	assert.throws(() => filenamify('a/b', {replacement: {}}), {message: 'The `replacement` option must be of type string'});
	assert.throws(() => filenamify('a/b', {replacement: []}), {message: 'The `replacement` option must be of type string'});
	assert.throws(() => filenamify('a/b', {replacement: Symbol('x')}), {message: 'The `replacement` option must be of type string'});

	// Omitting it (or passing undefined/null) means the default.
	assert.equal(filenamify('a/b', {replacement: undefined}), 'a!b');
	assert.equal(filenamify('a/b', {replacement: null}), 'a!b');
	assert.equal(filenamify('a/b'), 'a!b');

	// An explicitly empty string is still the way to delete reserved characters.
	assert.equal(filenamify('a/b', {replacement: ''}), 'ab');
});

test('options may be omitted or null', () => {
	// A `options = {}` default parameter does not cover an explicit `null`,
	// which is a common value to pass through from config or `JSON.parse`.
	assert.equal(filenamify('a/b'), 'a!b');
	assert.equal(filenamify('a/b', undefined), 'a!b');
	assert.equal(filenamify('a/b', null), 'a!b');
	assert.equal(filenamify('a/b', {}), 'a!b');
	assert.equal(filenamify('con'), 'con!');
	assert.equal(filenamify('a/b', null), 'a!b');

	assert.equal(filenamifyPath('foo:bar', null), filenamifyPath('foo:bar'));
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

	// The replacement is used whenever it yields a non-reserved name.
	assert.equal(filenamify('CON', {replacement: '🐴'}), 'CON🐴');
	assert.equal(filenamify('CON', {replacement: 'xx'}), 'CONxx');

	// `!` is only the fallback for a replacement that cannot break the reserved name.
	assert.equal(filenamify('CON', {replacement: ''}), 'CON!');
	assert.equal(filenamify('CON', {replacement: ' '}), 'CON!');
	assert.equal(filenamify('CON', {replacement: '.'}), 'CON!');
});

test('the fallback name is truncated to maxLength too', () => {
	// When truncation empties the name the replacement is used, still truncated
	// so that `maxLength` is honored wherever the budget allows.
	assert.equal(filenamify('  x', {maxLength: 1, replacement: 'abc'}), 'a');
	assert.equal(filenamify('...', {replacement: 'xx', maxLength: 1}), 'x');
	assert.equal(filenamify('...', {maxLength: 3, replacement: 'abcdef'}), 'abc');

	// When not even the first grapheme fits, the single '!' is used, which is the
	// one case that necessarily exceeds the budget.
	assert.equal(filenamify('...', {replacement: '🐴', maxLength: 1}), '!');
	assert.equal(filenamify('hello', {maxLength: 0, replacement: 'a-long-replacement'}), '!');

	// The fallback itself is still stripped of trailing dots and spaces.
	assert.equal(filenamify('hello', {maxLength: 0, replacement: 'abc. '}), '!');
	assert.equal(filenamify('hello', {maxLength: 0, replacement: '...'}), '!');
	assert.equal(filenamify('hello', {maxLength: 0, replacement: ' '.repeat(3)}), '!');

	// An explicitly empty replacement still yields an empty name.
	assert.equal(filenamify('hello', {maxLength: 0, replacement: ''}), '');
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
// The characters Windows rejects anywhere in a filename.
const reWindowsReservedCharacter = /["*\/:<>?\\\|]/v;

test('the truncated fallback has no trailing dot or space', () => {
	// Truncating the fallback can cut right after a space or period, which would
	// leave a name Windows rejects. Strip again after truncating.
	assert.equal(filenamify('...', {replacement: 'ab cd', maxLength: 3}), 'ab');
	assert.equal(filenamify('.', {replacement: 'ab cd', maxLength: 3}), 'ab');
	assert.equal(filenamify('.', {replacement: 'x y', maxLength: 2}), 'x');
	assert.equal(filenamify('.', {replacement: 'a b', maxLength: 2}), 'a');
	assert.equal(filenamify('.', {replacement: 'ab.', maxLength: 3}), 'ab');
	assert.equal(filenamify('.', {replacement: 'a.b.c', maxLength: 4}), 'a..c');
	assert.equal(filenamify('.', {replacement: 'a b c', maxLength: 4}), 'a b');

	// A replacement that is nothing but spaces and periods still falls back to '!'.
	assert.equal(filenamify('.', {replacement: '. .', maxLength: 3}), '!');
	assert.equal(filenamify('.', {replacement: ' . ', maxLength: 3}), '!');

	// Nothing but the fallback is ever affected; ordinary names still get stripped.
	assert.equal(filenamify('foo <bar ', {maxLength: 3}), 'foo');
	assert.equal(filenamify('foo<bar.', {replacement: 'ab cd', maxLength: 5}), 'fooab');
});

test('sanitizing an already-sanitized name is a no-op', () => {
	// Idempotent whenever the reserved-name suffix fits within `maxLength`.
	assert.equal(filenamify(filenamify('AUX', {replacement: 'xx'}), {replacement: 'xx'}), 'AUXxx');
	assert.equal(filenamify(filenamify('con..COM1', {replacement: 'xx'}), {replacement: 'xx'}), 'conxx..COM1');
	assert.equal(filenamify(filenamify('con.txt.txt')), 'con!.txt.txt');
	assert.equal(filenamify(filenamify('AUX', {replacement: 'xx', maxLength: 5}), {replacement: 'xx', maxLength: 5}), 'AUXxx');
	assert.equal(filenamify(filenamify('a/b‮c', {replacement: '🐴'}), {replacement: '🐴'}), 'a🐴b🐴c');

	// Known limitation: when the suffix pushes the result past `maxLength`, the
	// extra length is not visible to the truncation that already ran, so a second
	// pass shortens it. It reaches a fixed point immediately after that.
	const tight = {replacement: 'xx', maxLength: 4};
	const once = filenamify('AUX', tight);
	const twice = filenamify(once, tight);
	const thrice = filenamify(twice, tight);

	assert.equal(once, 'AUXxx');
	assert.equal(twice, 'AUXx');
	assert.equal(thrice, twice);

	// The result is a valid filename at every step.
	assert.doesNotMatch(once, /^[ .]*$/v);
	assert.doesNotMatch(twice, /^[ .]*$/v);
	assert.doesNotMatch(once, reWindowsReservedCharacter);
	assert.doesNotMatch(twice, reWindowsReservedCharacter);
});
