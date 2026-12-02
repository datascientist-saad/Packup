const fs = require('fs');
const path = require('path');
const mod = require('embedded-postgres');
const EmbeddedPostgres = mod.default || mod;

const port = Number(process.env.PG_PORT || 5433);
const user = 'packup';
const password = 'packup';
const databaseDir = path.join(__dirname, '..', 'data', 'pg');

async function main() {
  fs.mkdirSync(path.dirname(databaseDir), { recursive: true });
  const pg = new EmbeddedPostgres({
    databaseDir,
    user,
    password,
    port,
    persistent: true,
  });

  if (!fs.existsSync(path.join(databaseDir, 'PG_VERSION'))) {
    await pg.initialise();
  }
  await pg.start();
  const { Client } = require('pg');
  const admin = new Client({ host: '127.0.0.1', port, user, password, database: 'postgres' });
  await admin.connect();
  const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', ['packup']);
  if (existing.rowCount === 0) {
    await admin.query("CREATE DATABASE packup WITH ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'");
    console.log('Created UTF-8 database packup');
  }
  await admin.end();
  console.log(`PostgreSQL listening on 127.0.0.1:${port} (user ${user})`);

  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
