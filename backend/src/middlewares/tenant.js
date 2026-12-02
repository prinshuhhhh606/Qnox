const Organization = require('../models/Organization');
const User = require('../models/User');
const { getOrCreateHQOrganization } = require('../services/saasService');

/**
 * Strict Multi-Tenant Isolation Middleware
 * Guarantees Gym A can NEVER query, mutate, or access Gym B's data.
 */
exports.verifyTenant = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required for tenant operations.',
      });
    }

    const { role } = req.user;

    // 1. Super Admin has global platform visibility (defaults to QNOX HQ Organization when no explicit org is targeted)
    if (role === 'Super Admin') {
      req.isSuperAdmin = true;
      const requestedOrgId = req.query.organizationId || req.body?.organizationId || req.params?.organizationId || null;
      if (requestedOrgId) {
        req.tenantOrgId = requestedOrgId;
        return next();
      }

      if (req.user.organization) {
        const linkedOrg = await Organization.findById(req.user.organization).select('_id').lean();
        if (linkedOrg) {
          req.tenantOrgId = linkedOrg._id;
          return next();
        }
      }

      const hqOrg = await getOrCreateHQOrganization();
      req.tenantOrgId = hqOrg ? hqOrg._id : null;
      return next();
    }

    // 2. Gym Owner & Company Admin are bound strictly to their Organization
    if (role === 'Gym Owner' || role === 'Company Admin') {
      let resolvedOrgId = req.user.organization || null;

      if (resolvedOrgId) {
        const exists = await Organization.exists({ _id: resolvedOrgId });
        if (!exists) resolvedOrgId = null;
      }

      if (!resolvedOrgId) {
        const ownedOrg = await Organization.findOne({ owner: req.user._id }).select('_id').lean();
        if (ownedOrg) {
          resolvedOrgId = ownedOrg._id;
          req.user.organization = ownedOrg._id;
          User.updateOne({ _id: req.user._id }, { $set: { organization: ownedOrg._id } }).catch(() => {});
        }
      }

      if (!resolvedOrgId) {
        return res.status(403).json({
          success: false,
          message: 'Access Denied: No gym organization is associated with your account.',
        });
      }

      req.tenantOrgId = resolvedOrgId;

      // Verify that if a target organization was requested in params/body, it matches
      const targetOrg = req.params.organizationId || req.body?.organizationId || req.query.organizationId;
      if (targetOrg && String(targetOrg) !== String(resolvedOrgId)) {
        return res.status(403).json({
          success: false,
          message: 'Security Violation: Cross-tenant data access is strictly forbidden.',
        });
      }

      return next();
    }

    // 3. Branch Manager is bound to their assigned branch
    if (role === 'Branch Manager') {
      if (!req.user.assignedBranch) {
        return res.status(403).json({
          success: false,
          message: 'Access Denied: You have not been assigned to a specific branch.',
        });
      }

      req.tenantOrgId = req.user.organization;
      req.tenantBranchId = req.user.assignedBranch;

      const targetBranch = req.params.branchId || req.body.branchId || req.query.branchId;
      if (targetBranch && String(targetBranch) !== String(req.user.assignedBranch)) {
        return res.status(403).json({
          success: false,
          message: 'Security Violation: Branch managers may only access their assigned facility.',
        });
      }

      return next();
    }

    // 4. Receptionist is bound to branch desk operations
    if (role === 'Receptionist') {
      if (!req.user.assignedBranch && !req.user.homeClub) {
        return res.status(403).json({
          success: false,
          message: 'Access Denied: Receptionist has no branch location assigned.',
        });
      }

      req.tenantOrgId = req.user.organization;
      req.tenantBranchId = req.user.assignedBranch || req.user.homeClub;
      return next();
    }

    // For trainers and members, proceed with normal role authorization
    next();
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Tenant authorization validation failed.',
      error: err.message,
    });
  }
};

/**
 * Subscription Enforcement Middleware
 * Blocks paid SaaS features when a Partner Gym Owner has no active/unexpired subscription.
 * Keeps billing, invoices, and checkout routes accessible so expired owners can renew anytime.
 */
exports.requireActiveSubscription = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (req.user.role === 'Super Admin') {
      return next();
    }

    const orgId = req.tenantOrgId || req.user.organization;
    if (!orgId) {
      return res.status(403).json({
        success: false,
        code: 'NO_ORGANIZATION',
        message: 'No gym organization found for your account.',
      });
    }

    const org = await Organization.findById(orgId).populate('subscription');
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization record not found.' });
    }

    // Company-Owned QNOX sanctuaries operate outside SaaS partner billing
    if (org.type !== 'SaaS-Partner') {
      req.tenantOrg = org;
      return next();
    }

    const sub = org.subscription;
    const now = new Date();

    // Auto-expire immediately if subscription end date has passed
    if (sub && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) <= now && sub.status === 'Active') {
      sub.status = 'Expired';
      await sub.save();
      org.subscriptionStatus = 'EXPIRED';
      org.status = 'Expired';
      await org.save();
    }

    const isSubActive =
      org.status === 'Active' &&
      org.subscriptionStatus === 'ACTIVE' &&
      sub &&
      sub.status === 'Active' &&
      (!sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > now);

    if (!isSubActive) {
      return res.status(402).json({
        success: false,
        code: 'SUBSCRIPTION_REQUIRED',
        subscriptionStatus: org.subscriptionStatus || 'PENDING_PAYMENT',
        organizationStatus: org.status,
        isExpired: org.subscriptionStatus === 'EXPIRED' || sub?.status === 'Expired',
        message:
          org.subscriptionStatus === 'EXPIRED' || sub?.status === 'Expired'
            ? 'Your QNOX SaaS subscription has expired. All gym data is preserved — please renew in Billing to restore access.'
            : org.status === 'Suspended'
            ? 'Your QNOX SaaS subscription has been suspended. Please contact Super Admin concierge or renew.'
            : 'Active paid SaaS subscription required. Please complete payment to unlock gym management.',
      });
    }

    req.tenantOrg = org;
    req.tenantSubscription = sub;
    next();
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to verify active subscription.',
      error: err.message,
    });
  }
};
