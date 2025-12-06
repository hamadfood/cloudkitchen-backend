const express = require('express');
const router = express.Router();
const { adminRegisterUser, loginUser, getUserFromToken } = require('../config/cognito');
const { queryOne, query } = require('../config/db');
const { authenticate } = require('../middleware/auth');

router.post('/register', async (req, res) => {
  try {
    const { email, password, name, phone, role } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Email, password, and name are required' });
    }

    // Register user in Cognito
    let cognitoUser;
    try {
      cognitoUser = await adminRegisterUser(email, password, name, phone);
    } catch (authError) {
      console.error('Cognito registration error:', authError);
      return res.status(400).json({ error: authError.message || 'Failed to create user account' });
    }

    // Create user in database
    const userRole = role || 'CUSTOMER';
    const userStatus = 'ACTIVE'; // Auto-activate all users

    try {
      const result = await query(
        `INSERT INTO users (id, email, name, phone, role, status)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, email, name, role, status`,
        [cognitoUser.userId, email, name, phone || null, userRole, userStatus]
      );

      const userData = result.rows[0];

      res.status(201).json({
        message: 'User registered successfully',
        user: {
          id: userData.id,
          email: userData.email,
          name: userData.name,
          role: userData.role
        }
      });
    } catch (dbError) {
      console.error('Database error:', dbError);
      // Try to delete Cognito user if database insert fails
      try {
        const { deleteUser } = require('../config/cognito');
        await deleteUser(cognitoUser.userId);
      } catch (deleteError) {
        console.error('Failed to delete Cognito user:', deleteError);
      }
      return res.status(400).json({ error: 'Failed to create user record' });
    }
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Login with Cognito
    let authResult;
    try {
      authResult = await loginUser(email, password);
    } catch (authError) {
      console.error('Cognito login error:', authError);
      return res.status(401).json({ error: authError.message || 'Invalid credentials' });
    }

    // Check if user needs to set new password
    if (authResult.challenge === 'NEW_PASSWORD_REQUIRED') {
      return res.status(200).json({
        challenge: 'NEW_PASSWORD_REQUIRED',
        session: authResult.session,
        message: 'Please set a new password'
      });
    }

    // Get user from database
    const userData = await queryOne(
      'SELECT id, email, name, role, status FROM users WHERE email = $1',
      [email]
    );

    if (!userData) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check user status
    if (userData.status === 'SUSPENDED') {
      return res.status(403).json({ error: 'Account has been suspended. Please contact support.' });
    }

    if (userData.status === 'DELETED') {
      return res.status(403).json({ error: 'Account has been deleted.' });
    }

    if (userData.status === 'PENDING') {
      return res.status(403).json({
        error: 'Account is pending approval. Please wait for admin approval or contact support.'
      });
    }

    // Update last login
    await query(
      'UPDATE users SET last_login_at = NOW() WHERE id = $1',
      [userData.id]
    );

    res.json({
      message: 'Login successful',
      user: userData,
      accessToken: authResult.accessToken,
      refreshToken: authResult.refreshToken,
      idToken: authResult.idToken
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

router.get('/me', authenticate, async (req, res) => {
  try {
    const userData = await queryOne(
      'SELECT id, email, name, phone, role, status, created_at FROM users WHERE id = $1',
      [req.user.id]
    );

    if (!userData) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user: userData });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user' });
  }
});

router.post('/logout', authenticate, async (req, res) => {
  try {
    // Cognito tokens are stateless, so logout is handled client-side
    res.json({ message: 'Logout successful' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

module.exports = router;
