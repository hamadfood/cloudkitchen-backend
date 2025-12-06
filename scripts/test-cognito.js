require('dotenv').config();
const {
  CognitoIdentityProviderClient,
  DescribeUserPoolClientCommand,
} = require('@aws-sdk/client-cognito-identity-provider');

const client = new CognitoIdentityProviderClient({ 
  region: process.env.AWS_REGION || 'eu-north-1' 
});

async function testCognito() {
  console.log('🔌 Testing AWS Cognito configuration...');
  console.log(`Region: ${process.env.AWS_REGION}`);
  console.log(`User Pool ID: ${process.env.COGNITO_USER_POOL_ID}`);
  console.log(`Client ID: ${process.env.COGNITO_CLIENT_ID}`);
  console.log('');
  
  try {
    const command = new DescribeUserPoolClientCommand({
      UserPoolId: process.env.COGNITO_USER_POOL_ID,
      ClientId: process.env.COGNITO_CLIENT_ID,
    });

    const response = await client.send(command);
    
    console.log('✅ Cognito configuration valid!');
    console.log(`Client Name: ${response.UserPoolClient.ClientName}`);
    console.log(`Auth Flows: ${response.UserPoolClient.ExplicitAuthFlows?.join(', ') || 'None'}`);
    console.log('');
    
    // Check if USER_PASSWORD_AUTH is enabled
    const hasPasswordAuth = response.UserPoolClient.ExplicitAuthFlows?.includes('ALLOW_USER_PASSWORD_AUTH');
    
    if (hasPasswordAuth) {
      console.log('✅ USER_PASSWORD_AUTH is enabled - Login will work!');
    } else {
      console.log('⚠️  USER_PASSWORD_AUTH is NOT enabled!');
      console.log('');
      console.log('💡 To fix:');
      console.log('1. Go to AWS Console → Cognito → User Pools');
      console.log(`2. Select pool: ${process.env.COGNITO_USER_POOL_ID}`);
      console.log('3. Go to "App integration" → "App clients"');
      console.log(`4. Click on client: ${process.env.COGNITO_CLIENT_ID}`);
      console.log('5. Click "Edit"');
      console.log('6. Enable "ALLOW_USER_PASSWORD_AUTH"');
      console.log('7. Save changes');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Cognito test failed!');
    console.error('Error:', error.message);
    console.error('');
    console.error('💡 Solutions:');
    console.error('1. Check AWS credentials are correct');
    console.error('2. Verify User Pool ID and Client ID in .env');
    console.error('3. Check AWS region is correct');
    console.error('4. See COMPLETE_SETUP.md or START_HERE.md for detailed instructions');
    process.exit(1);
  }
}

testCognito();

