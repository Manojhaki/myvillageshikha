import { cp, rm } from 'node:fs/promises';

const source = new URL('../docs/', import.meta.url);
const output = new URL('../dist', import.meta.url);

// Start with an empty publish directory so removed pages and assets stay removed.
await rm(output, { recursive: true, force: true });
await cp(source, output, { recursive: true });
