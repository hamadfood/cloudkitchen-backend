require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.RDS_ENDPOINT,
  port: parseInt(process.env.RDS_PORT || '5432'),
  database: process.env.RDS_DATABASE_NAME,
  user: process.env.RDS_USERNAME,
  password: process.env.RDS_PASSWORD,
  ssl: {
    rejectUnauthorized: false
  },
  connectionTimeoutMillis: 5000,
});

async function testConnection() {
  console.log('🔌 Testing RDS PostgreSQL connection...');
  console.log(`Endpoint: ${process.env.RDS_ENDPOINT}`);
  console.log(`Database: ${process.env.RDS_DATABASE_NAME}`);
  console.log(`User: ${process.env.RDS_USERNAME}`);
  console.log('');
  
  try {
    const result = await pool.query('SELECT NOW() as current_time, version() as pg_version');
    console.log('✅ Connection successful!');
    console.log(`Current time: ${result.rows[0].current_time}`);
    console.log(`PostgreSQL version: ${result.rows[0].pg_version.split(' ')[0]} ${result.rows[0].pg_version.split(' ')[1]}`);
    process.exit(0);
  } catch (error) {
    console.error('❌ Connection failed!');
    console.error('Error:', error.message);
    console.error('');
    console.error('💡 Solutions:');
    console.error('1. Check RDS security group allows your IP (port 5432)');
    console.error('2. Verify RDS is publicly accessible');
    console.error('3. Check RDS endpoint, username, and password in .env');
    console.error('4. See COMPLETE_SETUP.md or START_HERE.md for detailed instructions');
    process.exit(1);
  } finally {
    await pool.end();
  }
}

testConnection();

