const express = require('express');
const optionalAuth = require('../middlewares/optionalAuth');
const { processChatQuery } = require('../controllers/chatbotController');

const router = express.Router();

router.post('/query', optionalAuth, processChatQuery);

module.exports = router;
