"use strict";

const express = require("express");
const analyzeController = require("../controllers/analyzeController");
const metaController = require("../controllers/metaController");
const { validate } = require("../middleware/validate");
const { analyzeSchema } = require("../validators/schemas");
const { analyzeLimiter } = require("../middleware/rateLimit");
const { asyncHandler } = require("../utils/asyncHandler");

const router = express.Router();

router.post(
  "/analyze",
  analyzeLimiter,
  validate(analyzeSchema, "body"),
  // analyze 现在可能等待模型，必须走 asyncHandler，否则异常会变成未处理的拒绝
  asyncHandler(analyzeController.analyze)
);
router.get("/support/resources", metaController.resources);
router.get("/meta", metaController.meta);

module.exports = router;
