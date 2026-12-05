const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const mongoose = require('mongoose');
const Razorpay = require('razorpay');
const SaaSSubscriptionPlan = require('../models/SaaSSubscriptionPlan');
const Organization = require('../models/Organization');
const OrganizationSubscription = require('../models/OrganizationSubscription');
const Club = require('../models/Club');
const Trainer = require('../models/Trainer');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Payment = require('../models/Payment');
const Invoice = require('../models/Invoice');
const Counter = require('../models/Counter');
const GymOwnerApplication = require('../models/GymOwnerApplication');
const AuditLog = require('../models/AuditLog');
const MembershipPlan = require('../models/MembershipPlan');
const SaaSTransaction = require('../models/SaaSTransaction');
const emailService = require('../services/emailService');
const invoiceService = require('../services/invoiceService');
const { computeLiveStatus } = require('./clubController');
const {
  registerGymOwnerAndOrg,
  createSaaSOrder,
  verifyAndActivateSaaSSubscription,
  processMockSaaSPayment,
  getPaymentGatewayConfig,
  recordFailedSaaSTransaction,
  verifyRazorpayWebhookSignature,
  enforceQuotaLimit,
  signWebsitePreviewToken,
  pickWebsiteFields,
  mergeWebsiteDraft,
} = require('../services/saasService');
const { checkAndProcessSaaSSubscriptions } = require('../services/cronService');
const { normalizeMediaUrl } = require('../services/storageService');

// Clean subdomain generator (e.g. "Iron House" -> "ironhouse" => ironhouse.qnox.com)
const ensureCleanSubdomain = async (gymName, excludeId = null) => {
  const baseRaw = (gymName || 'gym')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 28) || 'partner';
  let candidate = baseRaw;
  let counter = 1;
  while (true) {
    const query = {
      $or: [{ subdomain: candidate }, { slug: candidate }],
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    };
    const existing = await Club.findOne(query).select('_id').lean();
    if (!existing) return candidate;
    counter += 1;
    candidate = `${baseRaw}${counter}`;
  }
};

/**
 * Resolve a branch with strict tenant isolation for Gym Owners/Company Admins,
 * while allowing verified Super Admins to inspect or customize any branch without needing ?organizationId.
 */
const resolveAuthorizedBranch = async (branchId, req, populateOrg = false) => {
  const fallbackOrgId = req.tenantOrgId || req.user?.organization;
  if (!branchId || !mongoose.Types.ObjectId.isValid(branchId)) {
    return { branch: null, org: null, orgId: fallbackOrgId };
  }
  const branch = req.isSuperAdmin
    ? await Club.findById(branchId)
    : await Club.findOne({ _id: branchId, organization: fallbackOrgId });
  if (!branch) {
    return { branch: null, org: null, orgId: fallbackOrgId };
  }
  const resolvedOrgId = branch.organization || fallbackOrgId;
  const org =
    populateOrg && resolvedOrgId
      ? await Organization.findById(resolvedOrgId).populate('subscription')
      : null;
  return { branch, org, orgId: resolvedOrgId };
};

// System Publication Checklist Evaluator (6 real-database checks)
const evaluatePublicationReadiness = async (branch, org) => {
  const orgId = org?._id || org || branch?.organization;
  const now = new Date();

  // Working state merges unsaved/saved draft fields so readiness reflects current customizations
  const effective = mergeWebsiteDraft(branch);

  // Check 1: Super Admin Branch Verification
  const isApproved =
    ['APPROVED', 'ACTIVE'].includes(branch.verificationStatus) &&
    branch.isActive === true &&
    branch.operationalStatus !== 'SUSPENDED';

  // Check 2: Active & Unexpired SaaS Subscription
  let isSubscribed = false;
  if (org) {
    if (org.type === 'Company-Owned') {
      isSubscribed = org.status !== 'Suspended';
    } else {
      let subDoc = org.subscription;
      if (subDoc && typeof subDoc === 'object' && subDoc.status !== undefined) {
        // populated
      } else if (org.subscription) {
        subDoc = await OrganizationSubscription.findById(org.subscription);
      } else {
        subDoc = await OrganizationSubscription.findOne({ organization: org._id }).sort({ createdAt: -1 });
      }
      const isPeriodValid = subDoc?.currentPeriodEnd ? new Date(subDoc.currentPeriodEnd) > now : true;
      isSubscribed =
        org.status === 'Active' &&
        org.subscriptionStatus === 'ACTIVE' &&
        Boolean(subDoc && subDoc.status === 'Active' && isPeriodValid);
    }
  }

  // Check 3: Gym Logo, Hero Banner & About Description
  const hasLogo = Boolean(effective.logo && String(effective.logo).trim());
  const hasHero = Boolean((effective.heroImage || effective.media?.heroImage) && String(effective.heroImage || effective.media?.heroImage).trim());
  const hasDesc = Boolean(effective.description && String(effective.description).trim().length >= 10);
  const hasBranding = hasLogo && hasHero && hasDesc;
  const missingBranding = [
    ...(!hasLogo ? ['Gym Logo'] : []),
    ...(!hasHero ? ['Hero Banner'] : []),
    ...(!hasDesc ? ['Description (10+ chars)'] : []),
  ];

  // Check 4: Verified Contact Details (Phone, Email, Address)
  const phoneDigits = String(effective.phone || '').replace(/[^0-9]/g, '');
  const hasPhone = phoneDigits.length >= 7;
  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(effective.email || '').trim());
  const hasAddress = Boolean(effective.address && String(effective.address).trim());
  const hasContact = hasPhone && hasEmail && hasAddress;
  const missingContact = [
    ...(!hasPhone ? ['Valid Phone'] : []),
    ...(!hasEmail ? ['Valid Email'] : []),
    ...(!hasAddress ? ['Gym Address'] : []),
  ];

  // Check 5: Facilities & Operating Hours
  const hasFacilityFlag = Object.values(effective.facilitiesBreakdown || {}).some(Boolean);
  const hasAmenities = Array.isArray(effective.amenities) && effective.amenities.length > 0;
  const hasWeekdays = Boolean(effective.openingHours?.weekdays && String(effective.openingHours.weekdays).trim());
  const hasWeekends = Boolean(effective.openingHours?.weekends && String(effective.openingHours.weekends).trim());
  const hasFacilities = (hasFacilityFlag || hasAmenities) && hasWeekdays && hasWeekends;
  const missingFac = [
    ...(!hasFacilityFlag && !hasAmenities ? ['At least 1 facility/amenity'] : []),
    ...(!hasWeekdays ? ['Weekday hours'] : []),
    ...(!hasWeekends ? ['Weekend hours'] : []),
  ];

  // Check 6: Active Membership Plans belonging to this Gym
  let customPlansCount = 0;
  if (orgId) {
    customPlansCount = await MembershipPlan.countDocuments({
      organization: orgId,
      isActive: true,
      $or: [{ branch: branch._id }, { branch: null }, { branch: { $exists: false } }],
    });
  }
  const hasPlans = customPlansCount > 0;

  const checks = [
    {
      key: 'approved',
      label: 'Super Admin Branch Verification',
      passed: isApproved,
      detail: isApproved
        ? `Approved (${branch.verificationStatus}) & Active`
        : branch.operationalStatus === 'SUSPENDED'
        ? 'Branch suspended by Super Admin'
        : `Current status: ${branch.verificationStatus || 'DRAFT'} (Super Admin approval required)`,
    },
    {
      key: 'subscribed',
      label: 'Active SaaS Subscription',
      passed: isSubscribed,
      detail: isSubscribed
        ? 'SaaS subscription active and valid'
        : `Current subscription: ${org?.subscriptionStatus || 'INACTIVE'}. Active paid SaaS plan required.`,
    },
    {
      key: 'branding',
      label: 'Logo, Hero Banner & Gym Description',
      passed: hasBranding,
      detail: hasBranding ? 'Logo, banner & description configured' : `Missing: ${missingBranding.join(', ')}`,
    },
    {
      key: 'contact',
      label: 'Verified Contact Details',
      passed: hasContact,
      detail: hasContact ? 'Public phone, email & address verified' : `Missing/Invalid: ${missingContact.join(', ')}`,
    },
    {
      key: 'facilities',
      label: 'Facilities & Operating Hours',
      passed: hasFacilities,
      detail: hasFacilities ? 'Facilities & weekday/weekend hours set' : `Missing: ${missingFac.join(', ')}`,
    },
    {
      key: 'plans',
      label: 'Active Membership Plans',
      passed: hasPlans,
      detail: hasPlans
        ? `${customPlansCount} active plan(s) configured for this gym`
        : 'Create at least 1 active membership plan in Membership Plans tab',
    },
  ];

  const completedCount = checks.filter((c) => c.passed).length;
  return {
    canPublish: checks.every((c) => c.passed),
    completedCount,
    totalCount: checks.length,
    checks,
  };
};

// Canonical backend publication status that NEVER contradicts branch verification or subscription truth
const computeEffectivePublicationStatus = (branch, readiness) => {
  if (!branch) return 'DRAFT';
  if (branch.operationalStatus === 'SUSPENDED' || branch.publicationStatus === 'SUSPENDED') {
    return 'SUSPENDED';
  }
  if (['PENDING_VERIFICATION', 'UNDER_REVIEW', 'TERRITORY_REVIEW', 'CHANGES_REQUESTED'].includes(branch.verificationStatus)) {
    return 'PENDING_VERIFICATION';
  }
  if (!['APPROVED', 'ACTIVE'].includes(branch.verificationStatus) || branch.isActive !== true) {
    return 'DRAFT';
  }
  if (branch.publicationStatus === 'PUBLISHED' && readiness?.canPublish) {
    return 'PUBLISHED';
  }
  if (branch.publicationStatus === 'UNPUBLISHED') {
    return 'UNPUBLISHED';
  }
  if (readiness?.canPublish) {
    return 'READY_TO_PUBLISH';
  }
  return 'DRAFT';
};

const razorpayInstance = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_qnox_luxury_key',
  key_secret: process.env.RAZORPAY_KEY_SECRET || 'rzp_test_qnox_luxury_secret',
});

// @desc    Get all public SaaS Subscription Plans
// @route   GET /api/saas/plans
// @access  Public
//Ye function QNOX SaaS ke active subscription plans ko MongoDB se fetch karke frontend ko return karta hai.
exports.getSaaSPlans = async (req, res, next) => {
  try {
    const plans = await SaaSSubscriptionPlan.find({ isActive: true }).sort({ monthlyPrice: 1 });
    res.status(200).json({
      success: true,
      count: plans.length,
      data: plans,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Register Independent Gym Owner & Initiate SaaS Onboarding
// @route   POST /api/saas/register-owner
// @access  Public
exports.registerGymOwner = async (req, res, next) => {
  try {
    const { ownerName, email, phone, password, gymName, location, address, planCode, billingCycle } = req.body;

    if (!ownerName || !email || !password || !gymName || !planCode) {
      return res.status(400).json({
        success: false,
        message: 'Owner name, email, password, gym name, and subscription plan are required.',
      });
    }

    const result = await registerGymOwnerAndOrg({
      ownerName,
      email,
      phone,
      password,
      gymName,
      location,
      address,
      planCode: planCode.toLowerCase(),
      billingCycle: billingCycle || 'monthly',
    });

    const token = jwt.sign(
      { id: result.owner._id, role: result.owner.role, organization: result.organization._id },
      process.env.JWT_SECRET || 'qnox_luxury_jwt_secret_key_2026',
      { expiresIn: process.env.JWT_EXPIRE || '30d' }
    );

    res.status(201).json({
      success: true,
      message: 'Gym owner account created. Complete payment to activate your sanctuary dashboard.',
      data: {
        ...result,
        user: result.owner,
        token,
      },
    });
  } catch (err) {
    res.status(err.statusCode || 400).json({
      success: false,
      code: err.code,
      message: err.message,
    });
  }
};

// @desc    Verify Razorpay Payment Signature & Activate/Renew/Upgrade SaaS Subscription
// @route   POST /api/saas/verify-payment
// @access  Private (Gym Owner, Company Admin, Super Admin)
exports.verifySaaSPayment = async (req, res, next) => {
  try {
    const razorpayOrderId = req.body.razorpayOrderId || req.body.razorpay_order_id;
    const razorpayPaymentId = req.body.razorpayPaymentId || req.body.razorpay_payment_id;
    const razorpaySignature = req.body.razorpaySignature || req.body.razorpay_signature;
    const orgId =
      req.tenantOrgId ||
      (req.user?.role === 'Super Admin' ? req.body.organizationId : req.user?.organization);

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      console.warn(`[SaaS Razorpay] Missing verification fields: org=${orgId}`);
      return res.status(400).json({
        success: false,
        message: 'Payment verification failed: razorpayOrderId, razorpayPaymentId, and razorpaySignature are mandatory.',
      });
    }

    const result = await verifyAndActivateSaaSSubscription({
      organizationId: orgId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    res.status(200).json({
      success: true,
      duplicate: Boolean(result.duplicate),
      message: result.duplicate
        ? 'Payment already verified earlier (idempotent).'
        : 'SaaS subscription cryptographically verified and activated.',
      data: result,
    });
  } catch (err) {
    console.error(`[SaaS Razorpay] verifySaaSPayment error: orderId=${req.body?.razorpayOrderId || req.body?.razorpay_order_id || 'n/a'}, error=${err.message}`);
    res.status(err.statusCode || 400).json({
      success: false,
      code: err.code,
      message: err.message,
    });
  }
};

// @desc    Get Current Active SaaS Payment Gateway Mode (Exposes zero secrets)
// @route   GET /api/saas/payment-mode
// @access  Public / Authenticated safe config
exports.getPaymentModeConfig = async (_req, res) => {
  const gw = getPaymentGatewayConfig();
  res.status(200).json({
    success: true,
    data: {
      paymentMode: gw.effectiveMode,
      isMockEnabled: gw.isMockEnabled,
      environment: gw.isProductionEnv ? 'production' : (process.env.NODE_ENV || 'development'),
      banner: gw.isMockEnabled ? 'DEVELOPMENT MODE – MOCK PAYMENT' : '',
    },
  });
};

// @desc    Process Development-Only Mock SaaS Payment (SUCCESS | FAILED | CANCELLED)
// @route   POST /api/saas/mock/complete
// @access  Private (Gym Owner, Company Admin, Super Admin; strictly rejected unless NODE_ENV=development & PAYMENT_MODE=mock)
exports.processMockPaymentHandler = async (req, res) => {
  try {
    const orderId = req.body.orderId || req.body.razorpayOrderId || req.body.razorpay_order_id;
    const outcome = req.body.outcome || 'SUCCESS';
    const expectedAmount = req.body.amount !== undefined ? Number(req.body.amount) : null;
    const orgId = req.tenantOrgId || (req.user?.role === 'Super Admin' ? req.body.organizationId : req.user?.organization);

    const result = await processMockSaaSPayment({
      organizationId: orgId,
      orderId,
      outcome,
      expectedAmount,
    });

    const msgMap = {
      SUCCESS: result.duplicate
        ? 'Mock payment already processed earlier (idempotent).'
        : 'TEST / MOCK PAYMENT verified. SaaS subscription activated for development.',
      FAILED: 'Mock payment failure recorded cleanly. Subscription remains inactive.',
      CANCELLED: 'Mock payment cancelled cleanly. Subscription remains inactive.',
    };

    res.status(200).json({
      success: true,
      duplicate: Boolean(result.duplicate),
      message: msgMap[String(outcome).toUpperCase()] || 'Mock payment processed.',
      data: result,
    });
  } catch (err) {
    res.status(err.statusCode || 400).json({
      success: false,
      code: err.code,
      message: err.message,
    });
  }
};

// @desc    Record Failed SaaS Gateway Payment
// @route   POST /api/saas/payment-failed
// @access  Private (Gym Owner, Company Admin, Super Admin)
exports.recordFailedSaaSPayment = async (req, res, next) => {
  try {
    const razorpayOrderId = req.body.razorpayOrderId || req.body.razorpay_order_id;
    const razorpayPaymentId = req.body.razorpayPaymentId || req.body.razorpay_payment_id || '';
    const reason = req.body.reason || req.body.description || 'Payment failed or declined at Razorpay gateway.';
    const orgId = req.tenantOrgId || req.user?.organization;

    if (!razorpayOrderId) {
      return res.status(400).json({ success: false, message: 'razorpayOrderId is required.' });
    }

    const tx = await recordFailedSaaSTransaction({
      organizationId: orgId,
      razorpayOrderId,
      razorpayPaymentId,
      reason,
    });

    res.status(200).json({
      success: true,
      message: 'Failed payment attempt logged for audit.',
      data: tx,
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Razorpay Webhook Handler for Reliable Asynchronous Subscription Updates
// @route   POST /api/saas/webhook/razorpay
// @access  Public (Authenticated strictly by HMAC SHA256 x-razorpay-signature header)
exports.razorpayWebhook = async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || JSON.stringify(req.body);

    const isAuthentic = verifyRazorpayWebhookSignature(rawBody, signature);
    if (!isAuthentic) {
      return res.status(401).json({
        success: false,
        message: 'Invalid Razorpay webhook signature.',
      });
    }

    const event = req.body?.event;
    const webhookEventId = req.headers['x-razorpay-event-id'] || req.body?.payload?.payment?.entity?.id || '';
    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderEntity = req.body?.payload?.order?.entity;

    if (event === 'payment.captured' || event === 'order.paid') {
      const orderId = paymentEntity?.order_id || orderEntity?.id;
      const paymentId = paymentEntity?.id || `wh_pay_${Date.now()}`;
      if (orderId) {
        const tx = await SaaSTransaction.findOne({ razorpayOrderId: orderId });
        if (tx) {
          await verifyAndActivateSaaSSubscription({
            organizationId: tx.organization,
            razorpayOrderId: orderId,
            razorpayPaymentId: paymentId,
            razorpaySignature: '',
            verifiedViaWebhook: true,
            webhookEventId: String(webhookEventId),
            paidAmountPaise: paymentEntity?.amount,
            paidCurrency: paymentEntity?.currency,
          });
        }
      }
    } else if (event === 'payment.failed') {
      const orderId = paymentEntity?.order_id;
      const paymentId = paymentEntity?.id || '';
      const reason = paymentEntity?.error_description || paymentEntity?.error_reason || 'Webhook: payment failed';
      if (orderId) {
        await recordFailedSaaSTransaction({
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
          reason,
          verifiedViaWebhook: true,
          webhookEventId: String(webhookEventId),
        });
      }
    }

    return res.status(200).json({ received: true, event });
  } catch (err) {
    console.error('[Razorpay Webhook Error]:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Get Gym Owner's Private Organization Details, Subscription, Transactions & Quotas
// @route   GET /api/saas/my-organization
// @access  Private (Gym Owner, Company Admin)
exports.getMyOrganization = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const org = await Organization.findById(orgId)
      .populate('owner')
      .populate({
        path: 'subscription',
        populate: { path: 'plan' },
      });

    if (!org) {
      return res.status(404).json({
        success: false,
        message: 'Organization profile not found.',
      });
    }

    // Auto-expire immediately if period end passed
    const sub = org.subscription;
    const now = new Date();
    if (org.type === 'SaaS-Partner' && sub && sub.status === 'Active' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) <= now) {
      sub.status = 'Expired';
      await sub.save();
      org.status = 'Expired';
      org.subscriptionStatus = 'EXPIRED';
      await org.save();
    }

    // Live counts + isolated SaaS transactions
    const [branchCount, trainerCount, memberCount, transactions] = await Promise.all([
      Club.countDocuments({ organization: org._id }),
      Trainer.countDocuments({ organization: org._id }),
      User.countDocuments({ organization: org._id, role: 'Gym Member' }),
      SaaSTransaction.find({ organization: org._id }).sort({ createdAt: -1 }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        organization: org,
        subscription: org.subscription,
        transactions,
        quotas: {
          branches: { current: branchCount, max: org.branchesLimit },
          trainers: { current: trainerCount, max: org.trainersLimit },
          members: { current: memberCount, max: org.membersLimit },
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Gym Owner's SaaS Subscription Transactions Ledger
// @route   GET /api/saas/my-transactions
// @access  Private (Gym Owner, Company Admin)
exports.getMyTransactions = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const transactions = await SaaSTransaction.find({ organization: orgId }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: transactions.length, data: transactions });
  } catch (err) {
    next(err);
  }
};

// @desc    Update Gym Owner's Organization Profile
// @route   PUT /api/saas/my-organization
// @access  Private (Gym Owner, Company Admin)
exports.updateMyOrganization = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const { name, phone, address, city, state, contactEmail, logo } = req.body;
    const updateData = {};
    if (name) updateData.name = name;
    if (phone) updateData.phone = phone;
    if (address) updateData.address = address;
    if (city) updateData.city = city;
    if (state !== undefined) updateData.state = state;
    if (contactEmail) updateData.contactEmail = contactEmail;
    if (logo) updateData.logo = logo;

    const org = await Organization.findByIdAndUpdate(orgId, updateData, { new: true, runValidators: true });
    res.status(200).json({
      success: true,
      message: 'Gym profile updated successfully.',
      data: org,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Gym Owner's Branches
// @route   GET /api/saas/my-branches
// @access  Private (Gym Owner, Company Admin)
exports.getMyBranches = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const [branches, org] = await Promise.all([
      Club.find({ organization: orgId }).sort({ createdAt: -1 }),
      Organization.findById(orgId).populate('subscription'),
    ]);

    // Enrich branches with counts, liveStatus, subdomain, canonical publicationStatus & 6 publication checks
    const enrichedBranches = await Promise.all(
      branches.map(async (b) => {
        const [trainerCount, memberCount, readiness] = await Promise.all([
          Trainer.countDocuments({ organization: orgId, branch: b._id }),
          User.countDocuments({ organization: orgId, assignedBranch: b._id, role: 'Gym Member' }),
          evaluatePublicationReadiness(b, org),
        ]);
        const effectivePubStatus = computeEffectivePublicationStatus(b, readiness);

        // Self-heal contradictory legacy DB state if branch cannot legally be PUBLISHED
        if (b.publicationStatus === 'PUBLISHED' && effectivePubStatus !== 'PUBLISHED') {
          b.publicationStatus = effectivePubStatus;
          await b.save().catch(() => {});
        }

        const branchObj = b.toObject();
        const resolvedSub = b.subdomain || b.slug;
        branchObj.subdomain = resolvedSub;
        branchObj.websiteUrl = b.websiteUrl || `https://${resolvedSub}.qnox.com`;
        branchObj.websiteTemplate = b.websiteTemplate || 'luxury-obsidian';
        branchObj.websiteCreatedAt = b.websiteCreatedAt || b.createdAt;
        branchObj.publicationStatus = effectivePubStatus;
        branchObj.effectiveWebsite = mergeWebsiteDraft(b);
        branchObj.hasUnpublishedDraft = Boolean(
          b.websiteDraft &&
            b.websiteDraftSavedAt &&
            (!b.publishedAt || new Date(b.websiteDraftSavedAt) > new Date(b.publishedAt))
        );
        branchObj.previewToken = signWebsitePreviewToken(b._id, orgId);
        branchObj.trainersCount = trainerCount;
        branchObj.membersCount = memberCount;
        branchObj.liveStatus = computeLiveStatus(b);
        branchObj.readiness = readiness;
        return branchObj;
      })
    );

    res.status(200).json({
      success: true,
      count: enrichedBranches.length,
      data: enrichedBranches,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Create a New Branch under Gym Owner's Organization
// @route   POST /api/saas/branches
// @access  Private (Gym Owner, Company Admin)
exports.createTenantBranch = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    await enforceQuotaLimit(orgId, 'branch');

    const isDraft = req.body.action === 'DRAFT' || req.body.isDraft === true;
    const trimmedName = String(req.body.name || '').trim();
    const trimmedAddress = String(req.body.address || '').trim();
    const trimmedCity = String(req.body.city || '').trim();

    if (!isDraft && (!trimmedName || !trimmedAddress)) {
      return res.status(400).json({
        success: false,
        message: 'Branch name and street address are required before submitting for verification.',
      });
    }

    const resolvedName = trimmedName || 'Untitled Draft Branch';
    const resolvedAddress = trimmedAddress || 'Draft Address Pending';
    const resolvedLocation =
      String(req.body.location || '').trim().replace(/^,\s*|,\s*$/g, '') ||
      [resolvedAddress, trimmedCity].filter(Boolean).join(', ') ||
      'Location Pending';

    const branchData = {
      ...req.body,
      name: resolvedName,
      address: resolvedAddress,
      city: trimmedCity,
      location: resolvedLocation,
      organization: orgId,
      gymOwnerId: req.user._id,
      gymType: 'SaaS-Partner',
      isCompanyOwned: false,
      verificationStatus: isDraft ? 'DRAFT' : 'PENDING_VERIFICATION',
      operationalStatus: 'INACTIVE',
      publicationStatus: isDraft ? 'DRAFT' : 'PENDING_VERIFICATION',
      websiteTemplate: req.body.websiteTemplate || 'luxury-obsidian',
      websiteCreatedAt: new Date(),
      isActive: false,
    };

    const cleanSubdomain = await ensureCleanSubdomain(branchData.subdomain || branchData.name);
    branchData.subdomain = cleanSubdomain;
    if (!branchData.websiteUrl) {
      branchData.websiteUrl = `https://${branchData.subdomain}.qnox.com`;
    }
    branchData.slug = cleanSubdomain;
    if (!branchData.branchCode) {
      branchData.branchCode = 'BR-' + Math.floor(1000 + Math.random() * 9000);
    }
    if (!branchData.tagline) {
      branchData.tagline = `${branchData.name} - Luxury Wellness Sanctuary`;
    }
    if (!branchData.description) {
      branchData.description = `${branchData.name} private fitness and wellness facilities.`;
    }
    if (!branchData.heroImage) {
      branchData.heroImage = branchData.media?.heroImage || 'https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=1600&q=80';
    }

    // Map media structure if gallery passed
    if (branchData.gallery && !branchData.media?.interiorGallery) {
      branchData.media = {
        ...(branchData.media || {}),
        heroImage: branchData.heroImage,
        interiorGallery: branchData.gallery,
      };
    }

    const branch = await Club.create(branchData);

    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Gym Owner',
        action: isDraft ? 'BRANCH_SAVED_AS_DRAFT' : 'BRANCH_SUBMITTED_FOR_VERIFICATION',
        details: isDraft
          ? `Branch "${branch.name}" (${branch.branchCode}) saved as draft by owner.`
          : `Branch "${branch.name}" (${branch.branchCode}) submitted for Super Admin verification by owner.`,
        newValue: {
          branchId: branch._id,
          branchCode: branch.branchCode,
          verificationStatus: branch.verificationStatus,
          operationalStatus: branch.operationalStatus,
          publicationStatus: branch.publicationStatus,
        },
      });
    } catch (logErr) {
      console.warn('[AuditLog branch create warning]:', logErr.message);
    }

    const branchObj = branch.toObject();
    branchObj.liveStatus = computeLiveStatus(branch);

    res.status(201).json({
      success: true,
      message: isDraft
        ? 'Branch saved as draft successfully.'
        : 'Branch application submitted for verification. Super Admin will review documentation and territory.',
      data: branchObj,
    });
  } catch (err) {
    res.status(err.statusCode || 400).json({
      success: false,
      code: err.code,
      message: err.message,
    });
  }
};

// @desc    Update Branch under Gym Owner's Organization
// @route   PUT /api/saas/branches/:id
// @access  Private (Gym Owner, Company Admin)
exports.updateTenantBranch = async (req, res, next) => {
  try {
    const { branch } = await resolveAuthorizedBranch(req.params.id, req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found or unauthorized.' });
    }
    const updated = await Club.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    res.status(200).json({ success: true, message: 'Branch updated successfully.', data: updated });
  } catch (err) {
    next(err);
  }
};

// @desc    Toggle Branch Active Status
// @route   PUT /api/saas/branches/:id/toggle-status
// @access  Private (Gym Owner, Company Admin)
exports.toggleTenantBranchStatus = async (req, res, next) => {
  try {
    const { branch } = await resolveAuthorizedBranch(req.params.id, req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found or unauthorized.' });
    }
    branch.isActive = !branch.isActive;
    branch.status = branch.isActive ? 'OPEN' : 'MAINTENANCE';
    await branch.save();

    res.status(200).json({
      success: true,
      message: `Branch status updated to ${branch.isActive ? 'Active' : 'Deactivated'}.`,
      data: branch,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete Branch under Gym Owner's Organization
// @route   DELETE /api/saas/branches/:id
// @access  Private (Gym Owner, Company Admin)
exports.deleteTenantBranch = async (req, res, next) => {
  try {
    const { branch } = await resolveAuthorizedBranch(req.params.id, req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found or unauthorized.' });
    }
    await Club.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: 'Branch decommissioned successfully.' });
  } catch (err) {
    next(err);
  }
};

// @desc    Complete Branch Setup Wizard (Gym Owner after Super Admin Approval)
// @route   PUT /api/saas/branches/:id/setup
// @access  Private (Gym Owner, Company Admin)
exports.completeBranchSetup = async (req, res, next) => {
  try {
    const { branch, orgId } = await resolveAuthorizedBranch(req.params.id, req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found or unauthorized.' });
    }

    if (branch.verificationStatus !== 'APPROVED' && branch.verificationStatus !== 'ACTIVE') {
      return res.status(400).json({
        success: false,
        message: `Branch setup can only be completed for approved branches. Current verification status: ${branch.verificationStatus}`,
      });
    }

    const {
      assignedManagerName,
      assignedManagerEmail,
      assignedTrainerIds,
      openingHours,
      operatingDays,
      facilitiesBreakdown,
      capacity,
      pricingNotes,
      settlementRatePerVisit,
      gallery,
      media,
      emergencyContact,
    } = req.body;

    if (assignedManagerName) branch.assignedManagerName = assignedManagerName;
    if (assignedManagerEmail) branch.assignedManagerEmail = assignedManagerEmail;
    if (openingHours) branch.openingHours = openingHours;
    if (operatingDays && Array.isArray(operatingDays)) branch.operatingDays = operatingDays;
    if (facilitiesBreakdown) {
      branch.facilitiesBreakdown = {
        ...(branch.facilitiesBreakdown || {}),
        ...facilitiesBreakdown,
      };
    }
    if (capacity) branch.capacity = Number(capacity) || branch.capacity;
    if (settlementRatePerVisit) branch.settlementRatePerVisit = Number(settlementRatePerVisit) || branch.settlementRatePerVisit;
    if (gallery && Array.isArray(gallery)) branch.gallery = gallery;
    if (media) {
      branch.media = {
        ...(branch.media || {}),
        ...media,
      };
      if (media.heroImage) branch.heroImage = media.heroImage;
      if (media.interiorGallery && (!gallery || gallery.length === 0)) branch.gallery = media.interiorGallery;
    }
    if (emergencyContact) {
      branch.documents = branch.documents || {};
      branch.documents.emergencyContact = emergencyContact;
    }

    // Link trainers to this branch if provided
    if (Array.isArray(assignedTrainerIds) && assignedTrainerIds.length > 0) {
      await Trainer.updateMany(
        { _id: { $in: assignedTrainerIds }, organization: orgId },
        { branch: branch._id }
      );
    }

    branch.setupChecklist = {
      managerConfigured: true,
      trainersAssigned: true,
      operatingHoursSet: true,
      facilitiesConfigured: true,
      pricingConfigured: true,
      completed: true,
      completedAt: new Date(),
    };

    branch.operationalStatus = 'ACTIVE';
    branch.publicationStatus = 'READY_TO_PUBLISH';
    branch.isActive = true;
    branch.status = 'OPEN';

    await branch.save();

    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Gym Owner',
        action: 'BRANCH_SETUP_COMPLETED',
        details: `Gym Owner completed full operational setup wizard for branch "${branch.name}". Branch is now READY_TO_PUBLISH.`,
        newValue: {
          branchId: branch._id,
          operationalStatus: branch.operationalStatus,
          publicationStatus: branch.publicationStatus,
        },
      });
    } catch (logErr) {
      console.warn('[AuditLog branch setup warning]:', logErr.message);
    }

    const branchObj = branch.toObject();
    branchObj.liveStatus = computeLiveStatus(branch);

    res.status(200).json({
      success: true,
      message: 'Branch setup completed successfully! It is now Ready to Publish.',
      data: branchObj,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Publish Branch to Public Website
// @route   PUT /api/saas/branches/:id/publish
// @access  Private (Gym Owner, Company Admin)
exports.publishTenantBranch = async (req, res, next) => {
  try {
    const { branch, org } = await resolveAuthorizedBranch(req.params.id, req, true);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found or unauthorized.' });
    }

    if (branch.operationalStatus === 'SUSPENDED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot publish website: this branch has been suspended by Super Admin.',
      });
    }

    if (!['APPROVED', 'ACTIVE'].includes(branch.verificationStatus) || !branch.isActive) {
      return res.status(400).json({
        success: false,
        message: `Cannot publish website while branch verification status is ${branch.verificationStatus || 'PENDING_VERIFICATION'}. Super Admin approval is required first.`,
      });
    }

    const readiness = await evaluatePublicationReadiness(branch, org);
    if (!readiness.canPublish) {
      const missing = readiness.checks.filter((c) => !c.passed).map((c) => c.label);
      return res.status(400).json({
        success: false,
        message: `Publication checks incomplete (${readiness.completedCount}/${readiness.totalCount}): ${missing.join(', ')}.`,
        readiness,
      });
    }

    // Promote saved draft changes into the live branch & capture published snapshot atomically
    if (branch.websiteDraft && typeof branch.websiteDraft === 'object') {
      const d = branch.websiteDraft;
      if (d.name !== undefined) branch.name = String(d.name).trim();
      if (d.displayName !== undefined) branch.displayName = String(d.displayName).trim();
      if (d.tagline !== undefined) branch.tagline = d.tagline;
      if (d.description !== undefined) branch.description = d.description;
      if (d.logo !== undefined) branch.logo = d.logo;
      if (d.heroImage !== undefined) {
        branch.heroImage = d.heroImage;
        branch.media = { ...(branch.media || {}), heroImage: d.heroImage };
      }
      if (Array.isArray(d.gallery)) {
        branch.gallery = d.gallery;
        branch.media = { ...(branch.media || {}), interiorGallery: d.gallery };
      }
      if (Array.isArray(d.amenities)) branch.amenities = d.amenities;
      if (d.facilitiesBreakdown) branch.facilitiesBreakdown = { ...(branch.facilitiesBreakdown || {}), ...d.facilitiesBreakdown };
      if (d.features) branch.features = { ...(branch.features || {}), ...d.features };
      if (d.openingHours) branch.openingHours = d.openingHours;
      if (Array.isArray(d.operatingDays)) branch.operatingDays = d.operatingDays;
      if (d.phone !== undefined) branch.phone = d.phone;
      if (d.email !== undefined) branch.email = d.email;
      if (d.address !== undefined) branch.address = d.address;
      if (d.city !== undefined) branch.city = d.city;
      if (d.state !== undefined) branch.state = d.state;
      if (d.mapsLink !== undefined) branch.mapsLink = d.mapsLink;
      if (d.websiteTemplate) branch.websiteTemplate = d.websiteTemplate;
      if (d.websiteTheme) branch.websiteTheme = { ...(branch.websiteTheme || {}), ...d.websiteTheme };
      branch.websiteDraft = null;
    }

    if (!branch.subdomain) {
      branch.subdomain = await ensureCleanSubdomain(branch.name, branch._id);
    }
    if (!branch.websiteUrl) {
      branch.websiteUrl = `https://${branch.subdomain}.qnox.com`;
    }
    if (!branch.websiteCreatedAt) {
      branch.websiteCreatedAt = new Date();
    }

    branch.publicationStatus = 'PUBLISHED';
    branch.publishedAt = new Date();
    branch.publishedBy = req.user._id;
    branch.operationalStatus = 'ACTIVE';
    branch.isActive = true;
    branch.status = 'OPEN';
    branch.publishedWebsiteSnapshot = pickWebsiteFields(branch);
    await branch.save();

    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Gym Owner',
        action: 'BRANCH_PUBLISHED',
        details: `Branch "${branch.name}" was published to public website by Gym Owner.`,
        newValue: {
          branchId: branch._id,
          publicationStatus: 'PUBLISHED',
          publishedAt: branch.publishedAt,
          websiteUrl: branch.websiteUrl,
        },
      });
    } catch (logErr) {
      console.warn('[AuditLog publish warning]:', logErr.message);
    }

    const branchObj = branch.toObject();
    branchObj.liveStatus = computeLiveStatus(branch);
    branchObj.readiness = readiness;
    branchObj.publicationStatus = 'PUBLISHED';

    res.status(200).json({
      success: true,
      message: `Branch "${branch.name}" is now live and published on QNOX public website!`,
      data: branchObj,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Unpublish Branch from Public Website
// @route   PUT /api/saas/branches/:id/unpublish
// @access  Private (Gym Owner, Company Admin)
exports.unpublishTenantBranch = async (req, res, next) => {
  try {
    const { branch } = await resolveAuthorizedBranch(req.params.id, req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found or unauthorized.' });
    }

    branch.publicationStatus = 'UNPUBLISHED';
    branch.unpublishedAt = new Date();
    branch.unpublishedBy = req.user._id;
    await branch.save();

    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Gym Owner',
        action: 'BRANCH_UNPUBLISHED',
        details: `Branch "${branch.name}" unpublished from public website by Gym Owner. Existing operations & members remain intact.`,
        newValue: {
          branchId: branch._id,
          publicationStatus: 'UNPUBLISHED',
          unpublishedAt: branch.unpublishedAt,
        },
      });
    } catch (logErr) {
      console.warn('[AuditLog unpublish warning]:', logErr.message);
    }

    const branchObj = branch.toObject();
    branchObj.liveStatus = computeLiveStatus(branch);

    res.status(200).json({
      success: true,
      message: `Branch "${branch.name}" has been unpublished. It is now hidden from the public website.`,
      data: branchObj,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Gym Owner's Trainers
// @route   GET /api/saas/my-trainers
// @access  Private (Gym Owner, Company Admin)
exports.getMyTrainers = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const trainers = await Trainer.find({ organization: orgId }).populate('branch').sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: trainers.length, data: trainers });
  } catch (err) {
    next(err);
  }
};

// @desc    Create/Onboard Trainer under Gym Owner's Organization
// @route   POST /api/saas/trainers
// @access  Private (Gym Owner, Company Admin)
exports.createTenantTrainer = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    await enforceQuotaLimit(orgId, 'trainer');

    const { name, role, title, email, phone, bio, photo, specialties, certifications, branchId, workingHours, password } = req.body;
    if (!name || !role || !title) {
      return res.status(400).json({ success: false, message: 'Trainer name, role, and title are required.' });
    }

    let userAccount = null;
    if (email && password) {
      const existingUser = await User.findOne({ email: email.toLowerCase() });
      if (existingUser) {
        return res.status(400).json({ success: false, message: 'A user with this email already exists.' });
      }
      userAccount = await User.create({
        name,
        email: email.toLowerCase(),
        phone,
        password,
        role: 'Trainer',
        organization: orgId,
        assignedBranch: branchId || null,
      });
    }

    const trainer = await Trainer.create({
      name,
      role,
      title,
      email: email ? email.toLowerCase() : '',
      phone,
      bio: bio || `${name} is an elite coach committed to luxury wellness excellence.`,
      photo: photo || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80',
      specialties: Array.isArray(specialties) ? specialties : (specialties ? String(specialties).split(',').map(s => s.trim()) : ['Strength & Conditioning']),
      certifications: Array.isArray(certifications) ? certifications : (certifications ? String(certifications).split(',').map(c => c.trim()) : ['CSCS', 'NASM-CPT']),
      organization: orgId,
      branch: branchId || null,
      user: userAccount ? userAccount._id : null,
      workingHours: workingHours || '06:00 AM - 02:00 PM',
      isActive: true,
    });

    res.status(201).json({ success: true, message: 'Coach added successfully.', data: trainer });
  } catch (err) {
    res.status(err.statusCode || 400).json({ success: false, code: err.code, message: err.message });
  }
};

// @desc    Update Trainer Profile under Gym Owner's Organization
// @route   PUT /api/saas/trainers/:id
// @access  Private (Gym Owner, Company Admin)
exports.updateTenantTrainer = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const trainer = await Trainer.findOne({ _id: req.params.id, organization: orgId });
    if (!trainer) {
      return res.status(404).json({ success: false, message: 'Trainer not found or unauthorized.' });
    }

    const updated = await Trainer.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }).populate('branch');
    res.status(200).json({ success: true, message: 'Coach profile updated successfully.', data: updated });
  } catch (err) {
    next(err);
  }
};

// @desc    Toggle Trainer Active Status
// @route   PUT /api/saas/trainers/:id/toggle-status
// @access  Private (Gym Owner, Company Admin)
exports.toggleTenantTrainerStatus = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const trainer = await Trainer.findOne({ _id: req.params.id, organization: orgId });
    if (!trainer) {
      return res.status(404).json({ success: false, message: 'Trainer not found or unauthorized.' });
    }
    trainer.isActive = !trainer.isActive;
    await trainer.save();

    res.status(200).json({
      success: true,
      message: `Coach status updated to ${trainer.isActive ? 'Active' : 'Inactive'}.`,
      data: trainer,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete Trainer under Gym Owner's Organization
// @route   DELETE /api/saas/trainers/:id
// @access  Private (Gym Owner, Company Admin)
exports.deleteTenantTrainer = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const trainer = await Trainer.findOne({ _id: req.params.id, organization: orgId });
    if (!trainer) {
      return res.status(404).json({ success: false, message: 'Trainer not found or unauthorized.' });
    }
    if (trainer.user) {
      await User.findByIdAndDelete(trainer.user);
    }
    await Trainer.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: 'Trainer removed successfully.' });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Gym Owner's Registered Members (with search & filter)
// @route   GET /api/saas/my-members
// @access  Private (Gym Owner, Company Admin)
exports.getMyMembers = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const { search, branchId, status } = req.query;

    const query = { organization: orgId, role: 'Gym Member' };

    if (branchId) {
      query.assignedBranch = branchId;
    }
    if (status) {
      query['membership.status'] = status;
    }
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { memberId: { $regex: search, $options: 'i' } },
      ];
    }

    const members = await User.find(query)
      .populate('assignedBranch')
      .select('-password')
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, count: members.length, data: members });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Single Member Dossier / Details
// @route   GET /api/saas/members/:id
// @access  Private (Gym Owner, Company Admin)
exports.getTenantMemberDossier = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const member = await User.findOne({ _id: req.params.id, organization: orgId, role: 'Gym Member' })
      .populate('assignedBranch assignedTrainer')
      .select('-password');

    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found or unauthorized.' });
    }

    res.status(200).json({ success: true, data: member });
  } catch (err) {
    next(err);
  }
};

// @desc    Create Member under Gym Owner's Organization
// @route   POST /api/saas/members
// @access  Private (Gym Owner, Company Admin)
exports.createTenantMember = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    await enforceQuotaLimit(orgId, 'member');

    const { name, email, phone, password, branchId, dateOfBirth, gender, planName, durationMonths, avatar } = req.body;
    if (!name || !email) {
      return res.status(400).json({ success: false, message: 'Name and email are required for member.' });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Member with this email already exists.' });
    }

    const memberId = 'QNX-M-' + Math.floor(100000 + Math.random() * 900000);
    const months = Number(durationMonths) || 1;
    const startDate = new Date();
    const endDate = new Date(Date.now() + months * 30 * 86400000);

    const member = await User.create({
      name,
      email: email.toLowerCase(),
      phone: phone || '',
      password: password || 'Member@QNOX2026!',
      role: 'Gym Member',
      organization: orgId,
      assignedBranch: branchId || null,
      memberId,
      avatar: typeof avatar === 'string' ? avatar.trim() : '',
      dateOfBirth,
      gender: gender || 'Not Specified',
      membership: {
        planName: planName || 'Sanctuary Standard Residency',
        status: 'Active',
        startDate,
        endDate,
        autoRenew: true,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Member registered successfully within plan capacity.',
      data: {
        _id: member._id,
        name: member.name,
        email: member.email,
        phone: member.phone,
        avatar: member.avatar,
        memberId: member.memberId,
        organization: member.organization,
        assignedBranch: member.assignedBranch,
        membership: member.membership,
      },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Update Member Information under Gym Owner's Organization
// @route   PUT /api/saas/members/:id
// @access  Private (Gym Owner, Company Admin)
exports.updateTenantMember = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const member = await User.findOne({ _id: req.params.id, organization: orgId, role: 'Gym Member' });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found or unauthorized.' });
    }

    const { name, email, phone, branchId, gender, dateOfBirth, status, avatar } = req.body;
    if (name) member.name = name;
    if (email) member.email = email.toLowerCase();
    if (phone) member.phone = phone;
    if (branchId !== undefined) member.assignedBranch = branchId || null;
    if (gender) member.gender = gender;
    if (dateOfBirth) member.dateOfBirth = dateOfBirth;
    if (avatar !== undefined) member.avatar = typeof avatar === 'string' ? avatar.trim() : '';
    if (status) {
      if (!member.membership) member.membership = {};
      member.membership.status = status;
    }

    await member.save();
    res.status(200).json({ success: true, message: 'Member updated successfully.', data: member });
  } catch (err) {
    next(err);
  }
};

// @desc    Toggle Member Active Status (Activate / Suspend)
// @route   PUT /api/saas/members/:id/toggle-status
// @access  Private (Gym Owner, Company Admin)
exports.toggleTenantMemberStatus = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const member = await User.findOne({ _id: req.params.id, organization: orgId, role: 'Gym Member' });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found or unauthorized.' });
    }

    const currentStatus = member.membership?.status || 'Active';
    const newStatus = currentStatus === 'Active' ? 'Suspended' : 'Active';
    if (!member.membership) member.membership = {};
    member.membership.status = newStatus;
    member.isArchived = newStatus === 'Suspended';
    await member.save();

    res.status(200).json({
      success: true,
      message: `Member status set to ${newStatus}.`,
      data: member,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Gym Owner's Invoices
// @route   GET /api/saas/my-invoices
// @access  Private (Gym Owner, Company Admin)
exports.getMyInvoices = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const invoices = await Invoice.find({ organization: orgId }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: invoices.length, data: invoices });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Specific Invoice Details for Print/PDF
// @route   GET /api/saas/invoices/:invoiceNumber
// @access  Private (Gym Owner, Super Admin)
exports.getInvoiceByNumber = async (req, res, next) => {
  try {
    const { invoiceNumber } = req.params;
    const invoice = await Invoice.findOne({ invoiceNumber }).populate('organization user');
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }
    // Verify tenant ownership unless Super Admin
    if (!req.isSuperAdmin && String(invoice.organization._id || invoice.organization) !== String(req.tenantOrgId || req.user.organization)) {
      return res.status(403).json({ success: false, message: 'Access denied: Invoice belongs to another tenant.' });
    }
    res.status(200).json({ success: true, data: invoice });
  } catch (err) {
    next(err);
  }
};

// @desc    Upgrade, Downgrade or Renew SaaS Subscription Plan
// @route   POST /api/saas/upgrade-subscription
// @access  Private (Gym Owner, Company Admin)
exports.upgradeSaaSSubscription = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const { planCode, billingCycle = 'monthly', actionType, idempotencyKey } = req.body;
    if (!planCode) {
      return res.status(400).json({ success: false, message: 'Target plan code is required.' });
    }

    const orderData = await createSaaSOrder({
      organizationId: orgId,
      userId: req.user._id,
      planCode,
      billingCycle,
      actionType: actionType || 'Upgrade',
      idempotencyKey,
    });

    res.status(200).json({
      success: true,
      message: 'Subscription order and proforma invoice initialized.',
      data: orderData,
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Get Gym Owner's Private Analytics, Revenue & Branch Performance
// @route   GET /api/saas/analytics
// @access  Private (Gym Owner, Company Admin)
exports.getTenantAnalytics = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;

    const [branches, totalMembers, totalAttendance, payments, recentMembers, recentInvoices] = await Promise.all([
      Club.find({ organization: orgId }).select('_id name currentOccupancy capacity branchCode location address isActive'),
      User.countDocuments({ organization: orgId, role: 'Gym Member' }),
      Attendance.countDocuments({ organization: orgId }),
      Payment.find({ organization: orgId, status: { $in: ['Completed', 'Paid'] } }),
      User.find({ organization: orgId, role: 'Gym Member' }).sort({ createdAt: -1 }).limit(5).select('name email memberId createdAt membership assignedBranch'),
      Invoice.find({ organization: orgId }).sort({ createdAt: -1 }).limit(5).select('invoiceNumber pricing status createdAt subscriptionDetails'),
    ]);

    const totalRevenue = payments.reduce((acc, p) => acc + (p.amount || 0), 0);

    // Calculate branch-wise live performance
    const branchPerformance = await Promise.all(
      branches.map(async (b) => {
        const [membersCount, trainersCount] = await Promise.all([
          User.countDocuments({ organization: orgId, assignedBranch: b._id, role: 'Gym Member' }),
          Trainer.countDocuments({ organization: orgId, branch: b._id }),
        ]);
        return {
          _id: b._id,
          name: b.name,
          branchCode: b.branchCode,
          location: b.location,
          capacity: b.capacity,
          currentOccupancy: b.currentOccupancy,
          isActive: b.isActive,
          membersCount,
          trainersCount,
        };
      })
    );

    res.status(200).json({
      success: true,
      data: {
        totalBranches: branches.length,
        totalMembers,
        totalAttendance,
        totalRevenue,
        branchPerformance,
        recentActivities: {
          members: recentMembers,
          invoices: recentInvoices,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Gym Owner Secure Password Change
// @route   PUT /api/saas/change-password
// @access  Private (Gym Owner, Company Admin)
exports.changeOwnerPassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current password and new password are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Current password does not match.' });
    }

    user.password = newPassword;
    await user.save();

    res.status(200).json({ success: true, message: 'Password updated securely.' });
  } catch (err) {
    next(err);
  }
};

// @desc    Update Gym Owner Profile (Name, Phone)
// @route   PUT /api/saas/owner-profile
// @access  Private (Gym Owner, Company Admin)
exports.updateOwnerProfile = async (req, res, next) => {
  try {
    const { name, phone } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    if (name) user.name = name;
    if (phone) user.phone = phone;
    await user.save();

    if (req.user.organization && name) {
      await Organization.findByIdAndUpdate(req.user.organization, { ownerName: name });
    }

    res.status(200).json({
      success: true,
      message: 'Owner profile updated successfully.',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ==========================================
// SUPER ADMIN SAAS PLATFORM MANAGEMENT
// ==========================================

// @desc    Get All Tenants with Subscriptions and Live Statistics
// @route   GET /api/saas/admin/tenants
// @access  Private (Super Admin)
exports.getAdminTenants = async (req, res, next) => {
  try {
    const tenants = await Organization.find().populate('owner subscription').sort({ createdAt: -1 });

    const enrichedTenants = await Promise.all(
      tenants.map(async (t) => {
        const [branchCount, trainerCount, memberCount] = await Promise.all([
          Club.countDocuments({ organization: t._id }),
          Trainer.countDocuments({ organization: t._id }),
          User.countDocuments({ organization: t._id, role: 'Gym Member' }),
        ]);
        return {
          ...t.toObject(),
          liveStats: {
            branches: branchCount,
            trainers: trainerCount,
            members: memberCount,
          },
        };
      })
    );

    const activeSaaSTenants = tenants.filter(t => t.type === 'SaaS-Partner' && t.status === 'Active');
    const mrr = activeSaaSTenants.reduce((sum, t) => {
      const planCode = t.subscription?.planCode || 'starter';
      const monthly = planCode === 'enterprise' ? 24999 : planCode === 'professional' ? 11999 : 4999;
      return sum + monthly;
    }, 0);

    res.status(200).json({
      success: true,
      count: enrichedTenants.length,
      data: enrichedTenants,
      metrics: {
        totalTenants: enrichedTenants.length,
        activeTenants: activeSaaSTenants.length,
        mrr,
        arr: mrr * 12,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update Tenant Status (Approve, Suspend, Reactivate)
// @route   PUT /api/saas/admin/tenants/:id/status
// @access  Private (Super Admin)
exports.updateAdminTenantStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;
    if (!['Active', 'Pending-Approval', 'Suspended', 'Cancelled'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid tenant status.' });
    }

    const org = await Organization.findByIdAndUpdate(id, { status, ...(notes ? { notes } : {}) }, { new: true });
    if (!org) return res.status(404).json({ success: false, message: 'Tenant organization not found.' });

    res.status(200).json({
      success: true,
      message: `Tenant status updated to ${status}.`,
      data: org,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update Tenant Limits / Quotas
// @route   PUT /api/saas/admin/tenants/:id/plan
// @access  Private (Super Admin)
exports.updateAdminTenantPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { branchesLimit, trainersLimit, membersLimit } = req.body;
    const update = {};
    if (branchesLimit !== undefined) update.branchesLimit = Number(branchesLimit);
    if (trainersLimit !== undefined) update.trainersLimit = Number(trainersLimit);
    if (membersLimit !== undefined) update.membersLimit = Number(membersLimit);

    const org = await Organization.findByIdAndUpdate(id, update, { new: true });
    if (!org) return res.status(404).json({ success: false, message: 'Tenant organization not found.' });

    res.status(200).json({
      success: true,
      message: 'Tenant quotas updated successfully.',
      data: org,
    });
  } catch (err) {
    next(err);
  }
};

// ==========================================
// PRE-APPROVAL GYM OWNER ONBOARDING WORKFLOW
// ==========================================

// @desc    Submit Public Gym Owner Partnership Application
// @route   POST /api/saas/apply
// @access  Public
exports.applyGymOwner = async (req, res, next) => {
  try {
    const {
      ownerName,
      email,
      phone,
      gymName,
      gymAddress,
      city,
      state,
      country = 'India',
      branchCount = 1,
      expectedMembers = 100,
      businessDescription = '',
      partnershipType = 'QNOX Franchise Gym',
      businessType = 'Private Limited',
      businessAddress = '',
      gstNumber = '',
      password = '',
      documents = [],
      emailVerified = true,
      phoneVerified = true,
    } = req.body;

    const actualGymAddress = (gymAddress || businessAddress || gymName || '').trim();

    if (!ownerName || !email || !phone || !gymName || !actualGymAddress || !city || !state) {
      return res.status(400).json({
        success: false,
        message: 'Owner name, email, phone, gym name, facility address, city, and state are required.',
      });
    }

    // Verify active DB connection
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState !== 1) {
      const { connectDB } = require('../config/db');
      await connectDB();
      if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({
          success: false,
          message: 'Database connection is temporarily unavailable. Please retry in a few seconds.',
        });
      }
    }

    // Check if user already exists with an active organization
    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      const existingOrg = await Organization.findOne({ owner: existingUser._id });
      if (existingOrg && existingOrg.status === 'Active' && existingOrg.onboardingStage === 'ACTIVE_COMPLETED') {
        return res.status(400).json({
          success: false,
          message: 'An active gym organization is already operating under this email. Please sign in to your dashboard.',
        });
      }
    }

    // Open Territory Policy: Any gym owner can register regardless of location
    const effectiveConflict = false;
    const initialStatus = 'PENDING_APPROVAL';

    // Format documents gracefully to support any structure
    const formattedDocs = (Array.isArray(documents) ? documents : []).map((doc) => ({
      docType: doc.docType || doc.type || doc.name || doc.title || 'Business Registration',
      name: doc.name || doc.title || doc.docType || 'Verification Document',
      title: doc.title || doc.name || 'Verification Document',
      type: doc.type || doc.docType || 'BUSINESS_REGISTRATION',
      url: doc.url || '',
      uploadedAt: doc.uploadedAt || new Date(),
    }));

    // Create or Update existing application for this email
    let application = await GymOwnerApplication.findOne({
      email: email.toLowerCase().trim(),
    });

    if (application) {
      if (application.status === 'REGISTERED') {
        return res.status(400).json({
          success: false,
          message: 'An active gym account is already registered for this email. Please sign in to your dashboard.',
        });
      }
      application.ownerName = ownerName.trim();
      application.phone = phone.trim();
      application.gymName = gymName.trim();
      application.gymAddress = actualGymAddress;
      application.city = city.trim();
      application.state = state.trim();
      application.country = country.trim();
      application.partnershipType = partnershipType;
      application.hasTerritoryConflict = effectiveConflict;
      application.conflictingBranch = null;
      application.conflictingBranchName = '';
      application.conflictDistanceKm = null;
      application.branchCount = Math.max(1, Number(branchCount) || 1);
      application.expectedMembers = Math.max(1, Number(expectedMembers) || 100);
      application.businessDescription = (businessDescription || '').trim();
      application.businessType = businessType || 'Private Limited';
      application.businessAddress = (businessAddress || actualGymAddress).trim();
      application.gstNumber = (gstNumber || '').trim();
      if (password && typeof password === 'string' && password.trim()) {
        application.password = await bcrypt.hash(password, 10);
      }
      application.documents = formattedDocs;
      application.emailVerified = Boolean(emailVerified);
      application.phoneVerified = Boolean(phoneVerified);
      application.status = initialStatus;
      await application.save();
    } else {
      const currentYear = new Date().getFullYear();
      let formattedSeq = '000001';
      try {
        const counter = await Counter.findOneAndUpdate(
          { _id: `gym_app_${currentYear}` },
          { $inc: { seq: 1 } },
          { new: true, upsert: true, setDefaultsOnInsert: true }
        );
        const seq = counter && typeof counter.seq === 'number' ? counter.seq : (Date.now() % 1000000);
        formattedSeq = String(seq).padStart(6, '0');
      } catch (cErr) {
        formattedSeq = String(Date.now() % 1000000).padStart(6, '0');
      }

      let applicationId = `QNOX-APP-${currentYear}-${formattedSeq}`;
      const existingId = await GymOwnerApplication.findOne({ applicationId });
      if (existingId) {
        applicationId = `QNOX-APP-${currentYear}-${formattedSeq}-${Math.floor(1000 + Math.random() * 9000)}`;
      }

      application = await GymOwnerApplication.create({
        applicationId,
        ownerName: ownerName.trim(),
        email: email.toLowerCase().trim(),
        phone: phone.trim(),
        gymName: gymName.trim(),
        gymAddress: actualGymAddress,
        city: city.trim(),
        state: state.trim(),
        country: country.trim(),
        partnershipType,
        hasTerritoryConflict: effectiveConflict,
        conflictingBranch: null,
        conflictingBranchName: '',
        conflictDistanceKm: null,
        branchCount: Math.max(1, Number(branchCount) || 1),
        expectedMembers: Math.max(1, Number(expectedMembers) || 100),
        businessDescription: (businessDescription || '').trim(),
        businessType: businessType || 'Private Limited',
        businessAddress: (businessAddress || actualGymAddress).trim(),
        gstNumber: (gstNumber || '').trim(),
        password: password && typeof password === 'string' && password.trim() ? await bcrypt.hash(password, 10) : undefined,
        documents: formattedDocs,
        emailVerified: Boolean(emailVerified),
        phoneVerified: Boolean(phoneVerified),
        status: initialStatus,
      });
    }

    // Send confirmation email (failsafe)
    try {
      await emailService.sendGymOwnerApplicationSubmittedEmail({ application });
    } catch (mailErr) {
      console.warn('[Application Submitted Email Notice]:', mailErr.message);
    }

    const responseMessage = 'Partnership application submitted successfully. Our executive board will review your credentials and issue a private invitation link.';

    res.status(201).json({
      success: true,
      message: responseMessage,
      hasTerritoryConflict: effectiveConflict,
      data: {
        applicationId: application.applicationId,
        ownerName: application.ownerName,
        gymName: application.gymName,
        email: application.email,
        partnershipType: application.partnershipType,
        status: application.status,
        hasTerritoryConflict: application.hasTerritoryConflict,
        conflictingBranchName: application.conflictingBranchName,
        conflictDistanceKm: application.conflictDistanceKm,
        createdAt: application.createdAt,
      },
    });
  } catch (err) {
    console.error('[applyGymOwner Error]:', err);
    const isClientError = err.name === 'ValidationError' || err.code === 11000 || err.name === 'CastError';
    const status = isClientError ? 400 : 500;
    const message = err.code === 11000
      ? 'An application with these details is already registered.'
      : (err.message || 'Failed to submit application');
    res.status(status).json({
      success: false,
      message,
    });
  }
};

// @desc    Get All Gym Owner Applications (Super Admin)
// @route   GET /api/saas/admin/applications
// @access  Private (Super Admin)
exports.getAdminGymOwnerApplications = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    let query = {};

    if (status && status !== 'All') {
      query.status = status;
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [
        { applicationId: regex },
        { ownerName: regex },
        { email: regex },
        { gymName: regex },
        { phone: regex },
        { city: regex },
      ];
    }

    const applications = await GymOwnerApplication.find(query)
      .sort({ createdAt: -1 })
      .populate('reviewedBy', 'name email');

    const counts = {
      total: await GymOwnerApplication.countDocuments(),
      pending: await GymOwnerApplication.countDocuments({ status: 'PENDING_APPROVAL' }),
      conflicts: await GymOwnerApplication.countDocuments({ $or: [{ status: 'TERRITORY_CONFLICT' }, { hasTerritoryConflict: true }] }),
      approved: await GymOwnerApplication.countDocuments({ status: 'APPROVED' }),
      rejected: await GymOwnerApplication.countDocuments({ status: 'REJECTED' }),
      registered: await GymOwnerApplication.countDocuments({ status: 'REGISTERED' }),
    };

    res.status(200).json({
      success: true,
      count: applications.length,
      counts,
      data: applications,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Gym Owner Application Details by ID (Super Admin)
// @route   GET /api/saas/admin/applications/:id
// @access  Private (Super Admin)
exports.getAdminGymOwnerApplicationById = async (req, res, next) => {
  try {
    const application = await GymOwnerApplication.findById(req.params.id)
      .populate('reviewedBy', 'name email')
      .populate('registeredUser', 'name email')
      .populate('registeredOrganization', 'name status');

    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    res.status(200).json({ success: true, data: application });
  } catch (err) {
    next(err);
  }
};

// @desc    Approve Gym Owner Application & Issue Secure Invitation Token (with Territory Protection & Exceptional Override)
// @route   PUT /api/saas/admin/applications/:id/approve
// @access  Private (Super Admin)
exports.approveGymOwnerApplication = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      adminNotes,
      exceptionalApproval = false,
      exceptionalApprovalJustification = '',
    } = req.body;

    const application = await GymOwnerApplication.findById(id);
    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    // Open Territory Policy: No distance/radius restriction on gym owner approval
    if (adminNotes) {
      application.adminNotes = adminNotes.trim();
    }

    // Generate random 32-byte secure invitation token
    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days expiration

    application.status = 'APPROVED';
    application.invitationToken = hashedToken;
    application.invitationExpiresAt = expiresAt;
    application.invitationUsed = false;
    if (adminNotes) application.adminNotes = adminNotes.trim();
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    await application.save();

    // Construct invitation link targeting standalone Owner Portal if configured, else main frontend URL
    const isDeployedEnv = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER) || Boolean(process.env.VERCEL);
    const defaultAppUrl = isDeployedEnv ? 'https://qnox.vercel.app' : 'http://localhost:3000';
    const ownerAppUrl = (process.env.OWNER_APP_URL || process.env.CLIENT_URL || process.env.FRONTEND_URL || defaultAppUrl).replace(/\/+$/, '');
    const invitationUrl = `${ownerAppUrl}/onboard?token=${rawToken}`;

    // Send Approval Email
    try {
      await emailService.sendGymOwnerApplicationApprovedEmail({
        application,
        invitationUrl,
        expiresAt,
      });
    } catch (mailErr) {
      console.warn('[Approval Email Notice]:', mailErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Application ${application.applicationId} approved. Invitation dispatched to ${application.email}.`,
      data: {
        applicationId: application.applicationId,
        status: application.status,
        exceptionalApproval: application.exceptionalApproval,
        expiresAt,
        invitationUrl,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Reject Gym Owner Application
// @route   PUT /api/saas/admin/applications/:id/reject
// @access  Private (Super Admin)
exports.rejectGymOwnerApplication = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rejectionReason, adminNotes } = req.body;

    if (!rejectionReason || !rejectionReason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A rejection reason is required for professional compliance.',
      });
    }

    const application = await GymOwnerApplication.findById(id);
    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    application.status = 'REJECTED';
    application.rejectionReason = rejectionReason.trim();
    if (adminNotes) application.adminNotes = adminNotes.trim();
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    application.invitationToken = undefined;
    application.invitationExpiresAt = undefined;
    await application.save();

    // Send Rejection Notice Email
    try {
      await emailService.sendGymOwnerApplicationRejectedEmail({
        application,
        rejectionReason: application.rejectionReason,
      });
    } catch (mailErr) {
      console.warn('[Rejection Email Notice]:', mailErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Application ${application.applicationId} rejected. Notification dispatched.`,
      data: application,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Verify Invitation Token & Fetch Pre-Approved Application Details
// @route   GET /api/saas/verify-invitation/:token
// @access  Public
exports.verifyInvitationToken = async (req, res, next) => {
  try {
    const { token } = req.params;
    if (!token) {
      return res.status(400).json({ success: false, message: 'Invitation token is missing.' });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const application = await GymOwnerApplication.findOne({
      invitationToken: hashedToken,
    });

    if (!application) {
      return res.status(400).json({
        success: false,
        message: 'Invalid invitation link. Please request a valid invitation or contact support.',
      });
    }

    if (application.status !== 'APPROVED') {
      return res.status(400).json({
        success: false,
        message: `This application is in ${application.status} status. Registration not permitted.`,
      });
    }

    if (application.invitationUsed) {
      return res.status(400).json({
        success: false,
        message: 'This invitation link has already been used to register an account. Please sign in.',
      });
    }

    if (application.invitationExpiresAt && application.invitationExpiresAt < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'This invitation link has expired. Please contact Super Admin for a fresh invitation.',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        applicationId: application.applicationId,
        ownerName: application.ownerName,
        email: application.email,
        phone: application.phone,
        gymName: application.gymName,
        gymAddress: application.gymAddress,
        city: application.city,
        state: application.state,
        country: application.country,
        branchCount: application.branchCount,
        expectedMembers: application.expectedMembers,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Complete Registration for Approved Gym Owner
// @route   POST /api/saas/register-approved
// @access  Public
exports.registerApprovedGymOwner = async (req, res, next) => {
  try {
    const { token, password, confirmPassword } = req.body;

    if (!token || !password) {
      return res.status(400).json({ success: false, message: 'Invitation token and password are required.' });
    }

    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Passwords do not match.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const application = await GymOwnerApplication.findOne({ invitationToken: hashedToken });

    if (!application) {
      return res.status(400).json({ success: false, message: 'Invalid invitation link.' });
    }

    if (application.status !== 'APPROVED') {
      return res.status(400).json({ success: false, message: 'This application is not approved.' });
    }

    if (application.invitationUsed) {
      return res.status(400).json({ success: false, message: 'This invitation has already been used.' });
    }

    if (application.invitationExpiresAt && application.invitationExpiresAt < new Date()) {
      return res.status(400).json({ success: false, message: 'This invitation link has expired.' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: application.email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email is already registered. Please sign in.',
      });
    }

    // Slug for organization
    const slug = (application.gymName || 'gym')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 30) + '-' + Math.random().toString(36).substring(2, 6);

    // Create Organization in 'Pending-Payment' state
    const organization = await Organization.create({
      name: application.gymName,
      slug,
      type: 'SaaS-Partner',
      status: 'Pending-Payment',
      subscriptionStatus: 'PENDING_PAYMENT',
      onboardingStage: 'PAYMENT_PENDING',
      businessType: application.businessType || 'Private Limited',
      businessAddress: application.businessAddress || application.gymAddress,
      gstNumber: application.gstNumber || '',
      businessDocuments: application.documents || [],
      contactEmail: application.email,
      phone: application.phone,
      address: application.gymAddress,
      city: application.city,
      state: application.state,
      branchesLimit: Math.max(1, application.branchCount || 1),
      trainersLimit: 5,
      membersLimit: Math.max(100, application.expectedMembers || 100),
    });

    // Create User (role: Gym Owner)
    const user = await User.create({
      name: application.ownerName,
      email: application.email,
      phone: application.phone,
      password,
      role: 'Gym Owner',
      organization: organization._id,
    });

    organization.owner = user._id;
    organization.ownerName = user.name;
    organization.ownerEmail = user.email;
    await organization.save();

    // Auto-create initial visitor website record in DRAFT state (never auto-published)
    const initialSubdomain = await ensureCleanSubdomain(application.gymName);
    const autoCreatedBranch = await Club.create({
      name: application.gymName.trim(),
      displayName: application.gymName.trim(),
      slug: initialSubdomain,
      subdomain: initialSubdomain,
      websiteUrl: `https://${initialSubdomain}.qnox.com`,
      websiteTemplate: 'luxury-obsidian',
      websiteCreatedAt: new Date(),
      organization: organization._id,
      gymOwnerId: user._id,
      address: application.gymAddress || `${application.city}, ${application.state}`,
      city: application.city || '',
      state: application.state || '',
      location: [application.city, application.state].filter(Boolean).join(', ') || 'Location Pending',
      phone: application.phone || '',
      email: application.email || '',
      tagline: `${application.gymName.trim()} - Luxury Performance Sanctuary`,
      description: application.businessDescription?.trim() || `${application.gymName.trim()} premier training and wellness destination.`,
      heroImage: 'https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=1600&q=80',
      gymType: 'SaaS-Partner',
      isCompanyOwned: false,
      isTerritoryProtected: false,
      verificationStatus: 'DRAFT',
      operationalStatus: 'INACTIVE',
      publicationStatus: 'DRAFT',
      isActive: false,
    });

    // Mark application as REGISTERED
    application.status = 'REGISTERED';
    application.invitationUsed = true;
    application.invitationUsedAt = new Date();
    application.registeredUser = user._id;
    application.registeredOrganization = organization._id;
    await application.save();

    // Generate JWT token
    const jwtToken = jwt.sign(
      { id: user._id, role: user.role, organization: organization._id },
      process.env.JWT_SECRET || 'qnox_luxury_jwt_secret_key_2026',
      { expiresIn: process.env.JWT_EXPIRE || '30d' }
    );

    res.status(201).json({
      success: true,
      message: 'Account & draft visitor website provisioned successfully. Please select your SaaS subscription plan to activate your dashboard.',
      data: {
        token: jwtToken,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          organization: organization._id,
        },
        organization,
        website: {
          gymId: autoCreatedBranch._id,
          slug: autoCreatedBranch.slug,
          subdomain: autoCreatedBranch.subdomain,
          websiteUrl: autoCreatedBranch.websiteUrl,
          websiteTemplate: autoCreatedBranch.websiteTemplate,
          publicationStatus: autoCreatedBranch.publicationStatus,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Initiate SaaS Checkout & Generate Server-Authoritative Razorpay Order
// @route   POST /api/saas/initiate-checkout
// @access  Private (Gym Owner)
exports.initiateSaaSCheckout = async (req, res, next) => {
  try {
    const { planCode, billingCycle = 'monthly', actionType, idempotencyKey } = req.body;
    const orgId = req.user.organization || req.tenantOrgId;

    if (!orgId) {
      return res.status(400).json({ success: false, message: 'Tenant organization not found in session.' });
    }

    const orderData = await createSaaSOrder({
      organizationId: orgId,
      userId: req.user._id,
      planCode: planCode || 'starter',
      billingCycle,
      actionType: actionType || 'Activation',
      idempotencyKey,
    });

    res.status(200).json({
      success: true,
      data: orderData,
    });
  } catch (err) {
    console.error(`[SaaS Razorpay] Order creation failure: org=${req.user?.organization || 'n/a'}, plan=${req.body?.planCode || 'n/a'}, error=${err.message}`);
    res.status(400).json({ success: false, message: err.message });
  }
};

// =========================================================================
// Super Admin Territory Protection & Geofencing Management
// =========================================================================

// @desc    Get Territory Protection Management Data (Super Admin)
// @route   GET /api/saas/admin/territories
// @access  Private (Super Admin)
exports.getAdminTerritories = async (req, res, next) => {
  try {
    const branches = await Club.find({
      $or: [{ gymType: 'Company-Owned' }, { isCompanyOwned: true }],
    }).sort({ name: 1 });

    const applications = await GymOwnerApplication.find()
      .populate('conflictingBranch', 'name location protectionRadiusKm')
      .sort({ createdAt: -1 });

    const conflicts = applications.filter(
      (app) => app.hasTerritoryConflict || app.status === 'TERRITORY_CONFLICT'
    );

    res.status(200).json({
      success: true,
      data: {
        branches,
        applications,
        conflicts,
        stats: {
          totalBranches: branches.length,
          protectedBranches: branches.filter((b) => b.isTerritoryProtected !== false).length,
          totalConflicts: conflicts.length,
          pendingReviewCount: conflicts.filter((c) => c.status === 'TERRITORY_CONFLICT').length,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update Branch Territory Protection Radius (Super Admin)
// @route   PUT /api/saas/admin/territories/branch/:id
// @access  Private (Super Admin)
exports.updateBranchTerritory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { protectionRadiusKm, isTerritoryProtected } = req.body;

    const branch = await Club.findById(id);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found.' });
    }

    const previousRadius = branch.protectionRadiusKm || 5;

    if (protectionRadiusKm !== undefined) {
      branch.protectionRadiusKm = Math.max(0.5, Math.min(50, Number(protectionRadiusKm)));
    }
    if (isTerritoryProtected !== undefined) {
      branch.isTerritoryProtected = Boolean(isTerritoryProtected);
    }

    await branch.save();

    // Create Audit Log
    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Super Admin',
        action: 'TERRITORY_CONFIG_UPDATE',
        details: `Updated territory protection for company-owned branch "${branch.name}": Protected Radius ${previousRadius} KM -> ${branch.protectionRadiusKm} KM, Protection: ${branch.isTerritoryProtected ? 'Active' : 'Disabled'}`,
        previousValue: { radius: previousRadius },
        newValue: {
          radius: branch.protectionRadiusKm,
          isTerritoryProtected: branch.isTerritoryProtected,
        },
      });
    } catch (logErr) {
      console.warn('[AuditLog territory config notice]:', logErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Territory protection updated for branch "${branch.name}". Protected radius is now ${branch.protectionRadiusKm} KM.`,
      data: branch,
    });
  } catch (err) {
    next(err);
  }
};

// =========================================================================
// Gym Owner Onboarding Workflow & Final Branch Verification (Gateway 2)
// =========================================================================

// @desc    Request Additional Information for Application (Gateway 1)
// @route   PUT /api/saas/admin/applications/:id/request-info
// @access  Private (Super Admin)
exports.requestAdditionalInfoApplication = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { message, requestedDocuments } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A detailed message explaining what information or documents are required is mandatory.',
      });
    }

    const application = await GymOwnerApplication.findById(id);
    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    const prevStatus = application.status;
    application.status = 'ADDITIONAL_INFORMATION_REQUIRED';
    application.additionalInfoRequested = {
      requested: true,
      message: message.trim(),
      requestedDocuments: Array.isArray(requestedDocuments) ? requestedDocuments : [],
      requestedAt: new Date(),
    };

    if (!application.history) application.history = [];
    application.history.push({
      status: 'ADDITIONAL_INFORMATION_REQUIRED',
      changedAt: new Date(),
      changedBy: req.user._id,
      notes: message.trim(),
    });

    await application.save();

    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Super Admin',
        action: 'APPLICATION_INFO_REQUESTED',
        details: `Requested additional information for application ${application.applicationId} (${application.gymName}): ${message.trim()}`,
        previousValue: { status: prevStatus },
        newValue: { status: application.status, message: message.trim() },
      });
    } catch (logErr) {
      console.warn('[AuditLog info request warning]:', logErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Additional information requested from ${application.ownerName} (${application.email}).`,
      data: application,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Submit Initial Gym Branch for Verification (Post-Payment Setup)
// @route   POST /api/saas/branches/submit-initial
// @access  Private (Gym Owner)
exports.submitInitialGymBranch = async (req, res, next) => {
  try {
    const orgId = req.user.organization || req.tenantOrgId;
    if (!orgId) {
      return res.status(400).json({ success: false, message: 'Tenant organization not found in session.' });
    }

    const org = await Organization.findById(orgId);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization record not found.' });
    }

    // Check subscription status
    if (org.subscriptionStatus !== 'ACTIVE' && org.status !== 'Active') {
      return res.status(403).json({
        success: false,
        message: 'Active SaaS subscription required before submitting gym branch details.',
      });
    }

    const {
      name,
      displayName,
      tagline,
      description,
      logo,
      address,
      city,
      state,
      postalCode,
      phone,
      email,
      openingHours,
      amenities,
      features,
      heroImage,
      gallery,
      locationDocuments,
    } = req.body;

    if (!name || !address || !city || !state) {
      return res.status(400).json({
        success: false,
        message: 'Gym name, address, city, and state are mandatory fields.',
      });
    }

    // Reuse existing auto-created DRAFT branch if this is the initial onboarding submission
    const existingDraftClub = await Club.findOne({
      organization: org._id,
      verificationStatus: 'DRAFT',
    }).sort({ createdAt: 1 });

    if (!existingDraftClub) {
      await enforceQuotaLimit(org._id, 'branch');
    }

    // Open Territory Policy: Any subscribed gym owner can commission branches at any location without KM restriction
    const hasConflict = false;

    const cleanSub = await ensureCleanSubdomain(name, existingDraftClub?._id || null);
    const slug = cleanSub;

    const initialVerificationStatus = 'PENDING_VERIFICATION';
    const clubPayload = {
      name: name.trim(),
      displayName: displayName ? displayName.trim() : name.trim(),
      slug,
      subdomain: cleanSub,
      websiteUrl: `https://${cleanSub}.qnox.com`,
      websiteTemplate: req.body.websiteTemplate || existingDraftClub?.websiteTemplate || 'luxury-obsidian',
      websiteCreatedAt: existingDraftClub?.websiteCreatedAt || new Date(),
      organization: org._id,
      gymOwnerId: org.owner || req.user._id,
      address: address.trim(),
      city: city.trim(),
      state: state.trim(),
      postalCode: (postalCode || '').trim(),
      location: `${city.trim()}, ${state.trim()}`,
      phone: (phone || org.phone || '').trim(),
      email: (email || org.contactEmail || '').trim(),
      logo: logo || existingDraftClub?.logo || '',
      tagline: tagline || `Sanctuary of ${name.trim()}`,
      description: description || `Premier athletic sanctuary branch of ${name.trim()}.`,
      heroImage: heroImage || existingDraftClub?.heroImage || 'https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=1600&q=80',
      gallery: Array.isArray(gallery) ? gallery : [],
      amenities: Array.isArray(amenities) ? amenities : ['Strength Equipment', 'Cardio Suite', 'Locker Rooms'],
      features: features || { pool: false, altitudeChamber: false, cryotherapy: false, spaAndRecovery: true, valet: false },
      openingHours: openingHours || { weekdays: '06:00 - 22:30', weekends: '07:30 - 20:00' },
      isCompanyOwned: false,
      isTerritoryProtected: false,
      gymType: 'SaaS-Partner',
      status: 'COMING SOON',
      operationalStatus: 'INACTIVE',
      publicationStatus: 'PENDING_VERIFICATION',
      isActive: false, // Activated only upon Super Admin Gateway 2 approval
      verificationStatus: initialVerificationStatus,
      locationDocuments: Array.isArray(locationDocuments) ? locationDocuments : [],
    };

    let club;
    if (existingDraftClub) {
      Object.assign(existingDraftClub, clubPayload);
      club = await existingDraftClub.save();
    } else {
      club = await Club.create(clubPayload);
    }

    // Update organization stage
    org.onboardingStage = 'GYM_VERIFICATION';
    await org.save();

    // Log in AuditLog
    try {
      await AuditLog.create({
        adminName: req.user.name || 'Gym Owner',
        action: 'BRANCH_SUBMITTED_FOR_VERIFICATION',
        details: `Gym branch "${club.name}" submitted for verification. Initial status: ${club.verificationStatus}.`,
        newValue: { clubId: club._id, status: club.verificationStatus },
      });
    } catch (logErr) {
      console.warn('[AuditLog branch submit warning]:', logErr.message);
    }

    const message = 'Gym branch submitted successfully for final verification. Super Admin will review your location documents and activate your sanctuary.';

    res.status(201).json({
      success: true,
      message,
      hasTerritoryConflict: hasConflict,
      data: {
        club,
        onboardingStage: org.onboardingStage,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get All Gym Verifications Queue (Super Admin Gateway 2)
// @route   GET /api/saas/admin/gym-verifications
// @access  Private (Super Admin)
exports.getAdminGymVerifications = async (req, res, next) => {
  try {
    const { status } = req.query;
    let query = {
      isCompanyOwned: { $ne: true },
    };

    if (status && status !== 'All') {
      query.verificationStatus = status;
    }

    const clubs = await Club.find(query)
      .populate('organization', 'name status onboardingStage subscriptionStatus contactEmail phone')
      .populate('verifiedBy', 'name email')
      .sort({ createdAt: -1 });

    const enrichedClubs = clubs.map((c) => ({
      ...c.toObject(),
      nearestCompanyBranch: null,
    }));

    const counts = {
      total: clubs.length,
      pending: clubs.filter((c) => c.verificationStatus === 'PENDING_VERIFICATION').length,
      territoryReview: clubs.filter((c) => c.verificationStatus === 'TERRITORY_REVIEW').length,
      changesRequested: clubs.filter((c) => c.verificationStatus === 'CHANGES_REQUESTED').length,
      approved: clubs.filter((c) => c.verificationStatus === 'APPROVED' || c.verificationStatus === 'ACTIVE').length,
      rejected: clubs.filter((c) => c.verificationStatus === 'REJECTED').length,
      suspended: clubs.filter((c) => c.operationalStatus === 'SUSPENDED').length,
    };

    res.status(200).json({
      success: true,
      counts,
      data: enrichedClubs,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Approve and Activate Gym Branch (Super Admin Gateway 2)
// @route   PUT /api/saas/admin/gym-verifications/:clubId/approve
// @access  Private (Super Admin)
exports.approveAndActivateGymBranch = async (req, res, next) => {
  try {
    const { clubId } = req.params;
    const { adminNotes, exceptionalApproval = false, exceptionalApprovalJustification = '' } = req.body;

    const club = await Club.findById(clubId).populate('organization');
    if (!club) {
      return res.status(404).json({ success: false, message: 'Gym branch not found.' });
    }

    club.verificationStatus = 'APPROVED';
    club.approvedBy = req.user._id;
    club.approvedAt = new Date();
    club.verifiedBy = req.user._id;
    club.verifiedAt = new Date();
    if (adminNotes) {
      club.rejectionReason = '';
      club.changeRequestNotes = '';
    }

    // Automatically provision Visitor Website & Subdomain upon Branch Approval (e.g. ironhouse.qnox.com)
    if (!club.subdomain) {
      club.subdomain = await ensureCleanSubdomain(club.name, club._id);
    }
    club.websiteUrl = club.websiteUrl || `https://${club.subdomain}.qnox.com`;
    club.websiteTemplate = club.websiteTemplate || 'luxury-obsidian';
    club.websiteCreatedAt = club.websiteCreatedAt || new Date();

    // Activate operational availability and compute readiness (set isActive BEFORE checking readiness!)
    club.operationalStatus = 'ACTIVE';
    club.status = 'OPEN';
    club.isActive = true;
    const readiness = await evaluatePublicationReadiness(club, club.organization);
    club.publicationStatus = readiness.canPublish ? 'READY_TO_PUBLISH' : 'DRAFT';

    await club.save();

    // Update Organization Onboarding Stage to ACTIVE_COMPLETED
    if (club.organization) {
      await Organization.findByIdAndUpdate(club.organization._id || club.organization, {
        onboardingStage: 'ACTIVE_COMPLETED',
        status: 'Active',
      });
    }

    // Create Audit Log
    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Super Admin',
        action: 'BRANCH_VERIFICATION_APPROVED',
        details: `Super Admin approved verification for branch "${club.name}". Exceptional override: ${exceptionalApproval ? 'Yes (' + exceptionalApprovalJustification + ')' : 'No'}.`,
        newValue: {
          clubId: club._id,
          verificationStatus: 'APPROVED',
          operationalStatus: club.operationalStatus,
          publicationStatus: club.publicationStatus,
        },
      });
    } catch (logErr) {
      console.warn('[AuditLog branch activate warning]:', logErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Gym branch "${club.name}" verification approved! Owner can now complete operational setup.`,
      data: club,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Reject Gym Branch Verification (Super Admin Gateway 2)
// @route   PUT /api/saas/admin/gym-verifications/:clubId/reject
// @access  Private (Super Admin)
exports.rejectGymBranch = async (req, res, next) => {
  try {
    const { clubId } = req.params;
    const { rejectionReason, adminNotes } = req.body;

    if (!rejectionReason || !rejectionReason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A rejection reason is required for compliance.',
      });
    }

    const club = await Club.findById(clubId).populate('organization');
    if (!club) {
      return res.status(404).json({ success: false, message: 'Gym branch not found.' });
    }

    club.verificationStatus = 'REJECTED';
    club.operationalStatus = 'INACTIVE';
    club.publicationStatus = 'DRAFT';
    club.status = 'MAINTENANCE';
    club.isActive = false;
    club.rejectionReason = rejectionReason.trim();
    await club.save();

    if (club.organization) {
      await Organization.findByIdAndUpdate(club.organization._id || club.organization, {
        onboardingStage: 'GYM_REJECTED',
      });
    }

    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Super Admin',
        action: 'BRANCH_VERIFICATION_REJECTED',
        details: `Rejected gym branch "${club.name}". Reason: ${rejectionReason.trim()}`,
        newValue: { clubId: club._id, verificationStatus: 'REJECTED', operationalStatus: 'INACTIVE' },
      });
    } catch (logErr) {
      console.warn('[AuditLog branch reject warning]:', logErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Gym branch "${club.name}" rejected.`,
      data: club,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Request Changes on Gym Branch Application (Super Admin)
// @route   PUT /api/saas/admin/gym-verifications/:clubId/request-changes
// @access  Private (Super Admin)
exports.requestChangesBranch = async (req, res, next) => {
  try {
    const { clubId } = req.params;
    const { changeRequestNotes } = req.body;

    if (!changeRequestNotes || !changeRequestNotes.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Details/notes on required corrections are required.',
      });
    }

    const club = await Club.findById(clubId).populate('organization');
    if (!club) {
      return res.status(404).json({ success: false, message: 'Gym branch not found.' });
    }

    club.verificationStatus = 'CHANGES_REQUESTED';
    club.changeRequestNotes = changeRequestNotes.trim();
    club.operationalStatus = 'INACTIVE';
    club.publicationStatus = 'DRAFT';
    club.status = 'MAINTENANCE';
    club.isActive = false;
    await club.save();

    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Super Admin',
        action: 'BRANCH_CHANGES_REQUESTED',
        details: `Requested changes for gym branch "${club.name}". Notes: ${changeRequestNotes.trim()}`,
        newValue: { clubId: club._id, verificationStatus: 'CHANGES_REQUESTED' },
      });
    } catch (logErr) {
      console.warn('[AuditLog branch changes warning]:', logErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Correction requested for "${club.name}". Gym owner has been notified to revise.`,
      data: club,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Suspend Gym Branch (Super Admin)
// @route   PUT /api/saas/admin/gym-verifications/:clubId/suspend
// @access  Private (Super Admin)
exports.suspendBranch = async (req, res, next) => {
  try {
    const { clubId } = req.params;
    const { suspensionReason } = req.body;

    if (!suspensionReason || !suspensionReason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A suspension reason is required for compliance audit.',
      });
    }

    const club = await Club.findById(clubId).populate('organization');
    if (!club) {
      return res.status(404).json({ success: false, message: 'Gym branch not found.' });
    }

    club.operationalStatus = 'SUSPENDED';
    club.publicationStatus = 'SUSPENDED';
    club.suspensionReason = suspensionReason.trim();
    club.suspendedAt = new Date();
    club.suspendedBy = req.user._id;
    club.status = 'MAINTENANCE';
    club.isActive = false;
    await club.save();

    try {
      await AuditLog.create({
        adminId: req.user._id,
        adminName: req.user.name || 'Super Admin',
        action: 'BRANCH_SUSPENDED',
        details: `Suspended gym branch "${club.name}". Reason: ${suspensionReason.trim()}`,
        newValue: { clubId: club._id, operationalStatus: 'SUSPENDED' },
      });
    } catch (logErr) {
      console.warn('[AuditLog branch suspend warning]:', logErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Branch "${club.name}" suspended. It is immediately unlisted from public access.`,
      data: club,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Real-Time Onboarding Status & Visual Progress Tracking
// @route   GET /api/saas/onboarding-status
// @access  Private (Gym Owner)
exports.getGymOwnerOnboardingStatus = async (req, res, next) => {
  try {
    const orgId = req.user.organization || req.tenantOrgId;
    if (!orgId) {
      return res.status(400).json({ success: false, message: 'No organization attached to session.' });
    }

    const org = await Organization.findById(orgId).populate('subscription');
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found.' });
    }

    const latestClub = await Club.findOne({ organization: org._id }).sort({ createdAt: -1 });

    const subscription = org.subscription || null;

    // Build standard 6-stage tracker
    // Stages: 1. Registration, 2. Admin Verification, 3. SaaS Subscription, 4. Branch Setup, 5. Territory Geofence Audit, 6. Live & Active
    const stage = org.onboardingStage || 'PAYMENT_PENDING';

    const stages = [
      {
        id: 1,
        key: 'REGISTRATION',
        title: 'Gym Owner Registration',
        description: 'Account profile and business credentials submitted.',
        status: 'COMPLETED',
      },
      {
        id: 2,
        key: 'ADMIN_VERIFICATION',
        title: 'Admin Verification (Gateway 1)',
        description: 'Super Admin credentials approval & invitation access granted.',
        status: 'COMPLETED',
      },
      {
        id: 3,
        key: 'SAAS_SUBSCRIPTION',
        title: 'SaaS Subscription & Payment',
        description: 'Choose tier (Starter, Pro, Enterprise) and verify payment.',
        status:
          org.subscriptionStatus === 'ACTIVE'
            ? 'COMPLETED'
            : stage === 'PAYMENT_PENDING'
            ? 'CURRENT'
            : 'PENDING',
      },
      {
        id: 4,
        key: 'BRANCH_SETUP',
        title: 'Initial Branch & Facility Setup',
        description: 'Facility address, GPS location, operating hours, and documents.',
        status: latestClub
          ? 'COMPLETED'
          : org.subscriptionStatus === 'ACTIVE'
          ? 'CURRENT'
          : 'PENDING',
      },
      {
        id: 5,
        key: 'TERRITORY_AUDIT',
        title: 'Location Coordinates Logged',
        description: 'GPS location recorded — open to all areas without distance limits.',
        status: !latestClub ? 'PENDING' : 'COMPLETED',
      },
      {
        id: 6,
        key: 'LIVE_ACTIVE',
        title: 'Final Activation (Gateway 2)',
        description: 'Super Admin facility review & full dashboard access.',
        status:
          latestClub && (latestClub.verificationStatus === 'ACTIVE' || org.onboardingStage === 'ACTIVE_COMPLETED')
            ? 'COMPLETED'
            : latestClub && latestClub.verificationStatus === 'REJECTED'
            ? 'FAILED'
            : latestClub
            ? 'CURRENT'
            : 'PENDING',
      },
    ];

    res.status(200).json({
      success: true,
      data: {
        organization: org,
        subscription,
        latestClub,
        onboardingStage: stage,
        stages,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Customize Gym Owner's Dedicated Visitor Website (Logo, Banner, Facilities, Contact Details)
// @route   PUT /api/saas/branches/:id/customize
// @access  Private (Gym Owner, Company Admin)
exports.customizeBranchWebsite = async (req, res, next) => {
  try {
    const { branch, org, orgId } = await resolveAuthorizedBranch(req.params.id, req, true);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found or unauthorized.' });
    }

    const {
      name,
      displayName,
      tagline,
      description,
      logo,
      heroImage,
      gallery,
      amenities,
      facilitiesBreakdown,
      features,
      openingHours,
      operatingDays,
      phone,
      email,
      address,
      city,
      state,
      mapsLink,
      websiteTheme,
      websiteTemplate,
      saveAsDraft = false,
    } = req.body;

    // Build sanitized update object (partial/incomplete allowed for drafts!)
    const draftUpdates = {};
    if (name !== undefined) draftUpdates.name = String(name).trim();
    if (displayName !== undefined) draftUpdates.displayName = String(displayName).trim();
    if (tagline !== undefined) draftUpdates.tagline = tagline;
    if (description !== undefined) draftUpdates.description = description;
    if (logo !== undefined) draftUpdates.logo = normalizeMediaUrl(logo, req);
    if (heroImage !== undefined) {
      const normalizedHero = normalizeMediaUrl(heroImage, req);
      draftUpdates.heroImage = normalizedHero;
      draftUpdates.media = { ...(branch.media || {}), heroImage: normalizedHero };
    }
    if (Array.isArray(gallery)) {
      const normalizedGallery = gallery.map((item) => normalizeMediaUrl(item, req));
      draftUpdates.gallery = normalizedGallery;
      draftUpdates.media = {
        ...(draftUpdates.media || branch.media || {}),
        interiorGallery: normalizedGallery,
      };
    }
    if (Array.isArray(amenities)) draftUpdates.amenities = amenities;
    if (facilitiesBreakdown) {
      draftUpdates.facilitiesBreakdown = {
        ...(branch.websiteDraft?.facilitiesBreakdown || branch.facilitiesBreakdown || {}),
        ...facilitiesBreakdown,
      };
    }
    if (features) {
      draftUpdates.features = {
        ...(branch.websiteDraft?.features || branch.features || {}),
        ...features,
      };
    }
    if (openingHours) draftUpdates.openingHours = openingHours;
    if (Array.isArray(operatingDays)) draftUpdates.operatingDays = operatingDays;
    if (phone !== undefined) draftUpdates.phone = phone;
    if (email !== undefined) draftUpdates.email = email;
    if (address !== undefined) draftUpdates.address = address;
    if (city !== undefined) draftUpdates.city = city;
    if (state !== undefined) draftUpdates.state = state;
    if (mapsLink !== undefined) draftUpdates.mapsLink = mapsLink;
    if (websiteTemplate) draftUpdates.websiteTemplate = websiteTemplate;
    if (websiteTheme) {
      draftUpdates.websiteTheme = {
        ...(branch.websiteDraft?.websiteTheme || (typeof branch.websiteTheme?.toObject === 'function' ? branch.websiteTheme.toObject() : branch.websiteTheme) || {}),
        ...websiteTheme,
      };
    }

    if (!branch.subdomain) {
      branch.subdomain = await ensureCleanSubdomain(branch.name, branch._id);
    }
    branch.websiteUrl = branch.websiteUrl || `https://${branch.subdomain}.qnox.com`;
    branch.websiteTemplate = websiteTemplate || branch.websiteTemplate || 'luxury-obsidian';
    branch.websiteCreatedAt = branch.websiteCreatedAt || new Date();
    branch.websiteDraftSavedAt = new Date();

    const currentlyPublished = branch.publicationStatus === 'PUBLISHED';

    if (saveAsDraft) {
      // Save into websiteDraft ONLY if already published so live site retains last published snapshot;
      // If not yet published, keep branch fields in sync too while never auto-publishing.
      branch.websiteDraft = {
        ...(branch.websiteDraft || {}),
        ...draftUpdates,
        savedAt: branch.websiteDraftSavedAt,
      };
      branch.markModified('websiteDraft');
      if (!currentlyPublished) {
        if (draftUpdates.displayName !== undefined) branch.displayName = draftUpdates.displayName;
        if (draftUpdates.tagline !== undefined && draftUpdates.tagline.trim()) branch.tagline = draftUpdates.tagline;
        if (draftUpdates.description !== undefined && draftUpdates.description.trim()) branch.description = draftUpdates.description;
        if (draftUpdates.logo !== undefined) branch.logo = draftUpdates.logo;
        if (draftUpdates.heroImage !== undefined && draftUpdates.heroImage.trim()) branch.heroImage = draftUpdates.heroImage;
        if (draftUpdates.media) branch.media = draftUpdates.media;
        if (draftUpdates.gallery) branch.gallery = draftUpdates.gallery;
        if (draftUpdates.amenities) branch.amenities = draftUpdates.amenities;
        if (draftUpdates.facilitiesBreakdown) branch.facilitiesBreakdown = draftUpdates.facilitiesBreakdown;
        if (draftUpdates.features) branch.features = draftUpdates.features;
        if (draftUpdates.openingHours) branch.openingHours = draftUpdates.openingHours;
        if (draftUpdates.operatingDays) branch.operatingDays = draftUpdates.operatingDays;
        if (draftUpdates.phone !== undefined) branch.phone = draftUpdates.phone;
        if (draftUpdates.email !== undefined) branch.email = draftUpdates.email;
        if (draftUpdates.address !== undefined && draftUpdates.address.trim()) branch.address = draftUpdates.address;
        if (draftUpdates.city !== undefined) branch.city = draftUpdates.city;
        if (draftUpdates.state !== undefined) branch.state = draftUpdates.state;
        if (draftUpdates.mapsLink !== undefined) branch.mapsLink = draftUpdates.mapsLink;
        if (draftUpdates.websiteTheme) branch.websiteTheme = draftUpdates.websiteTheme;
      }
    } else {
      // Explicit Save Changes: apply to working branch fields and clear pending draft
      if (draftUpdates.name) branch.name = draftUpdates.name;
      if (draftUpdates.displayName !== undefined) branch.displayName = draftUpdates.displayName;
      if (draftUpdates.tagline !== undefined) branch.tagline = draftUpdates.tagline;
      if (draftUpdates.description !== undefined) branch.description = draftUpdates.description;
      if (draftUpdates.logo !== undefined) branch.logo = draftUpdates.logo;
      if (draftUpdates.heroImage !== undefined) branch.heroImage = draftUpdates.heroImage;
      if (draftUpdates.media) branch.media = draftUpdates.media;
      if (draftUpdates.gallery) branch.gallery = draftUpdates.gallery;
      if (draftUpdates.amenities) branch.amenities = draftUpdates.amenities;
      if (draftUpdates.facilitiesBreakdown) branch.facilitiesBreakdown = draftUpdates.facilitiesBreakdown;
      if (draftUpdates.features) branch.features = draftUpdates.features;
      if (draftUpdates.openingHours) branch.openingHours = draftUpdates.openingHours;
      if (draftUpdates.operatingDays) branch.operatingDays = draftUpdates.operatingDays;
      if (draftUpdates.phone !== undefined) branch.phone = draftUpdates.phone;
      if (draftUpdates.email !== undefined) branch.email = draftUpdates.email;
      if (draftUpdates.address !== undefined) branch.address = draftUpdates.address;
      if (draftUpdates.city !== undefined) branch.city = draftUpdates.city;
      if (draftUpdates.state !== undefined) branch.state = draftUpdates.state;
      if (draftUpdates.mapsLink !== undefined) branch.mapsLink = draftUpdates.mapsLink;
      if (draftUpdates.websiteTheme) branch.websiteTheme = draftUpdates.websiteTheme;
      branch.websiteDraft = null;

      if (currentlyPublished) {
        const postSaveReadiness = await evaluatePublicationReadiness(branch, org);
        if (postSaveReadiness.canPublish) {
          branch.publishedWebsiteSnapshot = pickWebsiteFields(branch);
        } else {
          branch.publicationStatus = computeEffectivePublicationStatus(branch, postSaveReadiness);
        }
      }
    }

    const readiness = await evaluatePublicationReadiness(branch, org);
    const effectivePubStatus = computeEffectivePublicationStatus(branch, readiness);
    if (!currentlyPublished) {
      branch.publicationStatus = effectivePubStatus;
    }

    await branch.save();
    const branchObj = branch.toObject();
    branchObj.publicationStatus = effectivePubStatus;
    branchObj.effectiveWebsite = mergeWebsiteDraft(branch);
    branchObj.hasUnpublishedDraft = Boolean(
      branch.websiteDraft &&
        branch.websiteDraftSavedAt &&
        (!branch.publishedAt || new Date(branch.websiteDraftSavedAt) > new Date(branch.publishedAt))
    );
    branchObj.previewToken = signWebsitePreviewToken(branch._id, orgId);
    branchObj.liveStatus = computeLiveStatus(branch);
    branchObj.readiness = readiness;

    res.status(200).json({
      success: true,
      message: saveAsDraft
        ? 'Website draft saved safely. Live site remains unchanged until published.'
        : 'Visitor website customization saved & publication checks refreshed!',
      data: branchObj,
    });
  } catch (err) {
    next(err);
  }
};

// ==========================================
// TENANT MEMBERSHIP PLANS MANAGEMENT
// ==========================================

// @desc    Get Gym Owner's Custom Membership Plans
// @route   GET /api/saas/my-plans
// @access  Private (Gym Owner, Company Admin)
exports.getMyTenantPlans = async (req, res, next) => {
  try {
    let orgId = req.tenantOrgId || req.user.organization;
    if (req.isSuperAdmin && req.query.branchId && mongoose.Types.ObjectId.isValid(req.query.branchId)) {
      const targetBranch = await Club.findById(req.query.branchId).select('organization').lean();
      if (targetBranch?.organization) orgId = targetBranch.organization;
    }
    const plans = await MembershipPlan.find({ organization: orgId }).sort({ createdAt: 1 });
    res.status(200).json({
      success: true,
      count: plans.length,
      data: plans,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Create Custom Membership Plan for Gym Owner's Visitor Website
// @route   POST /api/saas/plans
// @access  Private (Gym Owner, Company Admin)
exports.createTenantPlan = async (req, res, next) => {
  try {
    let orgId = req.tenantOrgId || req.user.organization;
    const {
      name,
      subtitle,
      description,
      monthlyPrice,
      quarterlyPrice,
      halfYearlyPrice,
      yearlyPrice,
      benefits,
      tag,
      image,
      isPopular,
      branch,
    } = req.body;

    const cleanName = String(name || '').trim();
    const monthly = Number(monthlyPrice);
    if (!cleanName) {
      return res.status(400).json({
        success: false,
        message: 'Plan name is required.',
      });
    }
    if (!Number.isFinite(monthly) || monthly <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Monthly price must be greater than 0.',
      });
    }

    let resolvedBranchId;
    if (branch) {
      const { branch: authBranch, orgId: branchOrgId } = await resolveAuthorizedBranch(branch, req);
      if (!authBranch) {
        return res.status(404).json({
          success: false,
          message: 'Selected gym branch not found or unauthorized.',
        });
      }
      resolvedBranchId = authBranch._id;
      if (branchOrgId) orgId = branchOrgId;
    }

    if (!orgId) {
      return res.status(403).json({
        success: false,
        message: 'No gym organization found for your account.',
      });
    }

    const qNum = Number(quarterlyPrice);
    const hNum = Number(halfYearlyPrice);
    const yNum = Number(yearlyPrice);
    const quarterly = Number.isFinite(qNum) && qNum > 0 ? qNum : Math.round(monthly * 2.75);
    const halfYearly = Number.isFinite(hNum) && hNum > 0 ? hNum : Math.round(monthly * 5.2);
    const yearly = Number.isFinite(yNum) && yNum > 0 ? yNum : Math.round(monthly * 9.5);
    const cleanOrgSuffix = String(orgId).slice(-5).toUpperCase();
    const codeSlug = cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '_').replace(/^_+|_+$/g, '').slice(0, 14) || 'PLAN';
    const uniqueHex = crypto.randomBytes(3).toString('hex').toUpperCase();
    const code = `ORG_${cleanOrgSuffix}_${codeSlug}_${uniqueHex}`;

    const cleanBenefits = Array.isArray(benefits)
      ? benefits.map((b) => String(b || '').trim()).filter(Boolean)
      : [];

    const plan = await MembershipPlan.create({
      name: cleanName,
      code,
      subtitle: String(subtitle || '').trim() || `${cleanName} Gym Residency`,
      description: String(description || '').trim() || `Full access membership under ${cleanName}.`,
      pricing: { monthly, quarterly, halfYearly, yearly },
      benefits:
        cleanBenefits.length > 0
          ? cleanBenefits
          : ['Full Strength & Cardio Floor Access', 'Locker & Shower Suite', 'Biometric QR Check-in'],
      tag: typeof tag === 'string' ? tag.trim() : '',
      image: typeof image === 'string' ? normalizeMediaUrl(image.trim(), req) : '',
      isPopular: Boolean(isPopular),
      organization: orgId,
      branch: resolvedBranchId || undefined,
      isActive: true,
    });

    res.status(201).json({
      success: true,
      message: `Membership plan "${plan.name}" created.`,
      data: plan,
    });
  } catch (err) {
    if (err.name === 'ValidationError' || err.name === 'CastError' || err.code === 11000) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Invalid membership plan details.',
      });
    }
    next(err);
  }
};

// @desc    Update Gym Owner's Custom Membership Plan
// @route   PUT /api/saas/plans/:id
// @access  Private (Gym Owner, Company Admin)
exports.updateTenantPlan = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const plan = req.isSuperAdmin
      ? await MembershipPlan.findById(req.params.id)
      : await MembershipPlan.findOne({ _id: req.params.id, organization: orgId });
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Plan not found or unauthorized.' });
    }

    const {
      name,
      subtitle,
      description,
      monthlyPrice,
      quarterlyPrice,
      halfYearlyPrice,
      yearlyPrice,
      benefits,
      tag,
      image,
      isPopular,
      isActive,
      branch,
    } = req.body;

    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (!trimmedName) {
        return res.status(400).json({ success: false, message: 'Plan name cannot be empty.' });
      }
      plan.name = trimmedName;
    }
    if (subtitle !== undefined) {
      plan.subtitle = String(subtitle).trim() || `${plan.name} Gym Residency`;
    }
    if (description !== undefined) {
      plan.description = String(description).trim() || `Full access membership under ${plan.name}.`;
    }
    if (tag !== undefined) plan.tag = typeof tag === 'string' ? tag.trim() : '';
    if (image !== undefined) plan.image = typeof image === 'string' ? normalizeMediaUrl(image.trim(), req) : '';
    if (isPopular !== undefined) plan.isPopular = Boolean(isPopular);
    if (isActive !== undefined) plan.isActive = Boolean(isActive);
    if (Array.isArray(benefits)) {
      const cleanBenefits = benefits.map((b) => String(b || '').trim()).filter(Boolean);
      plan.benefits = cleanBenefits.length > 0 ? cleanBenefits : plan.benefits;
    }
    if (branch !== undefined) {
      if (!branch) {
        plan.branch = undefined;
      } else {
        const { branch: authBranch } = await resolveAuthorizedBranch(branch, req);
        if (!authBranch) {
          return res.status(404).json({ success: false, message: 'Selected branch not found or unauthorized.' });
        }
        plan.branch = authBranch._id;
      }
    }
    if (monthlyPrice !== undefined || quarterlyPrice !== undefined || halfYearlyPrice !== undefined || yearlyPrice !== undefined) {
      const mVal = Number(monthlyPrice ?? plan.pricing.monthly);
      if (!Number.isFinite(mVal) || mVal <= 0) {
        return res.status(400).json({ success: false, message: 'Monthly price must be greater than 0.' });
      }
      plan.pricing = {
        monthly: mVal,
        quarterly: Number(quarterlyPrice) > 0 ? Number(quarterlyPrice) : plan.pricing.quarterly,
        halfYearly: Number(halfYearlyPrice) > 0 ? Number(halfYearlyPrice) : plan.pricing.halfYearly,
        yearly: Number(yearlyPrice) > 0 ? Number(yearlyPrice) : plan.pricing.yearly,
      };
    }

    await plan.save();
    res.status(200).json({
      success: true,
      message: 'Membership plan updated.',
      data: plan,
    });
  } catch (err) {
    if (err.name === 'ValidationError' || err.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: err.message || 'Invalid membership plan update.',
      });
    }
    next(err);
  }
};

// @desc    Delete Gym Owner's Custom Membership Plan
// @route   DELETE /api/saas/plans/:id
// @access  Private (Gym Owner, Company Admin)
exports.deleteTenantPlan = async (req, res, next) => {
  try {
    const orgId = req.tenantOrgId || req.user.organization;
    const plan = req.isSuperAdmin
      ? await MembershipPlan.findByIdAndDelete(req.params.id)
      : await MembershipPlan.findOneAndDelete({ _id: req.params.id, organization: orgId });
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Plan not found or unauthorized.' });
    }
    res.status(200).json({
      success: true,
      message: 'Membership plan removed.',
    });
  } catch (err) {
    next(err);
  }
};

// ==========================================
// SUPER ADMIN SAAS SUBSCRIPTION MANAGEMENT MODULE
// ==========================================

// @desc    Get All Gym Owner Subscriptions, Revenue Metrics, Transactions & Branch Usage
// @route   GET /api/saas/admin/subscriptions
// @access  Private (Super Admin)
exports.getAdminSaaSSubscriptions = async (req, res, next) => {
  try {
    const [partnerOrgs, transactions, subscriptions] = await Promise.all([
      Organization.find({ type: 'SaaS-Partner' })
        .populate('owner')
        .populate({ path: 'subscription', populate: { path: 'plan' } })
        .sort({ createdAt: -1 }),
      SaaSTransaction.find()
        .populate('organization', 'name slug ownerName ownerEmail')
        .populate('plan', 'name code monthlyPrice maxBranches')
        .sort({ createdAt: -1 })
        .limit(100),
      OrganizationSubscription.find().populate('organization plan').sort({ updatedAt: -1 }),
    ]);

    const now = new Date();
    const tenantSummaries = await Promise.all(
      partnerOrgs.map(async (org) => {
        const sub = org.subscription;
        if (sub && sub.status === 'Active' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) <= now) {
          sub.status = 'Expired';
          await sub.save();
          org.status = 'Expired';
          org.subscriptionStatus = 'EXPIRED';
          await org.save();
        }
        const [branchCount, trainerCount, memberCount] = await Promise.all([
          Club.countDocuments({ organization: org._id }),
          Trainer.countDocuments({ organization: org._id }),
          User.countDocuments({ organization: org._id, role: 'Gym Member' }),
        ]);

        return {
          _id: org._id,
          name: org.name,
          slug: org.slug,
          city: org.city,
          ownerName: org.ownerName || org.owner?.name || 'Owner',
          ownerEmail: org.ownerEmail || org.contactEmail,
          status: org.status,
          subscriptionStatus: org.subscriptionStatus,
          branchesLimit: org.branchesLimit,
          trainersLimit: org.trainersLimit,
          membersLimit: org.membersLimit,
          branchUsage: {
            current: branchCount,
            max: org.branchesLimit,
            unlimited: org.branchesLimit >= 999,
          },
          liveStats: {
            branches: branchCount,
            trainers: trainerCount,
            members: memberCount,
          },
          subscription: sub
            ? {
                _id: sub._id,
                planName: sub.planName,
                planCode: sub.planCode || sub.plan?.code || 'starter',
                billingCycle: sub.billingCycle,
                amount: sub.amount,
                status: sub.status,
                currentPeriodStart: sub.currentPeriodStart,
                currentPeriodEnd: sub.currentPeriodEnd,
                razorpayPaymentId: sub.razorpayPaymentId,
                renewalsCount: (sub.history || []).filter((h) => h.action === 'Renewal').length,
                history: sub.history || [],
              }
            : null,
        };
      })
    );

    const paidTransactions = transactions.filter((t) => t.status === 'PAID' || t.status === 'MOCK_SUCCESS');
    const totalRevenue = paidTransactions.reduce((sum, t) => sum + (t.amount || 0), 0);
    const activeCount = tenantSummaries.filter((t) => t.subscriptionStatus === 'ACTIVE' && t.status === 'Active').length;
    const expiredCount = tenantSummaries.filter((t) => t.subscriptionStatus === 'EXPIRED' || t.status === 'Expired').length;
    const pendingCount = tenantSummaries.filter((t) => ['PENDING_PAYMENT', 'PAYMENT_FAILED'].includes(t.subscriptionStatus)).length;
    const suspendedCount = tenantSummaries.filter((t) => t.status === 'Suspended' || t.subscriptionStatus === 'SUSPENDED').length;
    const totalRenewals = paidTransactions.filter((t) => t.actionType === 'Renewal').length;

    const mrr = tenantSummaries
      .filter((t) => t.subscriptionStatus === 'ACTIVE' && t.status === 'Active')
      .reduce((sum, t) => {
        const c = t.subscription?.planCode || 'starter';
        return sum + (c === 'enterprise' ? 24999 : c === 'professional' ? 11999 : 4999);
      }, 0);

    res.status(200).json({
      success: true,
      data: {
        subscriptions: tenantSummaries,
        transactions,
        subscriptionRecords: subscriptions,
        metrics: {
          totalTenants: tenantSummaries.length,
          activeSubscriptions: activeCount,
          expiredSubscriptions: expiredCount,
          pendingSubscriptions: pendingCount,
          suspendedSubscriptions: suspendedCount,
          totalRenewals,
          totalRevenue,
          mrr,
          arr: mrr * 12,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Super Admin Suspend or Reactivate SaaS Subscription with Audit Log
// @route   PUT /api/saas/admin/subscriptions/:orgId/status
// @access  Private (Super Admin)
exports.updateAdminSubscriptionStatus = async (req, res, next) => {
  try {
    const { orgId } = req.params;
    const { action, reason = '' } = req.body; // 'SUSPEND' | 'REACTIVATE'

    const org = await Organization.findById(orgId).populate('subscription');
    if (!org) {
      return res.status(404).json({ success: false, message: 'Tenant organization not found.' });
    }

    const previousState = { status: org.status, subscriptionStatus: org.subscriptionStatus };

    if (action === 'SUSPEND') {
      org.status = 'Suspended';
      org.subscriptionStatus = 'SUSPENDED';
      await org.save();

      if (org.subscription) {
        const sub = await OrganizationSubscription.findById(org.subscription._id || org.subscription);
        if (sub) {
          sub.status = 'Suspended';
          sub.suspendedAt = new Date();
          sub.suspensionReason = reason || 'Suspended by Super Admin';
          sub.history.push({
            action: 'Suspension',
            planName: sub.planName,
            amount: 0,
            billingCycle: sub.billingCycle,
            date: new Date(),
            performedBy: req.user.name || 'Super Admin',
            notes: reason || 'Suspended by Super Admin',
          });
          await sub.save();
        }
      }
    } else if (action === 'REACTIVATE') {
      const sub = org.subscription ? await OrganizationSubscription.findById(org.subscription._id || org.subscription) : null;
      if (!sub || (sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) <= new Date())) {
        return res.status(400).json({
          success: false,
          message: 'Cannot reactivate: no active unexpired subscription period exists. Owner must complete renewal payment.',
        });
      }
      org.status = 'Active';
      org.subscriptionStatus = 'ACTIVE';
      await org.save();

      sub.status = 'Active';
      sub.suspendedAt = undefined;
      sub.suspensionReason = '';
      sub.history.push({
        action: 'Activation',
        planName: sub.planName,
        amount: 0,
        billingCycle: sub.billingCycle,
        date: new Date(),
        performedBy: req.user.name || 'Super Admin',
        notes: reason || 'Reactivated by Super Admin',
      });
      await sub.save();
    } else {
      return res.status(400).json({ success: false, message: "Invalid action. Use 'SUSPEND' or 'REACTIVATE'." });
    }

    await AuditLog.create({
      adminId: req.user._id,
      adminName: req.user.name || 'Super Admin',
      action: action === 'SUSPEND' ? 'SAAS_SUBSCRIPTION_SUSPENDED' : 'SAAS_SUBSCRIPTION_REACTIVATED',
      details: `${action} SaaS subscription for "${org.name}". Reason: ${reason || 'Admin action'}.`,
      previousValue: previousState,
      newValue: { status: org.status, subscriptionStatus: org.subscriptionStatus },
    });

    res.status(200).json({
      success: true,
      message: `SaaS subscription for ${org.name} ${action === 'SUSPEND' ? 'suspended' : 'reactivated'}.`,
      data: org,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Trigger SaaS Subscription Expiry & Renewal Reminder Sweep
// @route   POST /api/saas/admin/run-expiry-check
// @access  Private (Super Admin)
exports.triggerSaaSExpirySweep = async (req, res, next) => {
  try {
    const summary = await checkAndProcessSaaSSubscriptions(true);
    res.status(200).json({
      success: true,
      message: 'SaaS subscription expiry & reminder sweep completed.',
      data: summary,
    });
  } catch (err) {
    next(err);
  }
};

