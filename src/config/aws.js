require('dotenv').config();
const { CognitoIdentityProviderClient } = require('@aws-sdk/client-cognito-identity-provider');
const { Pool } = require('pg');
// Using AWS SDK v2 for S3 (v3 S3 client available but v2 works fine)
const AWS = require('aws-sdk');

// AWS Region
const AWS_REGION = process.env.AWS_REGION || 'eu-north-1';

// Cognito Configuration
const COGNITO_USER_POOL_ID = process.env.COGNITO_USER_POOL_ID;
const COGNITO_CLIENT_ID = process.env.COGNITO_CLIENT_ID;

// RDS PostgreSQL Configuration
const RDS_CONFIG = {
  host: process.env.RDS_ENDPOINT,
  port: parseInt(process.env.RDS_PORT || '5432'),
  database: process.env.RDS_DATABASE_NAME,
  user: process.env.RDS_USERNAME,
  password: process.env.RDS_PASSWORD,
  ssl: {
    rejectUnauthorized: false
  },
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
};

// S3 Configuration
const S3_CONFIG = {
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: AWS_REGION,
};

// Initialize AWS Services
const cognitoClient = new CognitoIdentityProviderClient({
  region: AWS_REGION,
});

// Initialize PostgreSQL Connection Pool
const dbPool = new Pool(RDS_CONFIG);

// Test database connection
dbPool.on('connect', () => {
  console.log('✅ Connected to RDS PostgreSQL');
});

dbPool.on('error', (err) => {
  console.error('❌ Database connection error:', err);
});

// Initialize S3
const s3 = new AWS.S3(S3_CONFIG);
const S3_BUCKET_NAME = process.env.S3_BUCKET_NAME;

module.exports = {
  AWS_REGION,
  COGNITO_USER_POOL_ID,
  COGNITO_CLIENT_ID,
  cognitoClient,
  dbPool,
  s3,
  S3_BUCKET_NAME,
};

