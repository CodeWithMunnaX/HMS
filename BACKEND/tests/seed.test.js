// The demo data refresh must work for a database user with readWrite only.
process.env.NODE_ENV = 'test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const seedData = require('../seeders/seedData');
const User = require('../models/User');

const MONGO = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/carepulse_hms_test';

before(async () => {
  await mongoose.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('old demo data is replaced without dropping the database', async () => {
  await User.create({ name: 'Old Doctor', email: 'old@example.com', password: 'OldUser@123', role: 'Doctor' });

  const { db } = mongoose.connection;
  await db.collection('seed_meta').insertOne({ _id: 'demo', version: 'older' });
  const original = db.dropDatabase;
  db.dropDatabase = async () => { throw new Error('user is not allowed to do action [dropDatabase]'); };
  try {
    await seedData();
  } finally {
    db.dropDatabase = original;
  }

  assert.equal(await User.countDocuments({ email: 'old@example.com' }), 0);
  assert.equal(await User.countDocuments({ email: 'priya.sharma@carepulse.com' }), 1);
  const meta = await db.collection('seed_meta').findOne({ _id: 'demo' });
  assert.ok(meta?.version, 'seed version is saved');

  const users = await User.countDocuments();
  await seedData();
  assert.equal(await User.countDocuments(), users, 'a second start changes nothing');
});

test('a database with its own data is never wiped or filled', async () => {
  await mongoose.connection.dropDatabase();
  await User.create({ name: 'Real Doctor', email: 'real@example.com', password: 'RealUser@123', role: 'Doctor' });
  await seedData();
  assert.equal(await User.countDocuments(), 1);
});

test('SEED_DEMO=false keeps an empty database empty', async () => {
  await mongoose.connection.dropDatabase();
  process.env.SEED_DEMO = 'false';
  try {
    await seedData();
  } finally {
    delete process.env.SEED_DEMO;
  }
  assert.equal(await User.countDocuments(), 0);
});
