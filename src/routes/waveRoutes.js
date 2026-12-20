const express = require("express");
const router = express.Router();
const { waveController } = require("../controllers/waveController");

router.get("/", waveController);

module.exports = router;
