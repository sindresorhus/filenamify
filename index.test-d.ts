import {expectTypeOf} from 'nz';
import filenamify, {filenamifyPath} from 'filenamify';
import browserFilenamify from 'filenamify/browser';

expectTypeOf(filenamify('report?.txt', {replacement: undefined})).toBe<string>();
expectTypeOf(filenamifyPath('reports/report?.txt', {maxLength: undefined})).toBe<string>();
expectTypeOf(browserFilenamify('report?.txt', {replacement: undefined, maxLength: undefined})).toBe<string>();
