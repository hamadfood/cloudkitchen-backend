require('dotenv').config();
const { Pool } = require('pg');

// Connect to default 'postgres' database to create our database
const adminPool = new Pool({
  host: process.env.RDS_ENDPOINT,
  port: parseInt(process.env.RDS_PORT || '5432'),
  database: 'postgres', // Connect to default postgres database
  user: process.env.RDS_USERNAME,
  password: process.env.RDS_PASSWORD,
  ssl: {
    rejectUnauthorized: false
  },
});

async function createDatabase() {
  try {
    console.log('🔌 Connecting to RDS PostgreSQL...');
    console.log(`Endpoint: ${process.env.RDS_ENDPOINT}`);
    console.log(`Target Database: ${process.env.RDS_DATABASE_NAME}`);
    console.log('');
    
    // Check if database exists
    const checkResult = await adminPool.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [process.env.RDS_DATABASE_NAME]
    );
    
    if (checkResult.rows.length > 0) {
      console.log(`✅ Database "${process.env.RDS_DATABASE_NAME}" already exists!`);
      process.exit(0);
    }
    
    // Create database
    console.log(`📝 Creating database "${process.env.RDS_DATABASE_NAME}"...`);
    await adminPool.query(
      `CREATE DATABASE "${process.env.RDS_DATABASE_NAME}"`
    );
    
    console.log(`✅ Database "${process.env.RDS_DATABASE_NAME}" created successfully!`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Database creation error:', error.message);
    if (error.message.includes('already exists')) {
      console.log('✅ Database already exists (this is OK)');
      process.exit(0);
    } else {
      console.error('\n💡 Solutions:');
      console.error('1. Check RDS security group allows your IP (port 5432)');
      console.error('2. Verify RDS is publicly accessible');
      console.error('3. Check RDS endpoint, username, and password in .env');
      process.exit(1);
    }
  } finally {
    await adminPool.end();
  }
}

createDatabase();

