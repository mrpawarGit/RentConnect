'use strict';
const Joi = require('joi');
const { email, password } = require('./common');

module.exports = {
  register: {
    body: Joi.object({
      name: Joi.string().trim().min(2).max(100).required(),
      email: email.required(),
      password: password.required(),
      phone: Joi.string().trim().max(30).allow(''),
      // `role` is deliberately NOT declared: stripUnknown removes it, the service forces "tenant"
    }),
  },
  // login does not enforce the password policy so the seeded default admin can log in
  login: { body: Joi.object({ email: email.required(), password: Joi.string().max(200).required() }) },
  refresh: { body: Joi.object({ refreshToken: Joi.string().min(20).max(500).required() }) },
  logout: { body: Joi.object({ refreshToken: Joi.string().max(500).allow('') }) },
  changePassword: { body: Joi.object({ currentPassword: Joi.string().max(200).required(), newPassword: password.required() }) },
  forgotPassword: { body: Joi.object({ email: email.required() }) },
  resetPassword: { body: Joi.object({ token: Joi.string().min(20).max(300).required(), newPassword: password.required() }) },
};
