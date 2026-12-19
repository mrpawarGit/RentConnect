process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-1234';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/rentconnect-test-placeholder';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JOBS_ENABLED = 'false';
process.env.BCRYPT_ROUNDS = '4';
if (!process.env.MONGOMS_SYSTEM_BINARY && process.env.MONGOD_BIN) process.env.MONGOMS_SYSTEM_BINARY = process.env.MONGOD_BIN;
