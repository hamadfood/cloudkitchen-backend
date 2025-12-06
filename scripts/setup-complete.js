require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Step 1: Create database (connect to postgres first)
async function createDatabase() {
  const adminPool = new Pool({
    host: process.env.RDS_ENDPOINT,
    port: parseInt(process.env.RDS_PORT || '5432'),
    database: 'postgres',
    user: process.env.RDS_USERNAME,
    password: process.env.RDS_PASSWORD,
    ssl: { rejectUnauthorized: false },
  });

  try {
    console.log('📝 Step 1: Creating database...');
    const checkResult = await adminPool.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [process.env.RDS_DATABASE_NAME]
    );
    
    if (checkResult.rows.length === 0) {
      await adminPool.query(`CREATE DATABASE "${process.env.RDS_DATABASE_NAME}"`);
      console.log(`✅ Database "${process.env.RDS_DATABASE_NAME}" created!`);
    } else {
      console.log(`✅ Database "${process.env.RDS_DATABASE_NAME}" already exists!`);
    }
  } catch (error) {
    if (error.message.includes('already exists')) {
      console.log(`✅ Database "${process.env.RDS_DATABASE_NAME}" already exists!`);
    } else {
      throw error;
    }
  } finally {
    await adminPool.end();
  }
}

// Step 2: Setup schema
async function setupSchema() {
  const pool = new Pool({
    host: process.env.RDS_ENDPOINT,
    port: parseInt(process.env.RDS_PORT || '5432'),
    database: process.env.RDS_DATABASE_NAME,
    user: process.env.RDS_USERNAME,
    password: process.env.RDS_PASSWORD,
    ssl: { rejectUnauthorized: false },
  });

  try {
    console.log('\n📝 Step 2: Running database schema...');
    const schemaPath = path.join(__dirname, '../../database/schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    
    await pool.query(schema);
    console.log('✅ Database schema created successfully!');
    
    // Test connection
    const result = await pool.query('SELECT NOW()');
    console.log(`✅ Database connection test successful: ${result.rows[0].now}`);
  } catch (error) {
    throw error;
  } finally {
    await pool.end();
  }
}

// Main function
async function setupComplete() {
  try {
    console.log('🚀 Complete Database Setup');
    console.log('==========================\n');
    console.log(`Endpoint: ${process.env.RDS_ENDPOINT}`);
    console.log(`Database: ${process.env.RDS_DATABASE_NAME}\n`);
    
    await createDatabase();
    await setupSchema();
    
    console.log('\n✅ Setup complete! Your database is ready.');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Setup error:', error.message);
    console.error('\n💡 Solutions:');
    console.error('1. Check RDS security group allows your IP (port 5432)');
    console.error('2. Verify RDS is publicly accessible');
    console.error('3. Check RDS endpoint, username, and password in .env');
    process.exit(1);
  }
}

setupComplete();

