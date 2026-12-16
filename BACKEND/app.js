const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const errorHandler = require('./middlewares/errorHandler');

const app = express();

// Render and Vercel sit behind one proxy hop; needed for correct client IPs in rate limits
app.set('trust proxy', 1);

app.use(helmet());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// CORS_ORIGIN is a comma-separated list of allowed sites; unset allows any (local dev)
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : true }));
app.allowedOrigins = allowedOrigins;

if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Slow down password guessing and chatbot abuse
const limiter = (max) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === 'test' ? 10000 : max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Too many tries. Please wait a few minutes and try again.' },
  });

app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    // Shows whether the API can reach MongoDB, so a paused database is visible here
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    system: 'CarePulse Hospital Management System API',
    time: new Date().toISOString(),
    version: '1.1.0',
  });
});

app.use('/api/auth/login', limiter(30));
app.use('/api/auth/register', limiter(20));
app.use('/api/chatbot', limiter(60));
app.use('/api/ai', limiter(30));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/doctors', require('./routes/doctorRoutes'));
app.use('/api/patients', require('./routes/patientRoutes'));
app.use('/api/appointments', require('./routes/appointmentRoutes'));
app.use('/api/prescriptions', require('./routes/prescriptionRoutes'));
app.use('/api/billing', require('./routes/billingRoutes'));
app.use('/api/beds', require('./routes/bedRoutes'));
app.use('/api/upload', require('./routes/uploadRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));
app.use('/api/chatbot', require('./routes/chatbotRoutes'));
app.use('/api/ai', require('./routes/aiRoutes'));

app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.originalUrl}` });
});

app.use(errorHandler);

module.exports = app;
