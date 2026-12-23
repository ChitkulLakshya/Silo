// Extends app.json with the settings that depend on where the app is built.
module.exports = ({ config }) => {
  const plugins = [...config.plugins];

  const iosClientId = process.env.EXPO_PUBLIC_IOS_CLIENT_ID;
  if (iosClientId) {
    // Google redirects back to iOS apps through the client ID written backwards.
    const iosUrlScheme = iosClientId.split('.').reverse().join('.');
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme }]);
  }

  // Set when the web app is served from a folder, as on GitHub Pages.
  const baseUrl = process.env.SILO_BASE_URL;
  return { ...config, plugins, experiments: { ...config.experiments, ...(baseUrl && { baseUrl }) } };
};
