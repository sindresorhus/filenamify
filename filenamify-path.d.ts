import {type Options} from './filenamify.js';

/**
Convert the filename in a path to a valid filename and return the augmented path.

The output path stays relative if the input is relative. Parent directories are normalized using the platform's path rules, and only the final component is sanitized. For example, `filenamifyPath('dir/..')` returns `dir/!` on POSIX and `dir\!` on Windows. If the platform's path parser recognizes the input as a root with no basename, the filename is added inside that root.

@example
```
import {filenamifyPath} from 'filenamify';

filenamifyPath('foo:bar');
//=> 'foo!bar'
```
*/
export default function filenamifyPath(path: string, options?: Options): string;

export type {Options} from './filenamify.js';
