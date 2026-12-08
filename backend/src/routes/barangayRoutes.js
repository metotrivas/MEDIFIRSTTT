const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');
const c = require('../controllers/barangayController');

// Public: the app uses this to list the barangays for the user's location.
router.get('/nearest', c.getNearest);

// Admin only.
router.post('/import-osm', authMiddleware, adminMiddleware, c.importFromOsm);
router.get('/', authMiddleware, adminMiddleware, c.listAll);
router.post('/', authMiddleware, adminMiddleware, c.create);
router.put('/:id', authMiddleware, adminMiddleware, c.update);
router.delete('/:id', authMiddleware, adminMiddleware, c.remove);

module.exports = router;