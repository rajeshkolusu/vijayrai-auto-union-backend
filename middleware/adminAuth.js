const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");

const adminAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required. Please log in.",
      });
    }

    const token = authHeader.split(" ")[1];

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Reject driver tokens
    if (!decoded.adminId || decoded.role !== "admin" || decoded.driverId) {
      return res.status(403).json({
        message: "Admin access only.",
      });
    }

    // Verify admin still exists
    const admin = await Admin.findById(decoded.adminId);

    if (!admin) {
      return res.status(401).json({
        message: "Admin account not found.",
      });
    }

    req.adminId = admin._id;

    next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        message: "Invalid or expired token. Please log in again.",
      });
    }

    console.error("Admin authentication error:", error);

    return res.status(500).json({
      message: "Authentication server error.",
    });
  }
};

module.exports = adminAuth;
