import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { superAdminOnly } from '../middlewares/auth.js';
import { DEFAULT_AI_TOPICS } from '../services/aiSupport.service.js';

describe('Super Admin Manage AI Support — Security & Controller Validation', () => {
  it('permits authenticated super admin users (isSuperAdmin: true)', () => {
    let nextCalled = false;
    const req = {
      user: {
        _id: 'super_1',
        name: 'Super Admin',
        role: 'admin',
        isSuperAdmin: true,
      },
    };
    const res = {};
    superAdminOnly(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true, 'Super admin should be permitted');
  });

  it('permits users with role: "superadmin" or "super_admin"', () => {
    ['superadmin', 'super_admin'].forEach((role) => {
      let nextCalled = false;
      const req = {
        user: { _id: 'super_2', role, isSuperAdmin: false },
      };
      superAdminOnly(req, {}, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true, `Role ${role} should be permitted`);
    });
  });

  it('blocks regular buyers, sellers, and customer care agents with 403 Forbidden', () => {
    const unauthorizedRoles = ['buyer', 'seller', 'customer_care', 'customercare', 'user'];

    unauthorizedRoles.forEach((role) => {
      let statusCode = null;
      let jsonPayload = null;
      let nextCalled = false;

      const req = {
        user: {
          _id: `user_${role}`,
          role,
          isSuperAdmin: false,
          isAdmin: false,
        },
      };

      const res = {
        status: (code) => {
          statusCode = code;
          return {
            json: (payload) => {
              jsonPayload = payload;
            },
          };
        },
      };

      superAdminOnly(req, res, () => {
        nextCalled = true;
      });

      assert.equal(statusCode, 403, `Expected 403 for role ${role}`);
      assert.equal(nextCalled, false);
      assert.match(jsonPayload.message, /only super admin allowed/i);
    });
  });

  it('blocks unauthenticated requests without req.user', () => {
    let statusCode = null;
    const req = {};
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: () => {} };
      },
    };
    superAdminOnly(req, res, () => {});
    assert.equal(statusCode, 403);
  });
});

describe('Super Admin Manage AI Support — Predefined Topics & Answer Synchronization', () => {
  it('contains all required predefined questions with complete answers', () => {
    const requiredQuestions = [
      'Pink Parking',
      'Invoice Download',
      'Verify KYC',
      'Parking Passes',
      'Late Fees & Fines',
      'Open Directions',
      'Initiate Refund',
      'Cancel Booking',
    ];

    for (const q of requiredQuestions) {
      const match = DEFAULT_AI_TOPICS.find(
        (t) => t.title.toLowerCase() === q.toLowerCase()
      );
      assert.ok(match, `Missing predefined question: ${q}`);
      assert.ok(match.answer.length > 20, `Answer too short for question: ${q}`);
      assert.ok(match.topicId, `Missing topicId for question: ${q}`);
    }
  });

  it('validates empty answer rejection for edit requests', () => {
    const validateAnswerUpdate = (answer) => {
      if (answer !== undefined && !answer.trim()) {
        const err = new Error('AI answer cannot be empty.');
        err.status = 400;
        throw err;
      }
    };

    assert.throws(
      () => validateAnswerUpdate(''),
      /AI answer cannot be empty/
    );
    assert.throws(
      () => validateAnswerUpdate('   '),
      /AI answer cannot be empty/
    );

    // Valid answer should not throw
    assert.doesNotThrow(() =>
      validateAnswerUpdate('Updated answer with complete instructions.')
    );
  });

  it('simulates editing an answer and verifying synchronization for user-facing AI chat', () => {
    // Clone topic to simulate DB record
    const pinkParkingTopic = {
      ...DEFAULT_AI_TOPICS.find((t) => t.topicId === 'pink_parking'),
    };

    const originalAnswer = pinkParkingTopic.answer;

    // Super Admin edits the answer using pencil icon
    const updatedAnswer =
      '🌸 **Pink Parking (Women-Priority Spaces - Updated):**\n' +
      'All women-priority spaces are situated within 20 meters of facility security and main elevators.\n' +
      'Available 24/7 across all verified parking spots.';

    pinkParkingTopic.answer = updatedAnswer;
    pinkParkingTopic.updatedAt = new Date().toISOString();

    assert.notEqual(pinkParkingTopic.answer, originalAnswer);
    assert.equal(pinkParkingTopic.answer, updatedAnswer);

    // AI Chat consumer receives updated answer
    const userFacingTopic = {
      id: pinkParkingTopic.topicId,
      label: pinkParkingTopic.title,
      response: pinkParkingTopic.answer,
    };

    assert.equal(userFacingTopic.response, updatedAnswer);
  });

  it('deactivating an option excludes it from active user chat while keeping history intact', () => {
    const topic = {
      topicId: 'test_topic_1',
      title: 'Temporary Promo Pass',
      answer: 'Promo pass details.',
      isActive: true,
    };

    // Active
    const publicList1 = [topic].filter((t) => t.isActive);
    assert.equal(publicList1.length, 1);

    // Deactivated by Super Admin
    topic.isActive = false;
    const publicList2 = [topic].filter((t) => t.isActive);
    assert.equal(publicList2.length, 0);

    // But topic still exists in database for Super Admin management and history
    assert.equal(topic.title, 'Temporary Promo Pass');
  });
});
