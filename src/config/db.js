const { dbPool } = require('./aws');

// Helper function to execute queries
const query = async (text, params) => {
  const start = Date.now();
  try {
    const res = await dbPool.query(text, params);
    const duration = Date.now() - start;
    console.log('Executed query', { text, duration, rows: res.rowCount });
    return res;
  } catch (error) {
    console.error('Database query error:', error);
    throw error;
  }
};

// Helper function to get a single row
const queryOne = async (text, params) => {
  const res = await query(text, params);
  return res.rows[0] || null;
};

// Helper function to get multiple rows
const queryMany = async (text, params) => {
  const res = await query(text, params);
  return res.rows;
};

module.exports = {
  query,
  queryOne,
  queryMany,
  dbPool,
};

