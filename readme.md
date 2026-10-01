# filenamify

> Convert a string to a valid safe filename

On Unix-like systems, `/` is reserved. On Windows, [`<>:"/\|?*`](http://msdn.microsoft.com/en-us/library/aa365247%28VS.85%29#naming_conventions) along with trailing periods and spaces are reserved.

This module also removes non-printable control characters (including Unicode bidirectional marks) and normalizes Unicode whitespace.

## Install

```sh
npm install filenamify
```

## Usage

```js
import filenamify from 'filenamify';

filenamify('<foo/bar>');
//=> '!foo!bar!'

filenamify('foo:"bar"', {replacement: '🐴'});
//=> 'foo🐴bar🐴'
```

## API

### filenamify(string, options?)

Convert a string to a valid filename.

Leading ASCII spaces are removed, including spaces produced by normalization or replacement.

The sanitized name is normalized to NFC before truncation, so canonically equivalent names use the same length budget.

Throws a `TypeError` if the first argument is not a string, the options argument is not an object, or an option value has the wrong type. Omit an option or pass `undefined` to use its default.

### filenamifyPath(path, options?)

Convert the filename in a path to a valid filename and return the augmented path.

The output path stays relative if the input is relative. Parent directories are normalized using the platform's path rules, and only the final component is sanitized. For example, `filenamifyPath('dir/..')` returns `dir/!` on POSIX and `dir\!` on Windows. If the platform's path parser recognizes the input as a root with no basename, the filename is added inside that root.

```js
import {filenamifyPath} from 'filenamify';

filenamifyPath('foo:bar');
//=> 'foo!bar'
```

#### options

Type: `object`

##### replacement

Type: `string`\
Default: `'!'`

String to use as replacement for reserved filename characters.

The replacement is normalized to NFC. Runs of non-ASCII space characters become single ASCII spaces.

Cannot contain: `<` `>` `:` `"` `/` `\` `|` `?` `*`, control characters, Unicode format characters (zero-width space, bidirectional marks, and the like), line and paragraph separators, the noncharacters U+FFFE and U+FFFF, or unpaired surrogates.

The zero-width joiner (U+200D) is the one format character allowed, as emoji sequences depend on it.

If the replacement would still leave the result as a Windows reserved name, `!` is used instead.

An empty replacement string deletes reserved characters. If sanitizing or truncating the entire name leaves an empty string, `filenamifyPath` falls back to `!`.

```js
import filenamify from 'filenamify';

filenamify('foo:bar', {replacement: '🐴'});
//=> 'foo🐴bar'

filenamify('CON', {replacement: '🐴'});
//=> 'CON🐴'

filenamify('CON', {replacement: ''});
//=> 'CON!'
```

##### maxLength

Type: `number`\
Default: `100`

Truncate the filename to the given length.

Only the base of the filename is truncated, preserving the extension. If the extension itself is longer than `maxLength`, you will get a string that is longer than `maxLength`, so you need to check for that if you allow arbitrary extensions.

Be aware that once the extension fills the budget the base is dropped entirely, so `filenamify('alpha.report.pdf', {maxLength: 3})` is `'.pdf'`. That has two consequences worth guarding against: distinct inputs can collapse to the same name, and a name that was visible becomes a hidden one because it now starts with a dot.

The result may also exceed `maxLength` when a suffix is needed to avoid a Windows reserved name. The suffix uses the normalized replacement, with `!` as a fallback. Running the result through `filenamify` again with the same options can shorten the suffix.

If the entire name is removed, the fallback uses the replacement, truncated as a whole. If a non-empty replacement yields no usable fallback, the result is `!` even when `maxLength` is zero.

Must be a non-negative safe integer. Any other value throws a `TypeError`.

Truncation stops at grapheme boundaries within the filename base. The final dot starts the extension even if it shares a grapheme cluster with the preceding character. If the remaining budget cannot fit the first grapheme of the base, the base is dropped.

`maxLength` counts UTF-16 code units. A name of 100 code units can take up to 300 bytes in UTF-8. Check the length limit of the target filesystem if you need to write arbitrary names. The default is 100 for usability.

## Browser-only import

You can also import `filenamify/browser`, which only imports `filenamify` and not `filenamifyPath`, which relies on `path` being available or polyfilled. Importing `filenamify` this way is therefore useful when it is shipped using `webpack` or similar tools, and if `filenamifyPath` is not needed.

The browser runtime must support the RegExp `v` flag and `String.prototype.isWellFormed`. Grapheme-aware truncation also requires `Intl.Segmenter`.

```js
import filenamify from 'filenamify/browser';

filenamify('<foo/bar>');
//=> '!foo!bar!'
```

## Related

- [filenamify-cli](https://github.com/sindresorhus/filenamify-cli) - CLI for this module
- [filenamify-url](https://github.com/sindresorhus/filenamify-url) - Convert a URL to a valid filename
- [valid-filename](https://github.com/sindresorhus/valid-filename) - Check if a string is a valid filename
- [unused-filename](https://github.com/sindresorhus/unused-filename) - Get a unused filename by appending a number if it exists
- [slugify](https://github.com/sindresorhus/slugify) - Slugify a string
