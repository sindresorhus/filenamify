export type Options = {
	/**
	String to use as replacement for reserved filename characters.

	Cannot contain: `<` `>` `:` `"` `/` `\` `|` `?` `*`, control characters, Unicode format characters (zero-width space, bidirectional marks, and the like), or unpaired surrogates.

	The zero-width joiner (U+200D) is the one format character allowed, as emoji sequences depend on it.

	If the replacement would still leave the result as a Windows reserved name, `!` is used instead.

	@example
	```
	import filenamify from 'filenamify';

	filenamify('CON', {replacement: '🐴'});
	//=> 'CON🐴'

	filenamify('CON', {replacement: ''});
	//=> 'CON!'
	```

	@default '!'
	*/
	readonly replacement?: string;

	/**
	Truncate the filename to the given length.

	Only the base of the filename is truncated, preserving the extension. If the extension itself is longer than `maxLength`, you will get a string that is longer than `maxLength`, so you need to check for that if you allow arbitrary extensions.

	The result may also exceed `maxLength` by one character when a suffix is needed to avoid a Windows reserved name, or when the whole name was truncated away and replaced with the single-character fallback.

Running the result back through `filenamify` with the same options is a no-op, except in the first case: the suffix is added after truncation has already run, so a second pass shortens the extra characters. It reaches a fixed point from then on.

	Must be a non-negative integer. Any other value throws a `TypeError`.

	Truncation is grapheme-aware and will not split Unicode characters (surrogate pairs or extended grapheme clusters). If the remaining budget (after accounting for the extension) is smaller than a whole grapheme, the base filename may be truncated to an empty string to avoid splitting.

	Systems generally allow up to 255 characters, but we default to 100 for usability reasons.

	@default 100
	*/
	readonly maxLength?: number;
};

/**
Convert a string to a valid filename.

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
