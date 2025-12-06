require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const app = express();

app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:4200',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'CloudKitchen Connect API is running',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/test', (req, res) => {
  res.json({ 
    message: 'Backend is working!',
    awsRegion: process.env.AWS_REGION || 'Not configured',
    cognitoPoolId: process.env.COGNITO_USER_POOL_ID ? 'Configured' : 'Not configured',
    rdsEndpoint: process.env.RDS_ENDPOINT ? 'Configured' : 'Not configured'
  });
});

app.use('/api/v1/auth', require('./routes/auth'));
app.use('/api/v1/users', require('./routes/users'));
app.use('/api/v1/restaurants', require('./routes/restaurants'));
app.use('/api/v1/surplus-items', require('./routes/surplusItems'));
app.use('/api/v1/reservations', require('./routes/reservations'));

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`AWS Region: ${process.env.AWS_REGION || 'Not configured'}`);
  console.log(`Cognito Pool: ${process.env.COGNITO_USER_POOL_ID ? 'Configured' : 'Not configured'}`);
  console.log(`RDS Endpoint: ${process.env.RDS_ENDPOINT ? 'Configured' : 'Not configured'}`);
});

module.exports = app;

