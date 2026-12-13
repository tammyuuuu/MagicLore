import {readFileSync} from 'node:fs';
import {solarFile} from '../../src/western/solarVersion.js';
import {decodeSolarTable} from '../../src/western/solarTable.js';
export const encoded=readFileSync(new URL('../../'+solarFile,import.meta.url),'utf8').split('"')[1];
export const sunAt=await decodeSolarTable(encoded);
