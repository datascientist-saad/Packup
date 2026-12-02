const { Client } = require('pg');

async function main() {
  const admin = new Client({
    host: '127.0.0.1',
    port: 5433,
    user: 'packup',
    password: 'packup',
    database: 'postgres',
  });
  await admin.connect();
  await admin.query('DROP DATABASE IF EXISTS packup');
  await admin.query("CREATE DATABASE packup WITH ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'");
  await admin.end();
  const db = new Client({
    host: '127.0.0.1',
    port: 5433,
    user: 'packup',
    password: 'packup',
    database: 'packup',
  });
  await db.connect();
  const result = await db.query('SHOW server_encoding');
  console.log(result.rows);
  await db.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
