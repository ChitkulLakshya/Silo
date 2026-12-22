// Extends app.json with the one setting that depends on your Google project.
module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_IOS_CLIENT_ID;
  if (!iosClientId) return config;

  // Google redirects back to iOS apps through the client ID written backwards.
  const iosUrlScheme = iosClientId.split('.').reverse().join('.');
  return {
    ...config,
    plugins: [...config.plugins, ['@react-native-google-signin/google-signin', { iosUrlScheme }]],
  };
};
