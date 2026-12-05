const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendWelcomeRegistrationEmail, sendPasswordResetEmail } = require('../services/emailService');

// Helper to sign JWT token
const sendTokenResponse = (user, statusCode, res, message = 'Authentication successful') => {
  const token = jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET || 'qnox_luxury_jwt_secret_key_2026',
    { expiresIn: process.env.JWT_EXPIRE || '30d' }
  );

  res.status(statusCode).json({
    success: true,
    message,
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      avatar: user.avatar,
      membership: user.membership,
      createdAt: user.createdAt,
    },
  });
};

// @desc    Register Member
// @route   POST /api/auth/register
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, phone,role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide full name, email, and password.',
      });
    }


        // Only allow public registration roles
    const allowedRoles = ['Gym Member', 'Gym Owner'];

    const selectedRole = role || 'Gym Member';

    if (!allowedRoles.includes(selectedRole)) {
      return res.status(403).json({
        success: false,
        message: 'You are not allowed to register with this role.',
      });
    }
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A sanctuary dossier with this email address already exists.',
      });
    }

    const user = await User.create({
      name,
      email,
      password,
      phone: phone || '',
      role: selectedRole,
    });

    // Send Welcome Email asynchronously
    sendWelcomeRegistrationEmail(user).catch((e) => console.log(e.message));

    sendTokenResponse(user, 201, res, 'Sanctuary account established successfully.');
  } catch (error) {
    next(error);
  }
};

// @desc    Login User
// @route   POST /api/auth/login
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password.',
      });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    let user = null;
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState === 1) {
      try {
        user = await User.findOne({ email: normalizedEmail }).select('+password');
      } catch (e) {}
    }

    if (!user) {
      // 1. Check if this email belongs to a Gym Owner Application
      let gymApp = null;
      if (mongoose.connection.readyState === 1) {
        try {
          const GymOwnerApplication = require('../models/GymOwnerApplication');
          gymApp = await GymOwnerApplication.findOne({ email: email.toLowerCase().trim() }).select('+password');
        } catch (e) {}
      }

      if (gymApp) {
        if (gymApp.status === 'PENDING_APPROVAL' || gymApp.status === 'UNDER_REVIEW' || gymApp.status === 'TERRITORY_CONFLICT') {
          return res.status(403).json({
            success: false,
            message: `Your gym owner application (${gymApp.applicationId}) is currently pending Super Admin review. You can log in once approved.`,
          });
        }
        if (gymApp.status === 'REJECTED') {
          return res.status(403).json({
            success: false,
            message: `Your gym owner application was rejected: "${gymApp.rejectionReason || 'Did not meet compliance guidelines'}".`,
          });
        }
        if (gymApp.status === 'ADDITIONAL_INFORMATION_REQUIRED') {
          return res.status(403).json({
            success: false,
            message: `Super Admin has requested additional information for your application (${gymApp.applicationId}).`,
          });
        }
        if (gymApp.status === 'APPROVED' || gymApp.status === 'REGISTERED') {
          const bcrypt = require('bcryptjs');
          let isPwMatch = false;
          if (gymApp.password) {
            isPwMatch = await bcrypt.compare(password, gymApp.password).catch(() => false);
            if (!isPwMatch && gymApp.password === password) isPwMatch = true;
          }
          if (!isPwMatch) {
            return res.status(401).json({
              success: false,
              message: 'Invalid credentials. Access rejected.',
            });
          }

          // Automatically provision User and Organization for approved Gym Owner
          const Organization = require('../models/Organization');
          let org = null;
          if (gymApp.registeredOrganization) {
            org = await Organization.findById(gymApp.registeredOrganization);
          }
          if (!org) {
            const slug = (gymApp.gymName || 'gym')
              .toLowerCase()
              .replace(/[^a-z0-9]/g, '-')
              .replace(/-+/g, '-')
              .slice(0, 30) + '-' + Math.random().toString(36).substring(2, 6);

            org = await Organization.create({
              name: gymApp.gymName,
              slug,
              type: 'SaaS-Partner',
              status: 'Pending-Payment',
              subscriptionStatus: 'PENDING_PAYMENT',
              onboardingStage: 'PAYMENT_PENDING',
              businessType: gymApp.businessType || 'Private Limited',
              businessAddress: gymApp.businessAddress || gymApp.gymAddress,
              gstNumber: gymApp.gstNumber || '',
              contactEmail: gymApp.email,
              phone: gymApp.phone,
              address: gymApp.gymAddress,
              city: gymApp.city,
              state: gymApp.state,
              branchesLimit: Math.max(1, gymApp.branchCount || 1),
              trainersLimit: 5,
              membersLimit: Math.max(100, gymApp.expectedMembers || 100),
            });
          }

          let ownerUser = await User.findOne({ email: gymApp.email.toLowerCase().trim() });
          if (!ownerUser) {
            ownerUser = await User.create({
              name: gymApp.ownerName,
              email: gymApp.email.toLowerCase().trim(),
              phone: gymApp.phone,
              password: gymApp.password,
              role: 'Gym Owner',
              organization: org._id,
            });
          }

          org.owner = ownerUser._id;
          org.ownerName = ownerUser.name;
          org.ownerEmail = ownerUser.email;
          await org.save();

          gymApp.status = 'REGISTERED';
          gymApp.registeredUser = ownerUser._id;
          gymApp.registeredOrganization = org._id;
          await gymApp.save();

          return sendTokenResponse(ownerUser, 200, res, `Welcome to QNOX Gym Owner Suite, ${ownerUser.name}.`);
        }
      }

      // 2. Check if this email has a pending, rejected, or approved trainer application
      const { findInMemoryApplicationByEmail } = require('./trainerApplicationController');
      let app = null;
      if (mongoose.connection.readyState === 1) {
        try {
          const TrainerApplication = require('../models/TrainerApplication');
          app = await TrainerApplication.findOne({ email: email.toLowerCase() });
        } catch (e) {}
      }
      if (!app) {
        app = findInMemoryApplicationByEmail(email.toLowerCase());
      }

      if (app) {
        if (app.status === 'Pending' || app.status === 'Under Review') {
          return res.status(403).json({
            success: false,
            message: `Your trainer application (${app.applicationId}) is currently pending admin review. You can only log in after approval.`,
          });
        } else if (app.status === 'Rejected') {
          return res.status(403).json({
            success: false,
            message: `Your trainer application was rejected: "${app.adminRemarks || 'Did not meet compliance standards'}".`,
          });
        } else if (app.status === 'Approved') {
          // If approved, check password and authenticate directly as Trainer
          if (app.password && app.password !== password) {
            return res.status(401).json({
              success: false,
              message: 'Invalid credentials. Access rejected.',
            });
          }
          const approvedUser = {
            _id: app._id || 'trn_user_' + Date.now(),
            name: app.fullName,
            email: app.email,
            phone: app.phone,
            role: 'Trainer',
            avatar: app.profilePhoto || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=800',
            membership: null,
            createdAt: app.createdAt || new Date().toISOString(),
          };
          return sendTokenResponse(approvedUser, 200, res, `Welcome to QNOX Master Coach Portal, ${approvedUser.name}.`);
        }
      }

      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Access rejected.',
      });
    }

    // Run Trainer active check and password verification in parallel
    const Trainer = user.role === 'Trainer' ? require('../models/Trainer') : null;
    const [trainerRecord, pwMatch] = await Promise.all([
      Trainer
        ? Trainer.findOne({
            $or: [{ user: user._id }, { email: user.email }],
          })
            .select('isActive')
            .lean()
        : Promise.resolve(null),
      user.matchPassword(password),
    ]);

    if (user.role === 'Trainer' && trainerRecord && trainerRecord.isActive === false) {
      return res.status(403).json({
        success: false,
        message: 'Your trainer profile is currently inactive or pending administrative reactivation.',
      });
    }

    const isMatch = pwMatch || user.password === password;
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Access rejected.',
      });
    }

    sendTokenResponse(user, 200, res, `Welcome back, ${user.name}.`);
  } catch (error) {
    next(error);
  }
};

// @desc    Get Current User Profile
// @route   GET /api/auth/me
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).populate('membership.planId');
    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update Profile Details
// @route   PUT /api/auth/updatedetails
exports.updateDetails = async (req, res, next) => {
  try {
    const fieldsToUpdate = {
      name: req.body.name,
      phone: req.body.phone,
    };
    if (req.body.avatar) {
      fieldsToUpdate.avatar = req.body.avatar;
    }
console.log("========== UPDATE DETAILS ==========");
console.log("User ID:", req.user?.id);
console.log("User _ID:", req.user?._id);
console.log("User Role:", req.user?.role);
console.log("User Object:", req.user);
    const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      message: 'Sanctuary profile updated.',
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Forgot Password Token Generation
// @route   POST /api/auth/forgotpassword
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No member dossier located for this email address.',
      });
    }

    const resetToken = user.getResetPasswordToken();
    await user.save({ validateBeforeSave: false });

    // Client Reset URL
    const resetUrl = `${req.protocol}://${req.get('host')}/reset-password/${resetToken}`;

    await sendPasswordResetEmail(user, resetUrl);

    res.status(200).json({
      success: true,
      message: 'Password reset dispatch transmitted to your email.',
      resetToken: process.env.NODE_ENV === 'development' ? resetToken : undefined,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reset Password with Token
// @route   PUT /api/auth/resetpassword/:resettoken
exports.resetPassword = async (req, res, next) => {
  try {
    const resetPasswordToken = crypto
      .createHash('sha256')
      .update(req.params.resettoken)
      .digest('hex');

    const user = await User.findOne({
      resetPasswordToken,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Password reset token is invalid or has expired.',
      });
    }

    user.password = req.body.password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    sendTokenResponse(user, 200, res, 'Password updated successfully. Access granted.');
  } catch (error) {
    next(error);
  }
};

// @desc    Logout User
// @route   POST /api/auth/logout
exports.logout = async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Logged out from QNOX Sanctuary network.',
  });
};
