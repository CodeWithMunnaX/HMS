const express = require('express');
const multer = require('multer');
const { protect, authorize } = require('../middlewares/authMiddleware');
const { analyzeMedicalScan } = require('../controllers/aiController');

const router = express.Router();

// Scan images are kept in memory only long enough to read them
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

// POST /api/ai/analyze-scan (doctors and hospital staff only)
router.post('/analyze-scan', protect, authorize('Admin', 'Doctor', 'Receptionist'), upload.single('scanFile'), analyzeMedicalScan);

module.exports = router;
