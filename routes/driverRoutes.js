const express = require("express");
const router = express.Router();

const Driver = require("../models/Driver");
const bcrypt = require("bcryptjs");

const upload = require("../middleware/upload");
const cloudinary = require("../config/cloudinary");
const streamifier = require("streamifier");

/**
 * Upload driver profile image
 * POST /api/drivers/upload
 */
router.post("/upload", upload.single("image"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "No image uploaded",
      });
    }

    const uploadStream = cloudinary.uploader.upload_stream(
      { folder: "auto-union-drivers" },
      (error, result) => {
        if (error) {
          console.error("Cloudinary error:", error);

          return res.status(500).json({
            message: "Cloudinary upload failed",
          });
        }

        return res.json({
          imageUrl: result.secure_url,
        });
      },
    );

    streamifier.createReadStream(req.file.buffer).pipe(uploadStream);
  } catch (error) {
    console.error("Upload error:", error);

    return res.status(500).json({
      message: "Upload failed",
    });
  }
});

/**
 * Test registration API
 * GET /api/drivers/register
 */
router.get("/register", (req, res) => {
  res.send("Driver registration API is working");
});

/**
 * Get approved drivers
 * GET /api/drivers
 */
router.get("/", async (req, res) => {
  try {
    const drivers = await Driver.find({
      status: "approved",
      isDeleted: { $ne: true },
    }).sort({ createdAt: -1 });

    return res.json(drivers);
  } catch (error) {
    console.error("Fetch drivers error:", error);

    return res.status(500).json({
      message: "Server error",
    });
  }
});

/**
 * Driver registration
 * POST /api/drivers/register
 */
router.post("/register", async (req, res) => {
  try {
    const {
      name,
      mobile,
      password,
      email,
      vehicleNumber,
      imageUrl,
      upiId,
      vehicleCategory,
    } = req.body;

    // Required field validation
    if (!name || !mobile || !password || !vehicleNumber) {
      return res.status(400).json({
        message: "Name, Mobile, Password and Vehicle Number are required",
      });
    }

    // Password length validation
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        message: "Password must contain at least 8 characters",
      });
    }

    // Check whether mobile number already exists
    const existingDriver = await Driver.findOne({ mobile });

    if (existingDriver) {
      return res.status(409).json({
        message: "This mobile number is already registered",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create new driver
    const newDriver = new Driver({
      name,
      mobile,
      password: hashedPassword,
      email,
      vehicleNumber,
      imageUrl,
      upiId,
      vehicleCategory,
      status: "pending",
      isDeleted: false,
    });

    await newDriver.save();

    return res.status(201).json({
      message: "Registration successful. Waiting for admin approval.",
      driver: {
        _id: newDriver._id,
        name: newDriver.name,
        mobile: newDriver.mobile,
        vehicleNumber: newDriver.vehicleNumber,
        status: newDriver.status,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        message: "This mobile number is already registered",
      });
    }

    return res.status(500).json({
      message: "Server error",
    });
  }
});

/**
 * Driver login
 * POST /api/drivers/login
 *
 * Temporary: We will implement password verification
 * and JWT authentication in the next step.
 */

/**
 * Driver login
 * POST /api/drivers/login
 */
router.post("/login", async (req, res) => {
  try {
    const { mobile, password } = req.body;

    if (!mobile || !password) {
      return res.status(400).json({
        message: "Mobile number and password are required",
      });
    }

    // Password is excluded by default in the Driver model.
    // Explicitly request it for verification.
    const driver = await Driver.findOne({ mobile }).select("+password");

    if (!driver || driver.isDeleted === true) {
      return res.status(401).json({
        message: "Invalid mobile number or password",
      });
    }

    // Check password
    const isPasswordValid = await bcrypt.compare(password, driver.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: "Invalid mobile number or password",
      });
    }

    // Check admin approval
    if (driver.status !== "approved") {
      return res.status(403).json({
        message: "Your account is waiting for admin approval",
      });
    }

    // Create JWT token
    const token = require("jsonwebtoken").sign(
      {
        driverId: driver._id,
        role: "driver",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d",
      },
    );

    return res.json({
      message: "Login successful",
      token,
      driver: {
        _id: driver._id,
        name: driver.name,
        mobile: driver.mobile,
        email: driver.email,
        vehicleNumber: driver.vehicleNumber,
        vehicleCategory: driver.vehicleCategory,
        imageUrl: driver.imageUrl,
        upiId: driver.upiId,
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      message: "Server error",
    });
  }
});

/**
 * Get single driver profile
 * GET /api/drivers/:id
 */
router.get("/:id", async (req, res) => {
  try {
    const driver = await Driver.findById(req.params.id);

    if (!driver || driver.isDeleted === true) {
      return res.status(404).json({
        message: "Driver not found",
      });
    }

    return res.json(driver);
  } catch (error) {
    return res.status(500).json({
      message: "Server error",
    });
  }
});

/**
 * Update driver profile
 * PUT /api/drivers/:id
 */
router.put("/:id", async (req, res) => {
  try {
    // Prevent password and sensitive status changes through this route.
    const { password, status, isDeleted, deletedAt, ...updateData } = req.body;

    const updatedDriver = await Driver.findByIdAndUpdate(
      req.params.id,
      updateData,
      {
        new: true,
        runValidators: true,
      },
    ).select("-password");

    if (!updatedDriver || updatedDriver.isDeleted === true) {
      return res.status(404).json({
        message: "Driver not found",
      });
    }

    return res.json({
      message: "Profile updated successfully",
      driver: updatedDriver,
    });
  } catch (error) {
    console.error("Update profile error:", error);

    return res.status(500).json({
      message: "Server error",
    });
  }
});

module.exports = router;
