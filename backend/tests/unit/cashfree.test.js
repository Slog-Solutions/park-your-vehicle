import { describe, it, expect, vi, beforeEach } from 'vitest';
import cashfree from '../../config/cashfree.js';
import {
  createCashfreeOrder,
  fetchCashfreeOrderPayments,
  verifyCashfreeWebhookSignature,
} from '../../services/payment.service.js';

describe('Cashfree Service Unit Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('createCashfreeOrder formats parameters and delegates to cashfree.PGCreateOrder', async () => {
    const mockOrderResponse = {
      data: {
        cf_order_id: 1001,
        order_id: 'cf_test_123',
        payment_session_id: 'session_mock_123',
        order_status: 'ACTIVE',
      },
    };

    vi.spyOn(cashfree, 'PGCreateOrder').mockResolvedValue(mockOrderResponse);

    const result = await createCashfreeOrder({
      orderId: 'cf_test_123',
      amountRupees: 150.5,
      currency: 'INR',
      customer: {
        id: 'cust_1',
        name: 'John Doe',
        email: 'john@example.com',
        phone: '9876543210',
      },
      returnUrl: 'http://localhost:5173/return',
      notifyUrl: 'http://localhost:5000/webhook',
      notes: { bookingId: 'b_123' },
    });

    expect(cashfree.PGCreateOrder).toHaveBeenCalledTimes(1);
    expect(cashfree.PGCreateOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        order_id: 'cf_test_123',
        order_amount: 150.5,
        order_currency: 'INR',
        customer_details: expect.objectContaining({
          customer_id: 'cust_1',
          customer_email: 'john@example.com',
          customer_phone: '9876543210',
        }),
      })
    );
    expect(result.payment_session_id).toBe('session_mock_123');
  });

  it('fetchCashfreeOrderPayments fetches payment status from Cashfree', async () => {
    const mockPayments = {
      data: [
        {
          payment_status: 'SUCCESS',
          cf_payment_id: 999111,
          payment_amount: 150.5,
        },
      ],
    };

    vi.spyOn(cashfree, 'PGOrderFetchPayments').mockResolvedValue(mockPayments);

    const result = await fetchCashfreeOrderPayments('cf_test_123');
    expect(cashfree.PGOrderFetchPayments).toHaveBeenCalledWith('cf_test_123');
    expect(result[0].payment_status).toBe('SUCCESS');
    expect(result[0].cf_payment_id).toBe(999111);
  });

  it('verifyCashfreeWebhookSignature returns false on missing inputs', () => {
    expect(verifyCashfreeWebhookSignature({})).toBe(false);
    expect(verifyCashfreeWebhookSignature({ signature: 'abc' })).toBe(false);
  });
});

