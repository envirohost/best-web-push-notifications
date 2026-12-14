import js from '@eslint/js'
import jest from 'eslint-plugin-jest'
import globals from 'globals'

export default [
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.serviceworker }
    }
  },
  {
    files: ['src/**/*.test.js'],
    ...jest.configs['flat/recommended'],
    languageOptions: { globals: { ...globals.jest, ...globals.browser, ...globals.node } }
  }
]
