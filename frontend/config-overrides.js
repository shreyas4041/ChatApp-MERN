const {
  override,
  addWebpackPlugin,
  addWebpackResolve,
} = require("customize-cra");
const webpack = require("webpack");

module.exports = override(
  addWebpackPlugin(
    new webpack.ProvidePlugin({
      process: "process/browser",
    })
  ),
  addWebpackResolve({
    fallback: {
      process: require.resolve("process/browser"),
    },
  })
);
