const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");

    if (scheme !== "Bearer" || !token) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub);

    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: "Account not found or inactive" });
    }

    req.user = user;
    req.tokenRole = payload.activeRole;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const selectedRole = req.tokenRole || req.user?.activeRole;
    if (!req.user || !allowedRoles.includes(selectedRole) ||
        !req.user.roles.includes(selectedRole)) {
      return res.status(403).json({ success: false, message: "You do not have permission for this action" });
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
