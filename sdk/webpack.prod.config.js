const path = require('path')

// Browsers that support web push all support ES2017, so no transpiling.
module.exports = {
  entry: {
    'bwpn-sdk': './src/app.js',
    'bwpn-sw': './src/service-worker.js'
  },
  mode: 'production',
  target: ['web', 'es2017'],
  devtool: false,
  output: {
    path: path.resolve(__dirname, '../public/js'),
    filename: '[name].min.js'
  },
  performance: { hints: false }
}
