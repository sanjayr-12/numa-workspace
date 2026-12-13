module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [require.resolve('./node_modules/.pnpm/node_modules/react-native-worklets/plugin')],
  };
};
