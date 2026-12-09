module.exports = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const isProduction = process.env.NODE_ENV === "production";
  console.error(error);

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ success: false, message: "Request body contains invalid JSON" });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Request body is too large" });
  }

  if (error.code === 11000) {
    return res.status(409).json({ success: false, message: "A record with this value already exists" });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({ success: false, message: "Request validation failed", errors: Object.values(error.errors || {}).map((item) => ({ field: item.path, message: item.message })) });
  }
  if (error.name === "CastError") return res.status(400).json({ success: false, message: "Invalid value supplied" });

  res.status(500).json({
    success: false,
    message: isProduction ? "Internal server error" : (error.message || "Internal server error")
  });
};
