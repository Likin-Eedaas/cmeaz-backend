const router = require("express").Router();
const authController = require("../controllers/auth.controller");

router.post("/otp/request", authController.requestOtp);
router.post("/otp/verify", authController.verifyOtp);

module.exports = router;
