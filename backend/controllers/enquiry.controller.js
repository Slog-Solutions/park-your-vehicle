import Enquiry from '../models/Enquiry.js';
import { logger } from '../utils/logger.js';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Public endpoint (optionalAuth) for submitting a Seller or Buyer enquiry from the website.
 * POST /api/enquiries
 */
export const submitEnquiry = async (req, res) => {
  const {
    enquiryType,
    category,
    name,
    email,
    phone,
    city,
    referenceId,
    subject,
    message,
    priority,
    source,
  } = req.body;

  const authUser = req.user || null;
  const userId = authUser?._id || authUser?.id || null;
  const userRole = authUser
    ? authUser.isSuperAdmin
      ? 'superadmin'
      : authUser.isAdmin
        ? 'admin'
        : authUser.role || 'buyer'
    : 'guest';

  const enquiry = await Enquiry.create({
    enquiryType,
    category: category || (enquiryType === 'seller' ? 'first_enquiry' : 'general'),
    name,
    email,
    phone: phone || '',
    city: city || '',
    referenceId: referenceId || '',
    subject,
    message,
    priority: priority || 'medium',
    source: source || 'main_page',
    userId,
    userRole,
    history: [
      {
        action: 'submitted',
        performedBy: {
          userId,
          userName: name,
          role: userRole,
        },
        toStatus: 'new',
        details: `${enquiryType === 'seller' ? 'Seller' : 'Buyer'} enquiry submitted via ${source || 'main_page'}`,
      },
    ],
  });

  // Notify SuperAdmin console in real time if Socket.IO is attached
  try {
    const io = req.app?.get?.('io');
    if (io) {
      io.to('support-admin').emit('new_enquiry', {
        enquiryId: enquiry._id.toString(),
        enquiryNumber: enquiry.enquiryNumber,
        enquiryType: enquiry.enquiryType,
        category: enquiry.category,
        name: enquiry.name,
        email: enquiry.email,
        subject: enquiry.subject,
        status: enquiry.status,
        priority: enquiry.priority,
        createdAt: enquiry.createdAt,
        enquiry,
      });
    }
  } catch (err) {
    logger.warn('[Enquiry] Socket emit failed:', err.message);
  }

  return res.status(201).json({
    success: true,
    message: 'Your enquiry has been submitted successfully. Our team will review it shortly.',
    enquiry,
  });
};

/**
 * Authenticated user endpoint to view their own submitted enquiries.
 * GET /api/enquiries/mine
 */
export const getMyEnquiries = async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const email = req.user?.email ? String(req.user.email).toLowerCase() : null;

  const orClauses = [];
  if (userId) orClauses.push({ userId });
  if (email) orClauses.push({ email });

  if (orClauses.length === 0) {
    return res.json({ success: true, enquiries: [] });
  }

  const enquiries = await Enquiry.find({ $or: orClauses })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return res.json({ success: true, enquiries });
};

/**
 * SuperAdmin: List all seller & buyer enquiries with filters, pagination, and KPI summary.
 * GET /api/enquiries
 */
export const getAdminEnquiries = async (req, res) => {
  const {
    page = 1,
    limit = 15,
    enquiryType = 'all',
    status = 'all',
    priority = 'all',
    category = 'all',
    search = '',
    startDate = '',
    endDate = '',
    sortOrder = 'desc',
  } = req.query;

  const filter = {};
  if (enquiryType && enquiryType !== 'all') {
    filter.enquiryType = enquiryType;
  }
  if (status && status !== 'all') {
    filter.status = status;
  }
  if (priority && priority !== 'all') {
    filter.priority = priority;
  }
  if (category && category !== 'all') {
    filter.category = category;
  }

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) {
      const start = new Date(startDate);
      if (!Number.isNaN(start.getTime())) {
        filter.createdAt.$gte = start;
      }
    }
    if (endDate) {
      const end = new Date(endDate);
      if (!Number.isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }
    if (Object.keys(filter.createdAt).length === 0) {
      delete filter.createdAt;
    }
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { enquiryNumber: regex },
      { name: regex },
      { email: regex },
      { phone: regex },
      { city: regex },
      { referenceId: regex },
      { subject: regex },
      { message: regex },
    ];
  }

  const skip = (page - 1) * limit;
  const sortDirection = sortOrder === 'asc' ? 1 : -1;

  const [enquiries, total, summaryAgg] = await Promise.all([
    Enquiry.find(filter)
      .populate('userId', 'name email phone role')
      .sort({ createdAt: sortDirection })
      .skip(skip)
      .limit(limit)
      .lean(),
    Enquiry.countDocuments(filter),
    Enquiry.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          sellerCount: { $sum: { $cond: [{ $eq: ['$enquiryType', 'seller'] }, 1, 0] } },
          buyerCount: { $sum: { $cond: [{ $eq: ['$enquiryType', 'buyer'] }, 1, 0] } },
          newCount: { $sum: { $cond: [{ $eq: ['$status', 'new'] }, 1, 0] } },
          inReviewCount: { $sum: { $cond: [{ $eq: ['$status', 'in_review'] }, 1, 0] } },
          resolvedCount: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
          closedCount: { $sum: { $cond: [{ $eq: ['$status', 'closed'] }, 1, 0] } },
          sellerNewCount: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$enquiryType', 'seller'] }, { $in: ['$status', ['new', 'in_review']] }] },
                1,
                0,
              ],
            },
          },
          buyerNewCount: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$enquiryType', 'buyer'] }, { $in: ['$status', ['new', 'in_review']] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const rawSummary = summaryAgg?.[0] || {};
  const summary = {
    total: rawSummary.total || 0,
    sellerCount: rawSummary.sellerCount || 0,
    buyerCount: rawSummary.buyerCount || 0,
    newCount: rawSummary.newCount || 0,
    inReviewCount: rawSummary.inReviewCount || 0,
    resolvedCount: rawSummary.resolvedCount || 0,
    closedCount: rawSummary.closedCount || 0,
    sellerNewCount: rawSummary.sellerNewCount || 0,
    buyerNewCount: rawSummary.buyerNewCount || 0,
  };

  return res.json({
    success: true,
    enquiries,
    summary,
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  });
};

/**
 * SuperAdmin: Get single enquiry details.
 * GET /api/enquiries/:id
 */
export const getAdminEnquiryById = async (req, res) => {
  const enquiry = await Enquiry.findById(req.params.id)
    .populate('userId', 'name email phone role kycStatus')
    .lean();

  if (!enquiry) {
    return res.status(404).json({ success: false, message: 'Enquiry not found' });
  }

  return res.json({ success: true, enquiry });
};

/**
 * SuperAdmin: Update enquiry status, priority, adminNotes, or resolutionSummary.
 * PATCH /api/enquiries/:id
 */
export const updateAdminEnquiry = async (req, res) => {
  const enquiry = await Enquiry.findById(req.params.id);
  if (!enquiry) {
    return res.status(404).json({ success: false, message: 'Enquiry not found' });
  }

  const { status, priority, adminNotes, resolutionSummary } = req.body;
  const adminUser = req.user || {};
  const performer = {
    userId: adminUser._id || adminUser.id || null,
    userName: adminUser.name || 'Super Admin',
    role: 'superadmin',
  };

  const historyDetails = [];
  const prevStatus = enquiry.status;

  if (status && status !== enquiry.status) {
    enquiry.status = status;
    historyDetails.push(`Status changed from ${prevStatus} to ${status}`);
    if (status === 'resolved' || status === 'closed') {
      enquiry.resolvedAt = new Date();
    } else {
      enquiry.resolvedAt = null;
    }
  }

  if (priority && priority !== enquiry.priority) {
    historyDetails.push(`Priority changed from ${enquiry.priority} to ${priority}`);
    enquiry.priority = priority;
  }

  if (adminNotes !== undefined && adminNotes !== enquiry.adminNotes) {
    enquiry.adminNotes = adminNotes;
    historyDetails.push('Admin internal notes updated');
  }

  if (resolutionSummary !== undefined && resolutionSummary !== enquiry.resolutionSummary) {
    enquiry.resolutionSummary = resolutionSummary;
    historyDetails.push('Resolution summary updated');
  }

  enquiry.reviewedBy = performer;

  if (historyDetails.length > 0) {
    enquiry.history.push({
      action: status && status !== prevStatus ? 'status_updated' : 'updated',
      performedBy: performer,
      fromStatus: prevStatus,
      toStatus: enquiry.status,
      details: historyDetails.join('; '),
      timestamp: new Date(),
    });
  }

  await enquiry.save();

  return res.json({
    success: true,
    message: 'Enquiry updated successfully',
    enquiry,
  });
};

/**
 * SuperAdmin: Delete an enquiry.
 * DELETE /api/enquiries/:id
 */
export const deleteAdminEnquiry = async (req, res) => {
  const deleted = await Enquiry.findByIdAndDelete(req.params.id);
  if (!deleted) {
    return res.status(404).json({ success: false, message: 'Enquiry not found' });
  }

  return res.json({
    success: true,
    message: 'Enquiry deleted successfully',
  });
};
