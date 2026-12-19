'use strict';
const mongoose = require('mongoose');
const isValidId = (v) => mongoose.isValidObjectId(v) && String(new mongoose.Types.ObjectId(String(v))) === String(v);
const toId = (v) => new mongoose.Types.ObjectId(String(v));
module.exports = { isValidId, toId };
