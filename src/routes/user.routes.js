const router = require("express").Router();
const { authenticate } = require("../middleware/auth");
const userController = require("../controllers/user.controller");

router.get("/me", authenticate, userController.getMe);
router.patch("/active-role", authenticate, userController.switchRole);

module.exports = router;
