import * as aiSupportService from '../services/aiSupport.service.js';

// Public: Get all active AI support topics for chat
export const getPublicTopics = async (req, res) => {
  const topics = await aiSupportService.getActiveTopics();
  return res.status(200).json({
    success: true,
    data: topics,
    topics,
  });
};

// Super Admin: Get all AI support topics (active & inactive)
export const getAdminTopics = async (req, res) => {
  const { category, search } = req.query;
  const topics = await aiSupportService.getAllTopicsForAdmin({ category, search });
  return res.status(200).json({
    success: true,
    data: topics,
    topics,
    total: topics.length,
  });
};

// Super Admin: Get single topic
export const getTopic = async (req, res) => {
  const { id } = req.params;
  const topic = await aiSupportService.getTopicById(id);
  if (!topic) {
    return res.status(404).json({ success: false, error: 'AI Support Topic not found.' });
  }
  return res.status(200).json({
    success: true,
    data: topic,
  });
};

// Super Admin: Create new topic
export const createTopic = async (req, res) => {
  const { title, answer, category, requiresBooking, troubleshootingInstructions, escalationGuidance, isActive } =
    req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ success: false, error: 'Question title is required.' });
  }
  if (!answer || !answer.trim()) {
    return res.status(400).json({ success: false, error: 'AI answer is required.' });
  }

  const topic = await aiSupportService.createTopic({
    title,
    answer,
    category,
    requiresBooking,
    troubleshootingInstructions,
    escalationGuidance,
    isActive,
  });

  return res.status(201).json({
    success: true,
    message: 'AI Support Topic created successfully.',
    data: topic,
    topic,
  });
};

// Super Admin: Update existing topic
export const updateTopic = async (req, res) => {
  const { id } = req.params;
  const { title, answer, category, requiresBooking, troubleshootingInstructions, escalationGuidance, isActive, order } =
    req.body;

  if (title !== undefined && !title.trim()) {
    return res.status(400).json({ success: false, error: 'Question title cannot be empty.' });
  }
  if (answer !== undefined && !answer.trim()) {
    return res.status(400).json({ success: false, error: 'AI answer cannot be empty.' });
  }

  const topic = await aiSupportService.updateTopic(id, {
    title,
    answer,
    category,
    requiresBooking,
    troubleshootingInstructions,
    escalationGuidance,
    isActive,
    order,
  });

  return res.status(200).json({
    success: true,
    message: 'AI Support Topic updated successfully.',
    data: topic,
    topic,
  });
};

// Super Admin: Toggle active/inactive
export const toggleTopic = async (req, res) => {
  const { id } = req.params;
  const topic = await aiSupportService.toggleTopicStatus(id);
  return res.status(200).json({
    success: true,
    message: `Topic "${topic.title}" is now ${topic.isActive ? 'active' : 'inactive'}.`,
    data: topic,
    topic,
  });
};

// Super Admin: Deactivate topic (soft delete / deactivate)
export const deleteTopic = async (req, res) => {
  const { id } = req.params;
  const topic = await aiSupportService.deactivateTopic(id);
  return res.status(200).json({
    success: true,
    message: `Topic "${topic.title}" has been deactivated.`,
    data: topic,
    topic,
  });
};
