const { getUserFromToken } = require('../config/cognito');
const { queryOne } = require('../config/db');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.substring(7);
    
    // Get user from Cognito token
    const cognitoUser = await getUserFromToken(token);
    
    if (!cognitoUser) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    // Get user from database
    const userData = await queryOne(
      'SELECT id, email, name, phone, role, status FROM users WHERE id = $1',
      [cognitoUser.id]
    );

    if (!userData) {
      return res.status(404).json({ error: 'User not found in database' });
    }

    req.user = {
      id: userData.id,
      email: userData.email,
      name: userData.name,
      role: userData.role,
      status: userData.status,
    };

    next();
  } catch (error) {
    console.error('Auth error:', error);
    res.status(401).json({ error: 'Authentication failed' });
  }
};

const authorize = (...roles) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'Insufficient permissions' });
      }

      next();
    } catch (error) {
      console.error('Authorization error:', error);
      res.status(403).json({ error: 'Authorization failed' });
    }
  };
};

module.exports = {
  authenticate,
  authorize
};
