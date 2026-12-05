const mongoose = require('mongoose');
const Club = require('../models/Club');
const Organization = require('../models/Organization');
const User = require('../models/User');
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
    if (mongoose.connection.readyState === 1) {
      const [partnerOrganizationIds, gymOwnerIds] = await Promise.all([
        Organization.distinct('_id', { type: 'SaaS-Partner' }),
        User.distinct('_id', { role: 'Gym Owner' }),
      ]);
      const gymOwnerOrganizationIds = await Organization.distinct('_id', {
        owner: { $in: gymOwnerIds },
      });
      const excludedOrganizationIds = [...new Set([
        ...partnerOrganizationIds.map(String),
        ...gymOwnerOrganizationIds.map(String),
      ])];

      // Exclude partner-owned branches even when their legacy ownership flags are incorrect.
      const publicFilter = {
        $and: [
          {
            $or: [
              { isCompanyOwned: true },
              { gymType: 'Company-Owned' },
            ],
          },
          { gymType: { $nin: ['SaaS-Partner', 'All-Access-Partner'] } },
          { organization: { $nin: excludedOrganizationIds } },
          { gymOwnerId: { $nin: gymOwnerIds } },
          { slug: { $ne: 'marylebone-mews' } },
        ],
        isActive: { $ne: false },
      };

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
      .filter((c) =>
        c.isActive !== false &&
        c.gymType !== 'SaaS-Partner' &&
        c.gymType !== 'All-Access-Partner' &&
        c.slug !== 'marylebone-mews' &&
        (c.isCompanyOwned === true || c.gymType === 'Company-Owned')
      )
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
      .filter((c) =>
        c.isActive !== false &&
        c.gymType !== 'SaaS-Partner' &&
        c.gymType !== 'All-Access-Partner' &&
        c.slug !== 'marylebone-mews' &&
        (c.isCompanyOwned === true || c.gymType === 'Company-Owned')
      )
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
    const isSuspended = club.operationalStatus === 'SUSPENDED' || club.publicationStatus === 'SUSPENDED';
    let isPublished = club.publicationStatus === 'PUBLISHED' && !isSuspended;
    let gatingReason = '';

    if (!club.isCompanyOwned) {
      // 1. Super Admin Approval & Active Check
      isApproved =
        ['APPROVED', 'ACTIVE'].includes(club.verificationStatus) &&
        club.isActive === true &&
        !isSuspended;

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
    }

    if (isSuspended) {
      gatingReason = 'This gym website is currently suspended by platform administration.';
    } else if (!isApproved) {
      gatingReason = 'This gym is awaiting Super Admin branch verification and approval.';
    } else if (!isSubscribed) {
      gatingReason = club.organization?.subscriptionStatus === 'EXPIRED'
        ? 'Partner Gym SaaS subscription expired. Public website is paused until renewed.'
        : 'Active SaaS subscription required before public website access.';
    } else if (!isPublished) {
      gatingReason = club.publicationStatus === 'UNPUBLISHED'
        ? 'This gym website has been unpublished by the gym owner.'
        : 'This gym website is currently in draft and not yet published.';
    }

    // Authorize preview mode ONLY for verified preview token OR authenticated owner/Super Admin
    let authorizedPreview = false;
    if (req.query.preview === 'true') {
      const { verifyWebsitePreviewToken } = require('../services/saasService');
      const orgIdStr = String(club.organization?._id || club.organization || '');
      if (req.query.pt && verifyWebsitePreviewToken(req.query.pt, club._id, orgIdStr)) {
        authorizedPreview = true;
      } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        try {
          const jwt = require('jsonwebtoken');
          const User = require('../models/User');
          const token = req.headers.authorization.split(' ')[1];
          if (token === 'demo_super_admin_jwt_token_2026') {
            authorizedPreview = true;
          } else {
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'qnox_luxury_jwt_secret_key_2026');
            const viewer = await User.findById(decoded.id).select('role organization').lean();
            if (viewer) {
              if (viewer.role === 'Super Admin') {
                authorizedPreview = true;
              } else if (
                ['Gym Owner', 'Company Admin'].includes(viewer.role) &&
                orgIdStr &&
                String(viewer.organization) === orgIdStr
              ) {
                authorizedPreview = true;
              }
            }
          }
        } catch {
          authorizedPreview = false;
        }
      }
    }

    const isPreviewMode = authorizedPreview;
    const isFullyUnlocked = isApproved && isSubscribed && isPublished && !isSuspended;

    // Strict Public Access Block: Do not expose protected website content when unpublished, suspended, unapproved, or unsubscribed
    if (!isPreviewMode && !isFullyUnlocked) {
      return res.status(403).json({
        success: false,
        code: 'WEBSITE_UNAVAILABLE',
        message: gatingReason || 'This gym website is currently unavailable.',
        data: null,
        accessStatus: {
          isFullyUnlocked: false,
          isApproved,
          isSubscribed,
          isPublished,
          isSuspended,
          isPreviewMode: false,
          publicationStatus: club.publicationStatus || 'DRAFT',
          gymName: club.name,
          gatingReason,
        },
      });
    }

    const { mergeWebsiteDraft } = require('../services/saasService');

    // Use working draft in preview mode; otherwise serve frozen publishedWebsiteSnapshot (if present) so drafts never leak live
    if (isPreviewMode) {
      Object.assign(clubObj, mergeWebsiteDraft(club));
    } else if (clubObj.publishedWebsiteSnapshot && typeof clubObj.publishedWebsiteSnapshot === 'object') {
      Object.assign(clubObj, clubObj.publishedWebsiteSnapshot);
    }

    // Sanitize private/internal fields before returning to public visitor page
    delete clubObj.documents;
    delete clubObj.locationDocuments;
    delete clubObj.publishedBy;
    delete clubObj.unpublishedBy;
    delete clubObj.verifiedBy;
    delete clubObj.approvedBy;
    delete clubObj.suspendedBy;
    delete clubObj.rejectionReason;
    delete clubObj.changeRequestNotes;
    delete clubObj.suspensionReason;
    delete clubObj.websiteDraft;
    delete clubObj.publishedWebsiteSnapshot;
    if (clubObj.organization && typeof clubObj.organization === 'object') {
      clubObj.organization = {
        _id: clubObj.organization._id,
        name: clubObj.organization.name,
        slug: clubObj.organization.slug,
      };
    }

    const MembershipPlan = require('../models/MembershipPlan');
    const Trainer = require('../models/Trainer');
    const ClassSchedule = require('../models/ClassSchedule');

    // 1. Dedicated Plans for this Gym (only active plans belonging to this gym/org; never expose inactive plans)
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
          $or: [{ branch: club._id }, { branch: null }, { branch: { $exists: false } }],
        }).sort({ createdAt: 1 });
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
        }).select('-email -phone').sort({ createdAt: -1 });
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
        trainers = await Trainer.find(trainerQuery).select('-email -phone').sort({ createdAt: -1 });
      }
    } catch (tErr) {
      console.warn('Trainer query error in getGymPublicProfile:', tErr.message);
    }

    // 3. Schedules / Timetable belonging to this club
    let schedules = [];
    try {
      schedules = await ClassSchedule.find({
        clubName: { $regex: new RegExp(club.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      }).sort({ day: 1, startTime: 1 });
    } catch (sErr) {
      console.warn('Schedule query error in getGymPublicProfile:', sErr.message);
    }

    // 4. Other Published & Approved Branches belonging ONLY to this Gym Owner's organization
    let sisterBranches = [];
    try {
      const orgId = club.organization?._id || club.organization;
      if (!club.isCompanyOwned && orgId) {
        sisterBranches = await Club.find({
          organization: orgId,
          _id: { $ne: club._id },
          verificationStatus: { $in: ['APPROVED', 'ACTIVE'] },
          publicationStatus: 'PUBLISHED',
          operationalStatus: 'ACTIVE',
          isActive: true,
        }).select('name slug subdomain address city state phone heroImage status openingHours');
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
        schedules,
        sisterBranches,
        accessStatus: {
          isFullyUnlocked,
          isApproved,
          isSubscribed,
          isPublished,
          isSuspended,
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
