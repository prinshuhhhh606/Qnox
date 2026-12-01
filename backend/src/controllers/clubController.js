const mongoose = require('mongoose');
const Club = require('../models/Club');
const { sampleClubs } = require('../seed/seedData');

// In-memory cache fallback if Mongo is disconnected
let inMemoryClubs = [...sampleClubs];

// Compute Dynamic Live Status based on operating days, hours, and operational status
const computeLiveStatus = (club, referenceDate = new Date()) => {
  if (!club) return 'CLOSED';

  // Suspended or Inactive branch is CLOSED
  if (club.operationalStatus && club.operationalStatus !== 'ACTIVE') {
    return 'CLOSED';
  }
  if (club.status === 'MAINTENANCE' || club.status === 'COMING SOON' || club.isActive === false) {
    return 'CLOSED';
  }

  // Days of week check
  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const currentDay = daysOfWeek[referenceDate.getDay()];
  if (Array.isArray(club.operatingDays) && club.operatingDays.length > 0) {
    if (!club.operatingDays.includes(currentDay)) {
      return 'CLOSED';
    }
  }

  // Operating Hours check
  const isWeekend = referenceDate.getDay() === 0 || referenceDate.getDay() === 6;
  const hoursStr = isWeekend
    ? club.openingHours?.weekends || '07:30 - 20:00'
    : club.openingHours?.weekdays || '06:00 - 22:30';

  const parts = hoursStr.split('-').map((s) => s.trim());
  if (parts.length === 2) {
    const parseTime = (timeStr) => {
      const match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
      if (!match) return null;
      let hours = parseInt(match[1], 10);
      const minutes = parseInt(match[2], 10);
      const modifier = match[3] ? match[3].toUpperCase() : null;
      if (modifier === 'PM' && hours < 12) hours += 12;
      if (modifier === 'AM' && hours === 12) hours = 0;
      return hours * 60 + minutes;
    };

    const openMinutes = parseTime(parts[0]);
    const closeMinutes = parseTime(parts[1]);
    const currentMinutes = referenceDate.getHours() * 60 + referenceDate.getMinutes();

    if (openMinutes !== null && closeMinutes !== null) {
      if (currentMinutes >= openMinutes && currentMinutes <= closeMinutes) {
        return 'OPEN';
      } else {
        return 'CLOSED';
      }
    }
  }

  return 'OPEN';
};

exports.computeLiveStatus = computeLiveStatus;

exports.getAllClubs = async (req, res, next) => {
  try {
    const { includePartners } = req.query;

    if (mongoose.connection.readyState === 1) {
      // QNOX Official Visitor Website shows strictly company-owned clubs only
      let publicFilter = {
        $or: [
          { isCompanyOwned: true },
          { gymType: 'Company-Owned' },
        ],
        isActive: { $ne: false },
      };

      if (includePartners === 'true') {
        publicFilter = {
          $or: [
            { isCompanyOwned: true, isActive: { $ne: false } },
            { gymType: 'Company-Owned', isActive: { $ne: false } },
            {
              verificationStatus: { $in: ['APPROVED', 'ACTIVE'] },
              operationalStatus: 'ACTIVE',
              publicationStatus: 'PUBLISHED',
              isActive: { $ne: false },
            },
          ],
        };
      }

      const clubs = await Club.find(publicFilter).sort({ createdAt: 1 });
      if (clubs && clubs.length > 0) {
        const enrichedClubs = clubs.map((c) => {
          const clubObj = c.toObject();
          clubObj.liveStatus = computeLiveStatus(c);
          return clubObj;
        });

        return res.status(200).json({
          success: true,
          source: 'database',
          count: enrichedClubs.length,
          data: enrichedClubs,
        });
      }
    }

    const fallbackEnriched = inMemoryClubs
      .filter((c) => c.isActive !== false)
      .map((c) => ({
        ...c,
        liveStatus: computeLiveStatus(c),
      }));

    return res.status(200).json({
      success: true,
      source: 'memory-fallback',
      count: fallbackEnriched.length,
      data: fallbackEnriched,
    });
  } catch (error) {
    const fallbackEnriched = inMemoryClubs
      .filter((c) => c.isActive !== false)
      .map((c) => ({
        ...c,
        liveStatus: computeLiveStatus(c),
      }));

    return res.status(200).json({
      success: true,
      source: 'memory-fallback',
      count: fallbackEnriched.length,
      data: fallbackEnriched,
    });
  }
};

exports.getClubBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;
    let club = await Club.findOne({ slug });
    if (!club) {
      club = inMemoryClubs.find((c) => c.slug === slug);
    }
    if (!club) {
      return res.status(404).json({
        success: false,
        message: `Sanctuary '${slug}' not found in QNOX portfolio`,
      });
    }

    // Ensure non-company branches are published before serving publicly
    if (!club.isCompanyOwned) {
      const isApproved = club.verificationStatus === 'APPROVED' || club.verificationStatus === 'ACTIVE';
      const isOperActive = club.operationalStatus === 'ACTIVE';
      const isPublished = club.publicationStatus === 'PUBLISHED';
      if (!isApproved || !isOperActive || !isPublished) {
        return res.status(404).json({
          success: false,
          message: `Sanctuary '${slug}' is currently undergoing verification or private setup.`,
        });
      }
    }

    const clubObj = typeof club.toObject === 'function' ? club.toObject() : { ...club };
    clubObj.liveStatus = computeLiveStatus(club);

    return res.status(200).json({
      success: true,
      data: clubObj,
    });
  } catch (error) {
    const club = inMemoryClubs.find((c) => c.slug === req.params.slug);
    if (club) {
      const clubObj = { ...club, liveStatus: computeLiveStatus(club) };
      return res.status(200).json({ success: true, data: clubObj });
    }
    next(error);
  }
};

exports.createClub = async (req, res, next) => {
  try {
    const newClub = await Club.create(req.body);
    return res.status(201).json({
      success: true,
      message: 'New QNOX sanctuary commissioned successfully',
      data: newClub,
    });
  } catch (error) {
    inMemoryClubs.push(req.body);
    return res.status(201).json({
      success: true,
      message: 'New QNOX sanctuary commissioned (in-memory mode)',
      data: req.body,
    });
  }
};

exports.updateClub = async (req, res, next) => {
  try {
    const club = await Club.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!club) {
      return res.status(404).json({
        success: false,
        message: 'Sanctuary record not found.',
      });
    }
    return res.status(200).json({
      success: true,
      message: 'Sanctuary details updated successfully.',
      data: club,
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteClub = async (req, res, next) => {
  try {
    const club = await Club.findByIdAndDelete(req.params.id);
    if (!club) {
      return res.status(404).json({
        success: false,
        message: 'Sanctuary record not found.',
      });
    }
    return res.status(200).json({
      success: true,
      message: 'Sanctuary removed from QNOX portfolio.',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get Branch Manager's Assigned Branch & Operational Stats
// @route   GET /api/clubs/my-branch
// @access  Private (Branch Manager, Receptionist, Admin)
exports.getMyBranch = async (req, res, next) => {
  try {
    const branchId = req.user.assignedBranch || req.user.homeClub;
    if (!branchId) {
      return res.status(404).json({
        success: false,
        message: 'No branch is currently assigned to your account.',
      });
    }

    const club = await Club.findById(branchId).populate('assignedManager organization');
    if (!club) {
      return res.status(404).json({ success: false, message: 'Assigned branch not found.' });
    }

    const User = require('../models/User');
    const Attendance = require('../models/Attendance');

    const [membersCount, todayAttendance] = await Promise.all([
      User.countDocuments({ homeClub: club._id, role: 'Gym Member' }),
      Attendance.countDocuments({
        club: club._id,
        status: 'Approved',
        createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        branch: club,
        stats: {
          membersCount,
          todayAttendance,
          currentOccupancy: club.currentOccupancy || 0,
          capacity: club.capacity || 150,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Assign Branch Manager to a Branch
// @route   POST /api/clubs/assign-manager
// @access  Private (Super Admin)
exports.assignBranchManager = async (req, res, next) => {
  try {
    const { branchId, managerId } = req.body;
    const club = await Club.findById(branchId);
    if (!club) return res.status(404).json({ success: false, message: 'Branch not found.' });

    const User = require('../models/User');
    const manager = await User.findById(managerId);
    if (!manager) return res.status(404).json({ success: false, message: 'User not found.' });

    manager.role = 'Branch Manager';
    manager.assignedBranch = club._id;
    manager.assignedBranchName = club.name;
    await manager.save();

    club.assignedManager = manager._id;
    club.assignedManagerName = manager.name;
    club.assignedManagerEmail = manager.email;
    await club.save();

    return res.status(200).json({
      success: true,
      message: `${manager.name} successfully appointed as Branch Manager for ${club.name}.`,
      data: { club, manager },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get Gym Public Profile & Membership Plans for Dedicated Visitor Page
// @route   GET /api/clubs/public/:identifier
// @access  Public
exports.getGymPublicProfile = async (req, res, next) => {
  try {
    const { identifier } = req.params;
    const mongoose = require('mongoose');
    const Organization = require('../models/Organization');
    const OrganizationSubscription = require('../models/OrganizationSubscription');
    let club = null;

    if (mongoose.Types.ObjectId.isValid(identifier)) {
      club = await Club.findById(identifier).populate({
        path: 'organization',
        populate: { path: 'subscription' },
      });
    }

    if (!club) {
      const cleanIdent = identifier.toLowerCase().trim();
      const candidateNorm = identifier.replace(/[-_]/g, ' ').trim();
      const flexRegex = new RegExp(identifier.replace(/[-_]/g, '.*'), 'i');
      club = await Club.findOne({
        $or: [
          { subdomain: cleanIdent },
          { slug: cleanIdent },
          { slug: flexRegex },
          { name: new RegExp(`^${candidateNorm}$`, 'i') },
          { name: flexRegex },
          { displayName: flexRegex },
        ],
      }).populate({
        path: 'organization',
        populate: { path: 'subscription' },
      });
    }

    if (!club) {
      const cleanTarget = identifier.toLowerCase().replace(/[-_]/g, ' ');
      club = inMemoryClubs.find(
        (c) =>
          c.slug === identifier.toLowerCase() ||
          c.id === identifier ||
          (c.name && c.name.toLowerCase().includes(cleanTarget))
      );
    }

    if (!club) {
      return res.status(404).json({
        success: false,
        message: `Gym '${identifier}' not found in QNOX ecosystem.`,
      });
    }

    const clubObj = typeof club.toObject === 'function' ? club.toObject() : { ...club };
    clubObj.liveStatus = computeLiveStatus(club);

    // Evaluate Super Admin Approval, SaaS Subscription & System Publication Gating
    let isApproved = true;
    let isSubscribed = true;
    let isPublished = club.publicationStatus === 'PUBLISHED';
    let gatingReason = '';

    if (!club.isCompanyOwned) {
      // 1. Super Admin Approval Check
      isApproved = club.verificationStatus === 'APPROVED' || club.verificationStatus === 'ACTIVE';

      // 2. Super Admin SaaS Platform Subscription & Expiry Check
      if (club.organization) {
        const org = club.organization;
        const sub = org.subscription;
        const now = new Date();

        // Auto-expire lazily if subscription period has lapsed (preserves all gym & member data)
        if (sub && sub.status === 'Active' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) <= now) {
          sub.status = 'Expired';
          sub.history.push({
            action: 'Auto-Expired',
            planName: sub.planName,
            note: 'Subscription validity period expired. Paid features and public storefront paused.',
          });
          await sub.save();
          org.subscriptionStatus = 'EXPIRED';
          org.status = 'Expired';
          await org.save();
        }

        const isPeriodValid = sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd) > now : false;
        const subDocActive = Boolean(sub && sub.status === 'Active' && isPeriodValid);
        const orgNotSuspendedOrExpired = org.subscriptionStatus !== 'SUSPENDED' && org.subscriptionStatus !== 'EXPIRED' && org.status !== 'Suspended' && org.status !== 'Expired';
        isSubscribed = org.type === 'SaaS-Partner'
          ? (subDocActive && orgNotSuspendedOrExpired)
          : ((org.subscriptionStatus === 'ACTIVE' || org.status === 'Active' || subDocActive) && orgNotSuspendedOrExpired);
      } else {
        // Without organization binding, subscription cannot be verified
        isSubscribed = false;
      }

      if (!isApproved && !isSubscribed) {
        gatingReason = 'Awaiting Super Admin Approval and Active SaaS Subscription.';
      } else if (!isApproved) {
        gatingReason = 'Awaiting Super Admin Facility Verification & Pre-Approval.';
      } else if (!isSubscribed) {
        gatingReason = club.organization?.subscriptionStatus === 'EXPIRED'
          ? 'Partner Gym SaaS subscription expired. Public check-ins and checkout are paused until renewed.'
          : 'Awaiting Active SaaS Platform Subscription.';
      } else if (!isPublished) {
        gatingReason = 'Awaiting required website details completion and final publication check.';
      }
    }

    const isPreviewMode = req.query.preview === 'true';
    const isFullyUnlocked = isApproved && isSubscribed && (isPublished || isPreviewMode);

    const MembershipPlan = require('../models/MembershipPlan');
    const Trainer = require('../models/Trainer');

    // 1. Dedicated Plans for this Gym (Gym Owner custom plans first, else partner fallback)
    let plans = [];
    if (club.isCompanyOwned) {
      plans = await MembershipPlan.find({
        isActive: true,
        code: { $in: ['METROPOLITAN', 'OBSIDIAN_BLACK', 'OBSIDIAN'] },
      });
    } else {
      const orgId = club.organization?._id || club.organization;
      if (orgId) {
        plans = await MembershipPlan.find({
          organization: orgId,
          isActive: true,
        }).sort({ createdAt: 1 });
      }
      if (!plans || plans.length === 0) {
        plans = await MembershipPlan.find({
          isActive: true,
          code: { $in: ['PARTNER_STANDARD', 'PARTNER_VIP'] },
        });
      }
    }

    // 2. Dedicated Trainers belonging ONLY to this gym / organization
    let trainers = [];
    try {
      if (club.isCompanyOwned) {
        trainers = await Trainer.find({
          isActive: true,
          $or: [
            { clubs: { $regex: new RegExp(club.name, 'i') } },
            { branch: club._id },
          ],
        }).sort({ createdAt: -1 });
      } else {
        const orgId = club.organization?._id || club.organization;
        const trainerQuery = {
          isActive: true,
          $or: [
            ...(orgId ? [{ organization: orgId }] : []),
            { branch: club._id },
            { clubs: { $regex: new RegExp(club.name, 'i') } },
          ],
        };
        trainers = await Trainer.find(trainerQuery).sort({ createdAt: -1 });
      }
    } catch (tErr) {
      console.warn('Trainer query error in getGymPublicProfile:', tErr.message);
    }

    // 3. Other Branches belonging ONLY to this Gym Owner's organization
    let sisterBranches = [];
    try {
      const orgId = club.organization?._id || club.organization;
      if (!club.isCompanyOwned && orgId) {
        sisterBranches = await Club.find({
          organization: orgId,
          _id: { $ne: club._id },
          verificationStatus: { $in: ['APPROVED', 'ACTIVE'] },
          isActive: { $ne: false },
        }).select('name slug address city state phone heroImage status openingHours');
      }
    } catch (bErr) {
      console.warn('Sister branches query error in getGymPublicProfile:', bErr.message);
    }

    return res.status(200).json({
      success: true,
      data: {
        gym: clubObj,
        plans,
        trainers,
        sisterBranches,
        accessStatus: {
          isFullyUnlocked,
          isApproved,
          isSubscribed,
          isPublished,
          isPreviewMode,
          websiteUrl: clubObj.websiteUrl || `https://${clubObj.subdomain || clubObj.slug}.qnox.com`,
          gatingReason,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};
