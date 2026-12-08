module.exports = (error, req, res, next) => {
  console.error(error);

  if (error.code === 11000) {
    return res.status(409).json({ success: false, message: "A record with this value already exists" });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({ success: false, message: error.message });
  }

  res.status(500).json({
    success: false,
    message: process.env.NODE_ENV === "production"
      ? "Internal server error"
      : error.message
  });
};
