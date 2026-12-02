import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schema = path.join(root, 'prisma', 'schema.prisma');
const postgresSchema = path.join(root, 'prisma', '.postgresql.prisma');
const require = createRequire(import.meta.url);
const prismaManifest = require.resolve('prisma/package.json');
const prismaCli = path.resolve(path.dirname(prismaManifest), require(prismaManifest).bin.prisma);
const sqliteProvider = 'provider = "sqlite"';
const template = fs.readFileSync(schema, 'utf8');
if (!template.includes(sqliteProvider)) {
  throw new Error('El esquema base debe usar SQLite.');
}

const command = process.argv[2];
if (command !== 'generate' && command !== 'schema') {
  throw new Error('Usa generate para el cliente o schema para el SQL inicial.');
}

fs.writeFileSync(postgresSchema, template.replace(sqliteProvider, 'provider = "postgresql"'), { flag: 'wx' });
try {
  const args = command === 'generate'
    ? ['generate', '--schema', postgresSchema]
    : ['migrate', 'diff', '--from-empty', '--to-schema-datamodel', postgresSchema, '--script'];
  const output = execFileSync(process.execPath, [prismaCli, ...args], { cwd: root, encoding: 'utf8' });
  process.stdout.write(output);
} finally {
  fs.unlinkSync(postgresSchema);
}
