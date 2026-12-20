const jwt = require("jsonwebtoken");
const Driver = require("../models/Driver");

const authenticateDriver = async (req, res, next) => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required. Please log in.",
      });
    }

    const token = authHeader.split(" ")[1];

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.role !== "driver" || !decoded.driverId) {
      return res.status(403).json({
        message: "Access denied.",
      });
    }

    // Verify driver still exists and is approved
    const driver = await Driver.findById(decoded.driverId);

    if (!driver || driver.isDeleted === true) {
      return res.status(401).json({
        message: "Driver account not found or inactive.",
      });
    }

    if (driver.status !== "approved") {
      return res.status(403).json({
        message: "Your account is not approved.",
      });
    }

    // Attach authenticated driver to request
    req.driver = driver;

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

    console.error("Authentication error:", error);

    return res.status(500).json({
      message: "Authentication server error.",
    });
  }
};

module.exports = authenticateDriver;
