const crypto = require('crypto');
const Razorpay = require('razorpay');
const User = require('../models/User');
const Club = require('../models/Club');
const Trainer = require('../models/Trainer');
const Organization = require('../models/Organization');
const SaaSSubscriptionPlan = require('../models/SaaSSubscriptionPlan');
const OrganizationSubscription = require('../models/OrganizationSubscription');
const SaaSTransaction = require('../models/SaaSTransaction');
const Invoice = require('../models/Invoice');
const AuditLog = require('../models/AuditLog');
const invoiceService = require('./invoiceService');
const emailService = require('./emailService');

const getRazorpayConfig = () => ({
  keyId: String(process.env.RAZORPAY_KEY_ID || '').trim(),
  keySecret: String(process.env.RAZORPAY_KEY_SECRET || '').trim(),
  webhookSecret: String(process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || '').trim(),
});

const getRazorpayClient = () => {
  const { keyId, keySecret } = getRazorpayConfig();
  if (!keyId || !keySecret) return null;
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

const isPlaceholderRazorpaySecret = (secret = '') => {
  const normalized = String(secret || '').trim();
  if (!normalized || normalized.length < 8) return true;
  const lower = normalized.toLowerCase();
  return (
    lower.includes('luxury_secret') ||
    lower.includes('placeholder') ||
    lower.includes('your_') ||
    lower.includes('dummy')
  );
};

const isPlaceholderRazorpayKey = (keyId = '') => {
  const normalized = String(keyId || '').trim();
  if (!normalized || (!normalized.startsWith('rzp_test_') && !normalized.startsWith('rzp_live_'))) {
    return true;
  }
  const lower = normalized.toLowerCase();
  return (
    lower.includes('luxury_key') ||
    lower.includes('placeholder') ||
    lower.includes('your_') ||
    lower.includes('dummy')
  );
};

/**
 * Resolves configured SaaS payment mode strictly.
 * Mock mode is ONLY enabled when BOTH NODE_ENV==='development' AND PAYMENT_MODE==='mock'
 * AND never on deployed hosting (RENDER / VERCEL / NODE_ENV==='production').
 */
exports.getPaymentGatewayConfig = () => {
  const rawMode = String(process.env.PAYMENT_MODE || 'razorpay').toLowerCase().trim();
  const isProductionEnv =
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.RENDER) ||
    Boolean(process.env.VERCEL);
  const isDevMockAuthorized =
    process.env.NODE_ENV === 'development' &&
    rawMode === 'mock' &&
    !isProductionEnv;

  return {
    configuredMode: rawMode === 'mock' ? 'mock' : 'razorpay',
    effectiveMode: isDevMockAuthorized ? 'mock' : 'razorpay',
    isMockEnabled: isDevMockAuthorized,
    isProductionEnv,
  };
};

const assertDevMockModeAuthorized = () => {
  const gw = exports.getPaymentGatewayConfig();
  if (!gw.isMockEnabled) {
    const err = new Error(
      'Security Policy: Mock payment gateway is strictly disabled outside explicit development mode (NODE_ENV=development and PAYMENT_MODE=mock).'
    );
    err.statusCode = 403;
    err.code = 'MOCK_PAYMENT_DISABLED';
    throw err;
  }
  return gw;
};

/**
 * Cryptographic constant-time HMAC SHA256 verification for Razorpay Checkout
 */
exports.verifyRazorpayHmacSignature = (orderId, paymentId, signature) => {
  const { keySecret } = getRazorpayConfig();
  if (!keySecret || !orderId || !paymentId || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  try {
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(String(signature), 'utf8');
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    return false;
  }
};

/**
 * Cryptographic verification for Razorpay Webhook raw payload
 */
exports.verifyRazorpayWebhookSignature = (rawBody, signatureHeader) => {
  const { webhookSecret } = getRazorpayConfig();
  if (!webhookSecret || !rawBody || !signatureHeader) {
    return false;
  }
  const payloadStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(payloadStr)
    .digest('hex');

  try {
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(String(signatureHeader), 'utf8');
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    return false;
  }
};

/**
 * 1. Seed Default SaaS Plans (Starter, Professional, Enterprise)
 */
exports.seedDefaultSaaSPlans = async () => {
  const defaultPlans = [
    {
      name: 'Starter',
      code: 'starter',
      tagline: 'Single Facility & Boutique Studios',
      description: 'Ideal for independent gyms starting with 1 branch, complete member & trainer management, attendance, payments, and public website.',
      monthlyPrice: 4999,
      yearlyPrice: 47990,
      maxBranches: 1,
      maxTrainers: 10,
      maxMembers: 250,
      modules: {
        aiWorkout: false,
        ptBooking: true,
        biometrics: false,
        analytics: true,
        customBranding: true,
        qrAccess: true,
        dietPlanning: false,
        multiBranch: false,
        prioritySupport: false,
        dedicatedAccountManager: false,
      },
      featuresList: [
        'Maximum Branches: 1',
        'Gym Owner Dashboard',
        'Member Management',
        'Trainer Management',
        'Membership Management',
        'Attendance Management',
        'Payment Management',
        'Public Visitor Website',
      ],
      isPopular: false,
      isActive: true,
    },
    {
      name: 'Professional',
      code: 'professional',
      tagline: 'Multi-Branch & Fast Growing Clubs',
      description: 'Built for growing multi-branch gyms with up to 3 branches, advanced analytics, AI fitness tools, and priority support.',
      monthlyPrice: 11999,
      yearlyPrice: 115190,
      maxBranches: 3,
      maxTrainers: 30,
      maxMembers: 1500,
      modules: {
        aiWorkout: true,
        ptBooking: true,
        biometrics: true,
        analytics: true,
        customBranding: true,
        qrAccess: true,
        dietPlanning: true,
        multiBranch: true,
        prioritySupport: true,
        dedicatedAccountManager: false,
      },
      featuresList: [
        'Maximum Branches: 3',
        'All Starter Features',
        'Advanced Reports & Analytics',
        'Multiple Branch Management',
        'Advanced Member Management',
        'AI Fitness Features',
        'Priority Support',
      ],
      isPopular: true,
      isActive: true,
    },
    {
      name: 'Enterprise',
      code: 'enterprise',
      tagline: 'Gym Franchises & Luxury Networks',
      description: 'Unlimited branches, enterprise business intelligence, advanced staff workflows, premium support, and dedicated account management.',
      monthlyPrice: 24999,
      yearlyPrice: 239990,
      maxBranches: 999,
      maxTrainers: 999,
      maxMembers: 99999,
      modules: {
        aiWorkout: true,
        ptBooking: true,
        biometrics: true,
        analytics: true,
        customBranding: true,
        qrAccess: true,
        dietPlanning: true,
        multiBranch: true,
        prioritySupport: true,
        dedicatedAccountManager: true,
      },
      featuresList: [
        'Unlimited Branches',
        'All Professional Features',
        'Advanced Business Analytics',
        'Unlimited Branch Management',
        'Advanced Staff Management',
        'Premium Support',
        'Dedicated Account Management',
      ],
      isPopular: false,
      isActive: true,
    },
  ];

  for (const plan of defaultPlans) {
    await SaaSSubscriptionPlan.findOneAndUpdate(
      { code: plan.code },
      { $set: plan },
      { upsert: true, new: true }
    );
  }
};

/**
 * 2. Ensure QNOX HQ Organization exists for company-owned facilities
 */
exports.getOrCreateHQOrganization = async () => {
  let hq = await Organization.findOne({ slug: 'qnox-sanctuary-hq' });
  if (!hq) {
    const superAdmin = await User.findOne({ role: 'Super Admin' });
    hq = await Organization.create({
      name: 'QNOX Luxury Sanctuary HQ',
      slug: 'qnox-sanctuary-hq',
      type: 'Company-Owned',
      owner: superAdmin ? superAdmin._id : null,
      ownerName: superAdmin ? superAdmin.name : 'Super Admin',
      ownerEmail: superAdmin ? superAdmin.email : 'admin@qnoxgym.com',
      status: 'Active',
      subscriptionStatus: 'ACTIVE',
      contactEmail: 'concierge@qnoxgym.com',
      phone: '+44 20 7946 0992',
      address: '18 Grosvenor Street, Mayfair, London W1K 4QQ',
      city: 'London',
      branchesLimit: 50,
      trainersLimit: 200,
      membersLimit: 50000,
      allAccessPartnerStatus: 'Approved',
    });
  }
  return hq;
};

/**
 * Legacy-compatible registration helper — provisions org strictly in Pending-Payment state
 * (No free trial or dashboard access until payment verified).
 */
exports.registerGymOwnerAndOrg = async ({ ownerName, email, phone, password, gymName, location, address, planCode, billingCycle = 'monthly' }) => {
  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw new Error('An account with this email address is already registered.');
  }

  const plan = await SaaSSubscriptionPlan.findOne({ code: String(planCode || 'starter').toLowerCase(), isActive: true });
  if (!plan) {
    throw new Error(`SaaS subscription plan '${planCode}' not found or inactive.`);
  }

  const slug = (gymName || 'gym')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 30) + '-' + Math.random().toString(36).substring(2, 6);

  const formattedAddress = typeof address === 'object' && address !== null
    ? [address.street, address.city, address.state, address.pincode].filter(Boolean).join(', ')
    : String(address || location || '');

  const resolvedCity = (typeof address === 'object' && address !== null && address.city) || (typeof location === 'string' ? location.split(',')[0].trim() : '') || 'Metropolitan';

  const organization = await Organization.create({
    name: gymName,
    slug,
    type: 'SaaS-Partner',
    status: 'Pending-Payment',
    subscriptionStatus: 'PENDING_PAYMENT',
    onboardingStage: 'PAYMENT_PENDING',
    contactEmail: email.toLowerCase(),
    phone,
    address: formattedAddress,
    city: resolvedCity,
    branchesLimit: plan.maxBranches,
    trainersLimit: plan.maxTrainers,
    membersLimit: plan.maxMembers,
  });

  const owner = await User.create({
    name: ownerName,
    email: email.toLowerCase(),
    phone,
    password,
    role: 'Gym Owner',
    organization: organization._id,
  });

  organization.owner = owner._id;
  organization.ownerName = owner.name;
  organization.ownerEmail = owner.email;
  await organization.save();

  const orderData = await exports.createSaaSOrder({
    organizationId: organization._id,
    userId: owner._id,
    planCode: plan.code,
    billingCycle,
    actionType: 'Activation',
  });

  return {
    owner: {
      _id: owner._id,
      name: owner.name,
      email: owner.email,
      role: owner.role,
      organization: organization._id,
    },
    organization,
    plan,
    invoice: orderData.invoice,
    transaction: orderData.transaction,
    price: orderData.invoice.pricing.totalPayable,
    billingCycle: orderData.billingCycle,
    razorpayOrder: orderData.razorpayOrder,
  };
};

/**
 * 3. Create Server-Authoritative Razorpay Order & Pending SaaS Transaction
 *    Never trusts amounts or prices supplied by frontend.
 */
exports.createSaaSOrder = async ({
  organizationId,
  userId,
  planCode,
  billingCycle = 'monthly',
  actionType = 'Activation',
  idempotencyKey = '',
}) => {
  const organization = await Organization.findById(organizationId).populate('owner subscription');
  if (!organization) {
    throw new Error('Organization not found.');
  }

  const normalizedCycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const normalizedCode = String(planCode || '').toLowerCase().trim();
  const plan = await SaaSSubscriptionPlan.findOne({ code: normalizedCode, isActive: true });
  if (!plan) {
    throw new Error(`SaaS subscription plan '${planCode}' not found or inactive.`);
  }

  // Validate Downgrade Policy against existing branches
  const currentBranches = await Club.countDocuments({ organization: organization._id });
  if (plan.maxBranches < 999 && currentBranches > plan.maxBranches) {
    throw new Error(
      `Cannot switch to ${plan.name} Plan (max ${plan.maxBranches} branch${plan.maxBranches === 1 ? '' : 'es'}): your gym currently has ${currentBranches} branches. Decommission excess branches first.`
    );
  }

  // Classify Upgrade vs Downgrade vs Renewal automatically based on current subscription
  let resolvedAction = actionType;
  const currentSub = organization.subscription;
  if (currentSub && currentSub.plan) {
    const prevPlan = await SaaSSubscriptionPlan.findById(currentSub.plan);
    if (prevPlan) {
      if (String(prevPlan._id) === String(plan._id)) {
        resolvedAction = 'Renewal';
      } else if (plan.monthlyPrice > prevPlan.monthlyPrice) {
        resolvedAction = 'Upgrade';
      } else {
        resolvedAction = 'Downgrade';
      }
    }
  }

  // Idempotency return if client re-submits exact pending idempotency key
  const gwConfig = exports.getPaymentGatewayConfig();
  if (idempotencyKey) {
    const existingTx = await SaaSTransaction.findOne({ idempotencyKey, organization: organization._id });
    if (existingTx && existingTx.status === 'PENDING') {
      const existingInv = await Invoice.findOne({ invoiceNumber: existingTx.invoiceNumber });
      return {
        organization,
        plan,
        invoice: existingInv,
        transaction: existingTx,
        razorpayOrder: {
          id: existingTx.razorpayOrderId,
          amount: Math.round(existingTx.amount * 100),
          currency: existingTx.currency,
        },
        billingCycle: existingTx.billingCycle,
        actionType: existingTx.actionType,
        paymentMode: existingTx.isMockPayment ? 'mock' : gwConfig.effectiveMode,
        isMockEnabled: existingTx.isMockPayment || gwConfig.isMockEnabled,
        key: existingTx.isMockPayment ? '' : getRazorpayConfig().keyId,
        isLiveGatewayOrder: existingTx.isLiveGatewayOrder,
      };
    }
  }

  const now = new Date();
  const periodDays = normalizedCycle === 'yearly' ? 365 : 30;
  const endDate = new Date(now.getTime() + periodDays * 86400000);
  const ownerUser = userId ? await User.findById(userId) : organization.owner;

  // Authoritative Invoice & GST calculation strictly on backend
  const invoice = await invoiceService.createSaaSInvoice({
    organization,
    user: ownerUser || organization.owner,
    plan,
    billingCycle: normalizedCycle,
    startDate: now,
    endDate,
  });

  const amountPaise = Math.round(invoice.pricing.totalPayable * 100);
  const receipt = `saas_${organization._id.toString().slice(-6)}_${Date.now().toString().slice(-6)}`;
  const { keyId, keySecret } = getRazorpayConfig();
  const rzp = getRazorpayClient();

  let razorpayOrder = null;
  let isLiveGatewayOrder = false;
  let isMockPaymentOrder = false;
  const isDeployedEnv = gwConfig.isProductionEnv;
  const hasValidKeyId = Boolean(keyId) && !isPlaceholderRazorpayKey(keyId);
  const hasValidSecret = Boolean(keySecret) && !isPlaceholderRazorpaySecret(keySecret);

  if (gwConfig.isMockEnabled) {
    isMockPaymentOrder = true;
    razorpayOrder = {
      id: `mock_order_${crypto.randomBytes(6).toString('hex')}`,
      amount: amountPaise,
      currency: 'INR',
      receipt,
    };
    console.info(
      `[SaaS Mock Gateway] Created dev mock order: orderId=${razorpayOrder.id}, org=${organization._id}, plan=${plan.code}, amount=${invoice.pricing.totalPayable}`
    );
  } else if (rzp && hasValidKeyId && hasValidSecret) {
    try {
      razorpayOrder = await rzp.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          organizationId: organization._id.toString(),
          invoiceNumber: invoice.invoiceNumber,
          planCode: plan.code,
          billingCycle: normalizedCycle,
          actionType: resolvedAction,
        },
      });
      isLiveGatewayOrder = true;
      console.info(
        `[SaaS Razorpay] Order created: orderId=${razorpayOrder.id}, mode=${keyId.startsWith('rzp_live_') ? 'live' : 'test'}, org=${organization._id}, plan=${plan.code}, amountPaise=${amountPaise}`
      );
    } catch (rzpErr) {
      const msg = rzpErr?.error?.description || rzpErr?.message || 'Razorpay order creation failed';
      console.error(
        `[SaaS Razorpay] Order creation failed: org=${organization._id}, plan=${plan.code}, status=${rzpErr?.statusCode || 'unknown'}, error=${msg}`
      );
      throw new Error(`Razorpay Gateway Error (${msg}). Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment variables.`);
    }
  } else if (isDeployedEnv) {
    console.error(
      `[SaaS Razorpay] Missing/placeholder credentials on deployed server: keyIdValid=${hasValidKeyId}, keySecretValid=${hasValidSecret}, org=${organization._id}, plan=${plan.code}`
    );
    throw new Error('Razorpay payment gateway keys (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured on the server. Add valid Razorpay Test or Live keys in Render Environment settings.');
  } else {
    console.warn(
      `[SaaS Razorpay] Local dev fallback order (non-gateway): keyIdValid=${hasValidKeyId}, keySecretValid=${hasValidSecret}, org=${organization._id}`
    );
    razorpayOrder = {
      id: `order_saas_${crypto.randomBytes(6).toString('hex')}`,
      amount: amountPaise,
      currency: 'INR',
      receipt,
    };
  }

  const transaction = await SaaSTransaction.create({
    organization: organization._id,
    user: (ownerUser && ownerUser._id) || organization.owner?._id || organization.owner,
    subscription: organization.subscription?._id || organization.subscription || undefined,
    plan: plan._id,
    planCode: plan.code,
    planName: plan.name,
    billingCycle: normalizedCycle,
    actionType: resolvedAction,
    baseAmount: invoice.pricing.baseAmount,
    taxAmount: invoice.pricing.taxAmount,
    amount: invoice.pricing.totalPayable,
    currency: 'INR',
    razorpayOrderId: razorpayOrder.id,
    idempotencyKey: idempotencyKey || undefined,
    paymentMethod: isMockPaymentOrder ? 'MOCK' : 'RAZORPAY',
    isMockPayment: isMockPaymentOrder,
    paymentGatewayLabel: isMockPaymentOrder ? 'TEST / MOCK PAYMENT' : '',
    status: 'PENDING',
    invoiceNumber: invoice.invoiceNumber,
    isLiveGatewayOrder,
  });

  if (organization.subscriptionStatus !== 'ACTIVE' && organization.status !== 'Active') {
    organization.subscriptionStatus = 'PENDING_PAYMENT';
    organization.status = 'Pending-Payment';
    await organization.save();
  }

  return {
    organization,
    plan,
    invoice,
    transaction,
    razorpayOrder,
    billingCycle: normalizedCycle,
    actionType: resolvedAction,
    paymentMode: isMockPaymentOrder ? 'mock' : 'razorpay',
    isMockEnabled: isMockPaymentOrder,
    key: isMockPaymentOrder ? '' : keyId,
    isLiveGatewayOrder,
  };
};

/**
 * 4. Verify Payment Signature (or Webhook) & Activate/Renew/Upgrade Subscription
 *    - Enforces cryptographic HMAC SHA256 signature verification
 *    - Enforces idempotency (prevents duplicate payment processing)
 *    - Reads authoritative plan/amount from DB SaaSTransaction (never frontend params)
 */
/**
 * Shared subscription activation finalizer used after server-side Razorpay verification OR authorized dev mock success
 */
const finalizeSubscriptionActivation = async ({
  organization,
  plan,
  tx,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature = '',
  verifiedViaWebhook = false,
  webhookEventId = '',
  isMock = false,
}) => {
  const now = new Date();
  const billingCycle = tx.billingCycle || 'monthly';
  const periodDays = billingCycle === 'yearly' ? 365 : 30;

  let existingSub = null;
  if (organization.subscription) {
    existingSub = await OrganizationSubscription.findById(organization.subscription._id || organization.subscription);
  }

  let currentPeriodStart = now;
  let baseEndDate = now;
  if (
    existingSub &&
    existingSub.status === 'Active' &&
    existingSub.currentPeriodEnd &&
    new Date(existingSub.currentPeriodEnd) > now &&
    tx.actionType === 'Renewal'
  ) {
    currentPeriodStart = existingSub.currentPeriodStart || now;
    baseEndDate = new Date(existingSub.currentPeriodEnd);
  }

  const currentPeriodEnd = new Date(baseEndDate.getTime() + periodDays * 86400000);
  const gracePeriodEnd = new Date(currentPeriodEnd.getTime() + 7 * 86400000);

  let invoice = await Invoice.findOne({ invoiceNumber: tx.invoiceNumber });
  if (!invoice) {
    invoice = await invoiceService.createSaaSInvoice({
      organization,
      user: organization.owner,
      plan,
      billingCycle,
      startDate: currentPeriodStart,
      endDate: currentPeriodEnd,
    });
  }

  await invoiceService.markInvoicePaid(invoice._id, {
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId,
    paymentMethod: isMock ? 'MOCK' : 'Razorpay',
  });

  const methodTag = isMock ? 'TEST / MOCK PAYMENT' : (verifiedViaWebhook ? 'Razorpay Webhook' : 'Razorpay');
  const historyEntry = {
    action: tx.actionType || 'Activation',
    planName: plan.name,
    amount: tx.amount,
    billingCycle,
    date: now,
    performedBy: isMock ? 'Mock Dev Gateway' : (verifiedViaWebhook ? 'Razorpay Webhook' : (organization.ownerName || 'Gym Owner')),
    notes: `${tx.actionType || 'Activation'} verified via ${methodTag} (Payment: ${razorpayPaymentId}, Invoice: ${invoice.invoiceNumber}).`,
  };

  let subscription;
  const ownerRef = organization.owner?._id || organization.owner || tx.user;
  if (existingSub) {
    existingSub.owner = ownerRef;
    existingSub.plan = plan._id;
    existingSub.planCode = plan.code;
    existingSub.planName = plan.name;
    existingSub.billingCycle = billingCycle;
    existingSub.amount = tx.amount;
    existingSub.status = 'Active';
    existingSub.currentPeriodStart = currentPeriodStart;
    existingSub.currentPeriodEnd = currentPeriodEnd;
    existingSub.gracePeriodEnd = gracePeriodEnd;
    existingSub.razorpayOrderId = razorpayOrderId;
    existingSub.razorpayPaymentId = razorpayPaymentId;
    existingSub.lastReminderStage = '';
    existingSub.suspendedAt = undefined;
    existingSub.suspensionReason = '';
    existingSub.history.push(historyEntry);
    subscription = await existingSub.save();
  } else {
    subscription = await OrganizationSubscription.create({
      organization: organization._id,
      owner: ownerRef,
      plan: plan._id,
      planCode: plan.code,
      planName: plan.name,
      billingCycle,
      amount: tx.amount,
      status: 'Active',
      currentPeriodStart,
      currentPeriodEnd,
      gracePeriodEnd,
      razorpayOrderId,
      razorpayPaymentId,
      autoRenew: true,
      history: [historyEntry],
    });
  }

  tx.status = isMock ? 'MOCK_SUCCESS' : 'PAID';
  tx.paymentMethod = isMock ? 'MOCK' : 'RAZORPAY';
  tx.isMockPayment = Boolean(isMock);
  tx.paymentGatewayLabel = isMock ? 'TEST / MOCK PAYMENT' : '';
  tx.razorpayPaymentId = razorpayPaymentId;
  tx.razorpaySignature = razorpaySignature || tx.razorpaySignature;
  tx.subscription = subscription._id;
  tx.verifiedAt = now;
  tx.failureReason = '';
  if (verifiedViaWebhook) {
    tx.webhookVerified = true;
    tx.webhookEventId = webhookEventId || tx.webhookEventId;
  }
  await tx.save();

  organization.subscription = subscription._id;
  organization.status = 'Active';
  organization.subscriptionStatus = 'ACTIVE';
  organization.branchesLimit = plan.maxBranches;
  organization.trainersLimit = plan.maxTrainers;
  organization.membersLimit = plan.maxMembers;

  const branchCount = await Club.countDocuments({ organization: organization._id });
  if (branchCount === 0) {
    organization.onboardingStage = isMock ? 'SUBSCRIPTION_PAID' : 'SUBSCRIPTION_ACTIVE';
  } else {
    const verifiedBranch = await Club.findOne({
      organization: organization._id,
      verificationStatus: { $in: ['APPROVED', 'ACTIVE'] },
    });
    organization.onboardingStage = verifiedBranch ? 'ACTIVE_COMPLETED' : 'GYM_VERIFICATION';
  }
  await organization.save();

  console.info(
    `[SaaS ${isMock ? 'Mock' : 'Razorpay'}] Subscription activated: org=${organization._id}, plan=${plan.code}, cycle=${billingCycle}, orderId=${razorpayOrderId}, paymentId=${razorpayPaymentId}`
  );

  try {
    await AuditLog.create({
      adminId: organization.owner?._id || organization.owner,
      adminName: organization.ownerName || 'Gym Owner',
      action: isMock ? 'SAAS_MOCK_PAYMENT_SUCCESS' : `SAAS_${(tx.actionType || 'ACTIVATION').toUpperCase()}_VERIFIED`,
      details: `${organization.name} completed ${tx.actionType} (${isMock ? 'TEST / MOCK PAYMENT' : 'Razorpay'}) on ${plan.name} Plan (${billingCycle}) — ₹${tx.amount}. Invoice: ${invoice.invoiceNumber}.`,
      newValue: {
        organizationId: organization._id,
        planCode: plan.code,
        maxBranches: plan.maxBranches,
        expiresAt: currentPeriodEnd,
        paymentId: razorpayPaymentId,
        paymentMethod: tx.paymentMethod,
      },
    });
  } catch (logErr) {
    console.warn('[SaaS AuditLog warning]:', logErr.message);
  }

  try {
    await emailService.sendSaaSSubscriptionActivatedEmail({
      user: organization.owner,
      organization,
      invoice,
      subscription,
    });
  } catch (mailErr) {
    console.warn('[Activation Email Notice]:', mailErr.message);
  }

  return {
    duplicate: false,
    organization,
    subscription,
    invoice,
    transaction: tx,
    plan,
  };
};

/**
 * 4. Verify Payment Signature (or Webhook) & Activate/Renew/Upgrade Subscription
 *    - Enforces cryptographic HMAC SHA256 signature verification
 *    - Enforces idempotency (prevents duplicate payment processing)
 *    - Reads authoritative plan/amount from DB SaaSTransaction (never frontend params)
 */
exports.verifyAndActivateSaaSSubscription = async ({
  organizationId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  verifiedViaWebhook = false,
  webhookEventId = '',
  paidAmountPaise = null,
  paidCurrency = null,
}) => {
  if (!razorpayOrderId || !razorpayPaymentId) {
    throw new Error('razorpayOrderId and razorpayPaymentId are required for verification.');
  }
  if (!verifiedViaWebhook && !razorpaySignature) {
    throw new Error('razorpaySignature is required for payment verification.');
  }

  const tx = await SaaSTransaction.findOne({ razorpayOrderId });
  if (!tx) {
    throw new Error(`No SaaS payment order found for Order ID: ${razorpayOrderId}`);
  }
  if (tx.isMockPayment) {
    throw new Error('Mock payment transactions must be processed via mock development endpoint.');
  }
  if (organizationId && String(tx.organization) !== String(organizationId)) {
    throw new Error('Security Violation: Payment order does not belong to your organization.');
  }

  const organization = await Organization.findById(tx.organization).populate('owner subscription');
  if (!organization) throw new Error('Organization not found.');

  const plan = await SaaSSubscriptionPlan.findById(tx.plan);
  if (!plan) throw new Error('Subscription plan record not found.');

  // Idempotency Guard
  if (tx.status === 'PAID' || tx.status === 'MOCK_SUCCESS') {
    const existingSub = await OrganizationSubscription.findById(tx.subscription || organization.subscription);
    const existingInv = await Invoice.findOne({ invoiceNumber: tx.invoiceNumber });
    return {
      duplicate: true,
      alreadyProcessed: true,
      message: 'Payment already verified and processed.',
      organization,
      subscription: existingSub,
      invoice: existingInv,
      transaction: tx,
      plan,
    };
  }

  const duplicatePaymentTx = await SaaSTransaction.findOne({
    razorpayPaymentId,
    status: { $in: ['PAID', 'MOCK_SUCCESS'] },
    _id: { $ne: tx._id },
  });
  if (duplicatePaymentTx) {
    const existingSub = await OrganizationSubscription.findById(organization.subscription);
    const existingInv = await Invoice.findOne({ invoiceNumber: duplicatePaymentTx.invoiceNumber });
    return {
      duplicate: true,
      alreadyProcessed: true,
      message: 'Duplicate Razorpay Payment ID ignored (idempotent guard).',
      organization,
      subscription: existingSub,
      invoice: existingInv,
      transaction: duplicatePaymentTx,
      plan,
    };
  }

  if (!verifiedViaWebhook) {
    const isValidSignature = exports.verifyRazorpayHmacSignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature
    );
    if (!isValidSignature) {
      console.warn(`[SaaS Razorpay] Invalid signature rejected: orderId=${razorpayOrderId}, org=${organization._id}`);
      tx.status = 'FAILED';
      tx.razorpayPaymentId = razorpayPaymentId;
      tx.failureReason = 'Cryptographic HMAC SHA256 signature verification failed.';
      await tx.save();

      if (organization.subscriptionStatus !== 'ACTIVE') {
        organization.subscriptionStatus = 'PAYMENT_FAILED';
        organization.status = 'Payment-Failed';
        await organization.save();
      }

      try {
        await AuditLog.create({
          adminId: organization.owner?._id || organization.owner,
          adminName: organization.ownerName || 'Gym Owner',
          action: 'SAAS_PAYMENT_SIGNATURE_FAILED',
          details: `Invalid Razorpay signature rejected for ${organization.name} (Order: ${razorpayOrderId}).`,
          newValue: { orderId: razorpayOrderId, paymentId: razorpayPaymentId, status: 'FAILED' },
        });
      } catch {}

      throw new Error('Payment signature verification failed. Subscription cannot be activated.');
    }
  }

  const expectedAmountPaise = Math.round(Number(tx.amount) * 100);
  const expectedCurrency = String(tx.currency || 'INR').toUpperCase();
  let observedAmountPaise = paidAmountPaise != null ? Number(paidAmountPaise) : null;
  let observedCurrency = paidCurrency ? String(paidCurrency).toUpperCase() : null;

  if (tx.isLiveGatewayOrder && !verifiedViaWebhook && observedAmountPaise == null) {
    const rzp = getRazorpayClient();
    const { keyId, keySecret } = getRazorpayConfig();
    if (rzp && !isPlaceholderRazorpayKey(keyId) && !isPlaceholderRazorpaySecret(keySecret)) {
      try {
        const fetchedPayment = await rzp.payments.fetch(razorpayPaymentId);
        if (fetchedPayment) {
          if (fetchedPayment.order_id && fetchedPayment.order_id !== razorpayOrderId) {
            throw new Error('Payment order ID does not match the authorized order.');
          }
          observedAmountPaise = Number(fetchedPayment.amount);
          observedCurrency = String(fetchedPayment.currency || 'INR').toUpperCase();
        }
      } catch (fetchErr) {
        console.error(`[SaaS Razorpay] Gateway payment check failed: orderId=${razorpayOrderId}, error=${fetchErr.message}`);
        throw new Error(`Payment verification failed against Razorpay gateway: ${fetchErr.message}`);
      }
    }
  }

  if (
    (observedAmountPaise != null && Math.abs(observedAmountPaise - expectedAmountPaise) > 0) ||
    (observedCurrency && observedCurrency !== expectedCurrency)
  ) {
    console.warn(
      `[SaaS Razorpay] Payment mismatch rejected: orderId=${razorpayOrderId}, expected=${expectedAmountPaise} ${expectedCurrency}, got=${observedAmountPaise} ${observedCurrency}`
    );
    tx.status = 'FAILED';
    tx.razorpayPaymentId = razorpayPaymentId;
    tx.failureReason = `Amount/currency mismatch (expected ${expectedAmountPaise} ${expectedCurrency}).`;
    await tx.save();
    throw new Error('Payment amount or currency does not match the authorized subscription order.');
  }

  return finalizeSubscriptionActivation({
    organization,
    plan,
    tx,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    verifiedViaWebhook,
    webhookEventId,
    isMock: false,
  });
};

/**
 * 4b. Development-Only Mock Payment Processor (Strictly guarded by NODE_ENV=development & PAYMENT_MODE=mock)
 */
exports.processMockSaaSPayment = async ({
  organizationId,
  orderId,
  outcome,
  expectedAmount = null,
}) => {
  assertDevMockModeAuthorized();

  const normalizedOutcome = String(outcome || '').toUpperCase().trim();
  if (!['SUCCESS', 'FAILED', 'CANCELLED'].includes(normalizedOutcome)) {
    const err = new Error("Invalid mock payment outcome. Expected 'SUCCESS', 'FAILED', or 'CANCELLED'.");
    err.statusCode = 400;
    throw err;
  }

  if (!orderId) {
    const err = new Error('orderId is required to process mock payment.');
    err.statusCode = 400;
    throw err;
  }

  const tx = await SaaSTransaction.findOne({ razorpayOrderId: orderId });
  if (!tx) {
    const err = new Error(`Mock transaction not found for order ID: ${orderId}`);
    err.statusCode = 404;
    throw err;
  }

  if (organizationId && String(tx.organization) !== String(organizationId)) {
    const err = new Error('Security Violation: Mock payment order does not belong to your organization.');
    err.statusCode = 403;
    throw err;
  }

  if (!tx.isMockPayment || tx.paymentMethod !== 'MOCK') {
    const err = new Error('Target order is not a mock development order.');
    err.statusCode = 400;
    throw err;
  }

  if (expectedAmount != null && Number(expectedAmount) !== Number(tx.amount)) {
    const err = new Error(
      `Invalid subscription amount: backend authorized ₹${tx.amount}, received ₹${expectedAmount}.`
    );
    err.statusCode = 400;
    throw err;
  }

  const organization = await Organization.findById(tx.organization).populate('owner subscription');
  if (!organization) throw new Error('Organization not found.');

  const plan = await SaaSSubscriptionPlan.findById(tx.plan);
  if (!plan) throw new Error('Subscription plan record not found.');

  // Strict idempotency protection against duplicate mock payment processing
  if (tx.status === 'MOCK_SUCCESS' || tx.status === 'PAID') {
    const existingSub = await OrganizationSubscription.findById(tx.subscription || organization.subscription);
    const existingInv = await Invoice.findOne({ invoiceNumber: tx.invoiceNumber });
    return {
      duplicate: true,
      alreadyProcessed: true,
      message: 'Mock payment already processed earlier (duplicate ignored).',
      organization,
      subscription: existingSub,
      invoice: existingInv,
      transaction: tx,
      plan,
    };
  }

  if (normalizedOutcome === 'SUCCESS') {
    const mockPaymentId = `mock_pay_${crypto.randomBytes(6).toString('hex')}`;
    return finalizeSubscriptionActivation({
      organization,
      plan,
      tx,
      razorpayOrderId: tx.razorpayOrderId,
      razorpayPaymentId: mockPaymentId,
      isMock: true,
    });
  }

  // Handle FAILED or CANCELLED safely without activating subscription
  const isCancel = normalizedOutcome === 'CANCELLED';
  tx.status = isCancel ? 'CANCELLED' : 'FAILED';
  tx.failureReason = isCancel
    ? 'Payment cancelled by Gym Owner in mock development checkout.'
    : 'Simulated payment failure triggered in mock development gateway.';
  await tx.save();

  if (tx.invoiceNumber && isCancel) {
    await Invoice.findOneAndUpdate(
      { invoiceNumber: tx.invoiceNumber, status: 'Unpaid' },
      { $set: { status: 'Cancelled' } }
    );
  } else if (tx.invoiceNumber && !isCancel) {
    await Invoice.findOneAndUpdate(
      { invoiceNumber: tx.invoiceNumber, status: 'Unpaid' },
      { $set: { status: 'Failed' } }
    );
  }

  if (organization.subscriptionStatus !== 'ACTIVE' && organization.status !== 'Active') {
    organization.subscriptionStatus = isCancel ? 'PENDING_PAYMENT' : 'PAYMENT_FAILED';
    organization.status = isCancel ? 'Pending-Payment' : 'Payment-Failed';
    await organization.save();
  }

  try {
    await AuditLog.create({
      adminId: organization.owner?._id || organization.owner,
      adminName: organization.ownerName || 'Gym Owner',
      action: isCancel ? 'SAAS_MOCK_PAYMENT_CANCELLED' : 'SAAS_MOCK_PAYMENT_FAILED',
      details: `${organization.name} mock payment ${tx.status} (Order: ${tx.razorpayOrderId}).`,
      newValue: { orderId: tx.razorpayOrderId, status: tx.status, paymentMethod: 'MOCK' },
    });
  } catch {}

  return {
    duplicate: false,
    outcome: normalizedOutcome,
    organization,
    transaction: tx,
    plan,
  };
};

/**
 * 5. Record Failed Razorpay Payment cleanly
 */
exports.recordFailedSaaSTransaction = async ({
  organizationId,
  razorpayOrderId,
  razorpayPaymentId = '',
  reason = 'Payment cancelled or declined by gateway.',
  verifiedViaWebhook = false,
  webhookEventId = '',
}) => {
  const tx = await SaaSTransaction.findOne({ razorpayOrderId });
  if (!tx || tx.status === 'PAID') {
    return tx;
  }
  if (organizationId && String(tx.organization) !== String(organizationId)) {
    throw new Error('Unauthorized order reference.');
  }

  tx.status = 'FAILED';
  if (razorpayPaymentId) tx.razorpayPaymentId = razorpayPaymentId;
  tx.failureReason = reason;
  if (verifiedViaWebhook) {
    tx.webhookVerified = true;
    tx.webhookEventId = webhookEventId;
  }
  await tx.save();

  const org = await Organization.findById(tx.organization);
  if (org && org.subscriptionStatus !== 'ACTIVE') {
    org.subscriptionStatus = 'PAYMENT_FAILED';
    org.status = 'Payment-Failed';
    await org.save();
  }

  try {
    await AuditLog.create({
      adminId: org?.owner,
      adminName: org?.ownerName || 'Gym Owner',
      action: 'SAAS_PAYMENT_FAILED',
      details: `SaaS payment failed for ${org?.name || tx.organization} (Order: ${razorpayOrderId}). Reason: ${reason}`,
      newValue: { orderId: razorpayOrderId, reason, status: 'FAILED' },
    });
  } catch {}

  return tx;
};

/**
 * 6. Quota Limit Enforcement (Backend Strict Verification)
 */
exports.enforceQuotaLimit = async (organizationId, resourceType) => {
  const org = await Organization.findById(organizationId).populate('subscription');
  if (!org) throw new Error('Tenant organization not found.');

  // Company-Owned QNOX sanctuaries are not SaaS partner tenants
  if (org.type !== 'SaaS-Partner') {
    return;
  }

  const sub = org.subscription;
  const now = new Date();

  // Auto-transition expired subscription immediately
  if (sub && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) <= now && sub.status === 'Active') {
    sub.status = 'Expired';
    await sub.save();
    org.subscriptionStatus = 'EXPIRED';
    org.status = 'Expired';
    await org.save();
  }

  if (org.subscriptionStatus !== 'ACTIVE' || org.status !== 'Active' || !sub || sub.status !== 'Active') {
    const err = new Error(`Active paid SaaS subscription required (Current status: ${org.subscriptionStatus || org.status}). Please renew your subscription to continue.`);
    err.statusCode = 402;
    err.code = 'SUBSCRIPTION_REQUIRED';
    throw err;
  }

  if (resourceType === 'branch') {
    const branchCount = await Club.countDocuments({ organization: organizationId });
    if (org.branchesLimit < 999 && branchCount >= org.branchesLimit) {
      const err = new Error(`Branch limit (${org.branchesLimit}) reached for your current plan. Upgrade to Professional (3 branches) or Enterprise (Unlimited) to add more branches.`);
      err.statusCode = 403;
      err.code = 'BRANCH_LIMIT_REACHED';
      throw err;
    }
  }

  if (resourceType === 'trainer') {
    const trainerCount = await Trainer.countDocuments({ organization: organizationId });
    if (org.trainersLimit < 999 && trainerCount >= org.trainersLimit) {
      const err = new Error(`Trainer quota limit (${org.trainersLimit}) reached for your current plan. Upgrade your subscription to add more coaches.`);
      err.statusCode = 403;
      err.code = 'QUOTA_LIMIT_REACHED';
      throw err;
    }
  }

  if (resourceType === 'member') {
    const memberCount = await User.countDocuments({ organization: organizationId, role: 'Gym Member' });
    if (org.membersLimit < 99999 && memberCount >= org.membersLimit) {
      const err = new Error(`Member capacity limit (${org.membersLimit}) reached for your current plan. Please upgrade.`);
      err.statusCode = 403;
      err.code = 'QUOTA_LIMIT_REACHED';
      throw err;
    }
  }
};

/**
 * 7. Visitor Website Snapshot, Draft Overlay & Signed Preview Token Helpers
 */
const WEBSITE_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;

exports.signWebsitePreviewToken = (clubId, orgId = '') => {
  const secret = process.env.JWT_SECRET || 'qnox_luxury_jwt_secret_key_2026';
  const exp = Date.now() + WEBSITE_PREVIEW_TTL_MS;
  const payload = `${String(clubId)}:${String(orgId || '')}:${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${exp}.${sig}`;
};

exports.verifyWebsitePreviewToken = (token, clubId, orgId = '') => {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [expStr, sigHex] = token.split('.');
  const exp = Number(expStr);
  if (!exp || Number.isNaN(exp) || Date.now() > exp) return false;
  const secret = process.env.JWT_SECRET || 'qnox_luxury_jwt_secret_key_2026';
  const payload = `${String(clubId)}:${String(orgId || '')}:${exp}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  try {
    return (
      sigHex.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(sigHex, 'hex'), Buffer.from(expected, 'hex'))
    );
  } catch {
    return false;
  }
};

exports.pickWebsiteFields = (branch = {}) => {
  const plain = typeof branch.toObject === 'function' ? branch.toObject() : branch;
  return {
    name: plain.name || '',
    displayName: plain.displayName || plain.name || '',
    tagline: plain.tagline || '',
    description: plain.description || '',
    logo: plain.logo || '',
    heroImage: plain.heroImage || plain.media?.heroImage || '',
    gallery: Array.isArray(plain.gallery) ? [...plain.gallery] : [],
    media: plain.media ? { ...plain.media } : { heroImage: plain.heroImage || '', interiorGallery: Array.isArray(plain.gallery) ? [...plain.gallery] : [] },
    amenities: Array.isArray(plain.amenities) ? [...plain.amenities] : [],
    facilitiesBreakdown: plain.facilitiesBreakdown ? { ...plain.facilitiesBreakdown } : {},
    features: plain.features ? { ...plain.features } : {},
    openingHours: plain.openingHours ? { ...plain.openingHours } : { weekdays: '06:00 - 22:30', weekends: '07:30 - 20:00' },
    operatingDays: Array.isArray(plain.operatingDays) ? [...plain.operatingDays] : [],
    phone: plain.phone || '',
    email: plain.email || '',
    address: plain.address || '',
    city: plain.city || '',
    state: plain.state || '',
    postalCode: plain.postalCode || '',
    mapsLink: plain.mapsLink || '',
    websiteTemplate: plain.websiteTemplate || 'luxury-obsidian',
    websiteTheme: plain.websiteTheme ? { ...plain.websiteTheme } : { accentColor: '#c5a880' },
  };
};

exports.mergeWebsiteDraft = (branch = {}) => {
  const base = exports.pickWebsiteFields(branch);
  const draft = (typeof branch.toObject === 'function' ? branch.toObject() : branch).websiteDraft;
  if (!draft || typeof draft !== 'object') return base;
  return {
    ...base,
    ...draft,
    openingHours: {
      ...(base.openingHours || {}),
      ...(draft.openingHours || {}),
    },
    facilitiesBreakdown: {
      ...(base.facilitiesBreakdown || {}),
      ...(draft.facilitiesBreakdown || {}),
    },
    features: {
      ...(base.features || {}),
      ...(draft.features || {}),
    },
    websiteTheme: {
      ...(base.websiteTheme || {}),
      ...(draft.websiteTheme || {}),
    },
  };
};
