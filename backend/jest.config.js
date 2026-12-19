module.exports = {
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/tests/helpers/env.js'],
  testMatch: ['**/tests/**/*.test.js'],
  testTimeout: 60000,
  collectCoverageFrom: ['services/**', 'controllers/**', 'middleware/**', 'utils/**'],
};
