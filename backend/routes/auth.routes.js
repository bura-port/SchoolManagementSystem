const router = require('express').Router();
const controller = require('../controllers/auth.controller');
const requireLogin = require('../middleware/requireLogin');

router.post('/login', controller.login);
router.post('/logout', controller.logout);
router.get('/me', requireLogin, controller.me);
router.post('/change-password', requireLogin, controller.changePassword);

module.exports = router;