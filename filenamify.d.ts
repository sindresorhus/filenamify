export type Options = {
	/**
	String to use as replacement for reserved filename characters.

	The replacement is normalized to NFC. Runs of non-ASCII space characters become single ASCII spaces.

	Cannot contain: `<` `>` `:` `"` `/` `\` `|` `?` `*`, control characters, Unicode format characters (zero-width space, bidirectional marks, and the like), line and paragraph separators, the noncharacters U+FFFE and U+FFFF, or unpaired surrogates.

	The zero-width joiner (U+200D) is the one format character allowed, as emoji sequences depend on it.

	If the replacement would still leave the result as a Windows reserved name, `!` is used instead.

	An empty replacement string deletes reserved characters. If sanitizing or truncating the entire name leaves an empty string, `filenamifyPath` falls back to `!`.

	@example
	```
	import filenamify from 'filenamify';

	filenamify('foo:bar', {replacement: '🐴'});
	//=> 'foo🐴bar'

	filenamify('CON', {replacement: '🐴'});
	//=> 'CON🐴'

	filenamify('CON', {replacement: ''});
	//=> 'CON!'
	```

	@default '!'
	*/
	readonly replacement?: string | undefined;

	/**
	Truncate the filename to the given length.

	Only the base of the filename is truncated, preserving the extension. If the extension itself is longer than `maxLength`, you will get a string that is longer than `maxLength`, so you need to check for that if you allow arbitrary extensions.

	Be aware that once the extension fills the budget the base is dropped entirely, so `filenamify('alpha.report.pdf', {maxLength: 3})` is `'.pdf'`. That has two consequences worth guarding against: distinct inputs can collapse to the same name, and a name that was visible becomes a hidden one because it now starts with a dot.

	The result may also exceed `maxLength` when a suffix is needed to avoid a Windows reserved name. The suffix uses the normalized replacement, with `!` as a fallback. Running the result through `filenamify` again with the same options can shorten the suffix.

	If the entire name is removed, the fallback uses the replacement, truncated as a whole. If a non-empty replacement yields no usable fallback, the result is `!` even when `maxLength` is zero.

	Must be a non-negative safe integer. Any other value throws a `TypeError`.

	Truncation stops at grapheme boundaries within the filename base. The final dot starts the extension even if it shares a grapheme cluster with the preceding character. If the remaining budget cannot fit the first grapheme of the base, the base is dropped.

	`maxLength` counts UTF-16 code units. A name of 100 code units can take up to 300 bytes in UTF-8. Check the length limit of the target filesystem if you need to write arbitrary names. The default is 100 for usability.

	@default 100
	*/
	readonly maxLength?: number | undefined;
};

/**
Convert a string to a valid filename.

Leading ASCII spaces are removed, including spaces produced by normalization or replacement.

The sanitized name is normalized to NFC before truncation, so canonically equivalent names use the same length budget.

Throws a `TypeError` if the first argument is not a string, the options argument is not an object, or an option value has the wrong type. Omit an option or pass `undefined` to use its default.

@example
```
import filenamify from 'filenamify';

filenamify('<foo/bar>');
//=> '!foo!bar!'

filenamify('foo:"bar"', {replacement: '🐴'});
//=> 'foo🐴bar🐴'
```
*/
export default function filenamify(string: string, options?: Options): string;
