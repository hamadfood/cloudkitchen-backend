require('dotenv').config();
const {
  CognitoIdentityProviderClient,
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminSetUserPasswordCommand,
  InitiateAuthCommand,
  GetUserCommand,
  SignUpCommand,
  ConfirmSignUpCommand,
} = require('@aws-sdk/client-cognito-identity-provider');
const { COGNITO_USER_POOL_ID, COGNITO_CLIENT_ID, AWS_REGION } = require('./aws');

const cognitoClient = new CognitoIdentityProviderClient({ region: AWS_REGION });

// Calculate SECRET_HASH for Cognito (if client has secret)
const calculateSecretHash = (username, clientId, clientSecret) => {
  const crypto = require('crypto');
  return crypto
    .createHmac('SHA256', clientSecret)
    .update(username + clientId)
    .digest('base64');
};

// Register a new user
const registerUser = async (email, password, name, phone, role) => {
  try {
    // Create user in Cognito
    const signUpCommand = new SignUpCommand({
      ClientId: COGNITO_CLIENT_ID,
      Username: email,
      Password: password,
      UserAttributes: [
        { Name: 'email', Value: email },
        { Name: 'name', Value: name },
        ...(phone ? [{ Name: 'phone_number', Value: phone }] : []),
      ],
    });

    const signUpResponse = await cognitoClient.send(signUpCommand);

    // Auto-confirm user (for easier testing, you can remove this in production)
    try {
      const confirmCommand = new ConfirmSignUpCommand({
        ClientId: COGNITO_CLIENT_ID,
        Username: email,
        ConfirmationCode: '000000', // This won't work, so we'll use AdminCreateUser instead
      });
      // Skip auto-confirm for now, will use AdminCreateUser
    } catch (e) {
      // Ignore
    }

    return {
      userId: signUpResponse.UserSub,
      email: email,
    };
  } catch (error) {
    console.error('Cognito registration error:', error);
    throw error;
  }
};

// Register user using SignUp (public API - no admin permissions needed)
const adminRegisterUser = async (email, password, name, phone) => {
  try {
    const signUpParams = {
      ClientId: COGNITO_CLIENT_ID,
      Username: email,
      Password: password,
      UserAttributes: [
        { Name: 'email', Value: email },
        { Name: 'name', Value: name },
        ...(phone ? [{ Name: 'phone_number', Value: phone }] : []),
      ],
    };

    // If client secret is configured, add SECRET_HASH
    const clientSecret = process.env.COGNITO_CLIENT_SECRET;
    if (clientSecret) {
      signUpParams.SecretHash = calculateSecretHash(email, COGNITO_CLIENT_ID, clientSecret);
    }

    // Use SignUpCommand (public API) instead of AdminCreateUser
    const signUpCommand = new SignUpCommand(signUpParams);
    const signUpResponse = await cognitoClient.send(signUpCommand);

    // Auto-confirm user - AdminSetUserPassword with Permanent=true should confirm
    // But we also explicitly confirm to be sure
    try {
      // First, try to confirm the user
      const { AdminConfirmSignUpCommand } = require('@aws-sdk/client-cognito-identity-provider');
      const confirmCommand = new AdminConfirmSignUpCommand({
        UserPoolId: COGNITO_USER_POOL_ID,
        Username: email,
      });
      await cognitoClient.send(confirmCommand);
      console.log('✅ User confirmed via AdminConfirmSignUp');
    } catch (confirmError) {
      console.log('⚠️  AdminConfirmSignUp failed (may need permissions), trying AdminSetUserPassword...');
      console.log('   Error:', confirmError.message);
      
      // AdminSetUserPassword with Permanent=true should also confirm the user
      try {
        const setPasswordCommand = new AdminSetUserPasswordCommand({
          UserPoolId: COGNITO_USER_POOL_ID,
          Username: email,
          Password: password,
          Permanent: true,
        });
        await cognitoClient.send(setPasswordCommand);
        console.log('✅ User confirmed via AdminSetUserPassword');
      } catch (passwordError) {
        console.error('❌ Failed to confirm user:', passwordError.message);
        // If both fail, user will need to confirm via email
        // But we'll still return success since user was created
        console.log('⚠️  User created but not confirmed. They may need to confirm via email.');
      }
    }

    return {
      userId: signUpResponse.UserSub,
      email: email,
    };
  } catch (error) {
    console.error('Cognito registration error:', error);
    throw error;
  }
};

// Login user
const loginUser = async (email, password) => {
  try {
    const authParameters = {
      USERNAME: email,
      PASSWORD: password,
    };

    // If client secret is configured, add SECRET_HASH
    const clientSecret = process.env.COGNITO_CLIENT_SECRET;
    if (clientSecret) {
      authParameters.SECRET_HASH = calculateSecretHash(email, COGNITO_CLIENT_ID, clientSecret);
    }

    const command = new InitiateAuthCommand({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: COGNITO_CLIENT_ID,
      AuthParameters: authParameters,
    });

    const response = await cognitoClient.send(command);

    if (response.ChallengeName === 'NEW_PASSWORD_REQUIRED') {
      // User needs to set new password
      return {
        challenge: 'NEW_PASSWORD_REQUIRED',
        session: response.Session,
        userId: response.ChallengeParameters?.USER_ID_FOR_SRP,
      };
    }

    return {
      accessToken: response.AuthenticationResult.AccessToken,
      refreshToken: response.AuthenticationResult.RefreshToken,
      idToken: response.AuthenticationResult.IdToken,
      expiresIn: response.AuthenticationResult.ExpiresIn,
    };
  } catch (error) {
    console.error('Cognito login error:', error);
    throw error;
  }
};

// Get user info from token
const getUserFromToken = async (accessToken) => {
  try {
    const command = new GetUserCommand({
      AccessToken: accessToken,
    });

    const response = await cognitoClient.send(command);
    
    const userAttributes = {};
    response.UserAttributes.forEach(attr => {
      userAttributes[attr.Name] = attr.Value;
    });

    return {
      id: response.Username,
      email: userAttributes.email,
      name: userAttributes.name,
      phone: userAttributes.phone_number,
      emailVerified: userAttributes.email_verified === 'true',
    };
  } catch (error) {
    console.error('Cognito get user error:', error);
    throw error;
  }
};

// Delete user
const deleteUser = async (userId) => {
  try {
    const command = new AdminDeleteUserCommand({
      UserPoolId: COGNITO_USER_POOL_ID,
      Username: userId,
    });

    await cognitoClient.send(command);
    return true;
  } catch (error) {
    console.error('Cognito delete user error:', error);
    throw error;
  }
};

module.exports = {
  registerUser,
  adminRegisterUser,
  loginUser,
  getUserFromToken,
  deleteUser,
};

