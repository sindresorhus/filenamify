import {type Options} from './filenamify.js';

/**
Convert the filename in a path to a valid filename and return the augmented path.

The path is not resolved against the current working directory, so a relative path in gives a relative path out.

@example
```
import {filenamifyPath} from 'filenamify';

filenamifyPath('foo:bar');
//=> 'foo!bar'
```
*/
export default function filenamifyPath(path: string, options?: Options): string;

export type {Options} from './filenamify.js';
