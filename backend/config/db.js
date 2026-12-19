cat > backend/config/db.js <<'EOF'
const mongoose = require('mongoose');

let pending;

async function connectDB() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is not configured');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!pending) {
    pending = mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 7000,
      maxPoolSize: 10
    }).finally(() => {
      pending = undefined;
    });
  }

  await pending;

  if (mongoose.connection.readyState !== 1) {
    console.warn('MongoDB connection state:', mongoose.connection.readyState);
    throw new Error('Database connection unavailable');
  }

  return mongoose.connection;
}

module.exports = connectDB;
EOF