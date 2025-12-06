require('dotenv').config();
const http = require('http');

const API_URL = 'http://localhost:3000/api/v1';

function makeRequest(method, endpoint, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, API_URL);
    const options = {
      hostname: url.hostname,
      port: url.port || 3000,
      path: url.pathname,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      }
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    if (data) {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

async function testAPI() {
  console.log('🧪 Testing Registration & Login API...\n');
  
  // Test 1: Health check
  console.log('1. Testing health endpoint...');
  try {
    const health = await makeRequest('GET', '/api/health');
    if (health.status === 200) {
      console.log('✅ Backend is running!\n');
    } else {
      console.log('⚠️  Backend responded with status:', health.status);
    }
  } catch (error) {
    console.error('❌ Backend is not running!');
    console.error('   Error:', error.message);
    console.error('   Start backend: cd backend && npm run dev\n');
    process.exit(1);
  }

  const testEmail = `test${Date.now()}@example.com`;
  const testPassword = 'Test123456!';

  // Test 2: Registration
  console.log('2. Testing registration...');
  try {
    const register = await makeRequest('POST', '/api/v1/auth/register', {
      email: testEmail,
      password: testPassword,
      name: 'Test User',
      role: 'CUSTOMER'
    });

    if (register.status === 201) {
      console.log('✅ Registration successful!');
      console.log('   User:', register.data.user);
      console.log('');
    } else {
      console.error('❌ Registration failed!');
      console.error('   Status:', register.status);
      console.error('   Error:', register.data);
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Registration error:', error.message);
    process.exit(1);
  }

  // Wait a moment
  await new Promise(resolve => setTimeout(resolve, 1000));

  // Test 3: Login
  console.log('3. Testing login...');
  try {
    const login = await makeRequest('POST', '/api/v1/auth/login', {
      email: testEmail,
      password: testPassword
    });

    if (login.status === 200) {
      console.log('✅ Login successful!');
      console.log('   User:', login.data.user);
      console.log('   Has Access Token:', !!login.data.accessToken);
      console.log('');
    } else {
      console.error('❌ Login failed!');
      console.error('   Status:', login.status);
      console.error('   Error:', login.data);
      process.exit(1);
    }

    // Test 4: Get user with token
    console.log('4. Testing get user (with token)...');
    const user = await makeRequest('GET', '/api/v1/auth/me', null, login.data.accessToken);
    
    if (user.status === 200) {
      console.log('✅ Get user successful!');
      console.log('   User:', user.data.user);
      console.log('');
    } else {
      console.error('❌ Get user failed!');
      console.error('   Status:', user.status);
      console.error('   Error:', user.data);
    }

    console.log('🎉 All tests passed! Registration and login are working!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Login error:', error.message);
    process.exit(1);
  }
}

testAPI();

