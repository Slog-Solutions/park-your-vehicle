import { sanitizeHtml } from '../utils/cryptoHelper.js';
import TermsAndConditions from '../models/TermsAndConditions.js';
import { clearCachePattern } from '../middlewares/cache.js';
import { logger } from '../utils/logger.js';

const VALID_TYPES = ['buyer', 'seller', 'customer_care'];

// GET /api/terms-conditions/latest
export const getLatestPublishedTerms = async (req, res) => {
  try {
    const { type = 'buyer' } = req.query;
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid document type.' });
    }

    const terms = await TermsAndConditions.findOne({ status: 'published', type })
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .populate('publishedBy', 'name email')
      .lean();

    if (!terms) {
      return res.status(404).json({
        success: false,
        message: `No published Terms & Conditions found for ${type}.`,
      });
    }

    return res.status(200).json({
      success: true,
      data: terms,
    });
  } catch (error) {
    logger.error('getLatestPublishedTerms error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch terms & conditions.',
      error: error.message,
    });
  }
};

// GET /api/admin/terms-conditions/draft
export const getCurrentDraft = async (req, res) => {
  try {
    const { type = 'buyer' } = req.query;
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid document type.' });
    }

    const draft = await TermsAndConditions.findOne({ status: 'draft', type })
      .sort({ version: -1 })
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email');

    return res.status(200).json({
      success: true,
      data: draft || null,
    });
  } catch (error) {
    logger.error('getCurrentDraft error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch current draft.',
      error: error.message,
    });
  }
};

// POST /api/admin/terms-conditions
export const createTermsDraft = async (req, res) => {
  try {
    const { title, content, type = 'buyer' } = req.body;

    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid document type.' });
    }
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Title is required.' });
    }
    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, message: 'Content is required.' });
    }

    // Check if a draft already exists for this type
    const existingDraft = await TermsAndConditions.findOne({ status: 'draft', type });
    if (existingDraft) {
      return res.status(400).json({
        success: false,
        message: `A draft already exists for ${type}. Please update the existing draft or publish it first.`,
        data: existingDraft,
      });
    }

    // Determine the next version number for this type
    const latestVersionDoc = await TermsAndConditions.findOne({ type }).sort({ version: -1 });
    const nextVersion = latestVersionDoc ? latestVersionDoc.version + 1 : 1;

    const newDraft = new TermsAndConditions({
      title: title.trim(),
      content: sanitizeHtml(content.trim()),
      version: nextVersion,
      status: 'draft',
      type,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    await newDraft.save();

    return res.status(201).json({
      success: true,
      message: 'Draft created successfully.',
      data: newDraft,
    });
  } catch (error) {
    logger.error('createTermsDraft error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create terms draft.',
      error: error.message,
    });
  }
};

// PUT /api/admin/terms-conditions/:id
export const updateTerms = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Title is required.' });
    }
    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, message: 'Content is required.' });
    }

    const terms = await TermsAndConditions.findById(id);
    if (!terms) {
      return res.status(404).json({ success: false, message: 'Terms document not found.' });
    }

    if (terms.status === 'published') {
      return res.status(400).json({
        success: false,
        message: 'Cannot edit a published version. Please create a new draft instead.',
      });
    }

    terms.title = title.trim();
    terms.content = sanitizeHtml(content.trim());
    terms.updatedBy = req.user._id;

    await terms.save();
    await clearCachePattern('legal:terms*');

    return res.status(200).json({
      success: true,
      message: 'Draft updated successfully.',
      data: terms,
    });
  } catch (error) {
    logger.error('updateTerms error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update terms draft.',
      error: error.message,
    });
  }
};

// PATCH /api/admin/terms-conditions/:id/publish
export const publishTerms = async (req, res) => {
  try {
    const { id } = req.params;

    const terms = await TermsAndConditions.findById(id);
    if (!terms) {
      return res.status(404).json({ success: false, message: 'Terms document not found.' });
    }

    if (!terms.content || !terms.content.trim()) {
      return res.status(400).json({ success: false, message: 'Empty content cannot be published.' });
    }

    // Step 1: Unpublish all other versions of the same type
    await TermsAndConditions.updateMany(
      { _id: { $ne: id }, type: terms.type, status: 'published' },
      { $set: { status: 'draft' } }
    );

    // Step 2: Publish the current version
    terms.status = 'published';
    terms.publishedAt = new Date();
    terms.publishedBy = req.user._id;
    terms.updatedBy = req.user._id;

    await terms.save();

    const populatedTerms = await TermsAndConditions.findById(id)
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .populate('publishedBy', 'name email');

    return res.status(200).json({
      success: true,
      message: `Version v${terms.version} published successfully!`,
      data: populatedTerms,
    });
  } catch (error) {
    logger.error('publishTerms error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to publish terms.',
      error: error.message,
    });
  }
};

// GET /api/admin/terms-conditions/history
export const getVersionHistory = async (req, res) => {
  try {
    const { type = 'buyer' } = req.query;
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid document type.' });
    }

    const history = await TermsAndConditions.find({ type })
      .sort({ version: -1 })
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .populate('publishedBy', 'name email');

    return res.status(200).json({
      success: true,
      data: history,
    });
  } catch (error) {
    logger.error('getVersionHistory error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch version history.',
      error: error.message,
    });
  }
};
