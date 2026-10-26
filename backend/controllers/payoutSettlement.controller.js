// backend/controllers/payoutSettlement.controller.js
import xlsx from 'xlsx';
import * as settlementService from '../services/payoutSettlement.service.js';

function parseVendorIds(body) {
  if (body?.all === true) return { all: true, vendorIds: [] };
  const vendorIds = Array.isArray(body?.vendorIds) ? body.vendorIds : [];
  return { all: false, vendorIds };
}

export const previewSettlement = async (req, res) => {
  try {
    const all = req.query.all === 'true';
    const vendorIds = req.query.vendorIds
      ? String(req.query.vendorIds).split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const result = await settlementService.previewSettlement({
      vendorIds,
      all,
      window: req.query.window,
      from: req.query.from,
      to: req.query.to,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const processSettlement = async (req, res) => {
  try {
    const { all, vendorIds } = parseVendorIds(req.body);
    const result = await settlementService.processSettlement({
      vendorIds,
      all,
      window: req.body.window,
      from: req.body.from,
      to: req.body.to,
      note: req.body.note,
      paymentMethod: req.body.paymentMethod,
      user: req.user,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const confirmSettlement = async (req, res) => {
  try {
    const result = await settlementService.confirmSettlement({
      batchId: req.params.batchId,
      user: req.user,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const cancelSettlement = async (req, res) => {
  try {
    const result = await settlementService.cancelSettlement({
      batchId: req.params.batchId,
      user: req.user,
      reason: req.body?.reason,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const listSettlements = async (req, res) => {
  try {
    const result = await settlementService.listSettlements({
      page: req.query.page,
      limit: req.query.limit,
      vendorId: req.query.vendorId,
      status: req.query.status,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const getSellerBalance = async (req, res) => {
  try {
    const result = await settlementService.getSellerBalance({ sellerId: req.user._id });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const getSellerSettlementHistory = async (req, res) => {
  try {
    const result = await settlementService.getSellerSettlementHistory({
      sellerId: req.user._id,
      page: req.query.page,
      limit: req.query.limit,
      status: req.query.status,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const getSellerBankDetails = async (req, res) => {
  try {
    const result = await settlementService.getSellerBankDetails({ sellerId: req.user._id });
    return res.status(200).json({ success: true, bankDetails: result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const updateSellerBankDetails = async (req, res) => {
  try {
    const result = await settlementService.updateSellerBankDetails({
      sellerId: req.user._id,
      accountHolderName: req.body.accountHolderName,
      accountNumber: req.body.accountNumber,
      ifscCode: req.body.ifscCode,
      bankName: req.body.bankName,
      upiId: req.body.upiId,
    });
    return res.status(200).json({ success: true, bankDetails: result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const getSellerSettlementBookings = async (req, res) => {
  try {
    const result = await settlementService.getSellerSettlementBookings({
      sellerId: req.user._id,
      batchId: req.params.batchId,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const setVendorPayoutSchedule = async (req, res) => {
  try {
    const result = await settlementService.setVendorPayoutSchedule({
      vendorId: req.params.vendorId,
      scheduleDays: req.body.scheduleDays,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

const fmt = (n) => Number(n || 0).toFixed(2);

export const exportSettlementBatchExcel = async (req, res) => {
  try {
    const { batchId } = req.params;
    const { settlements, bookingsBySettlement } = await settlementService.getSettlementBatchExportData({ batchId });

    const workbook = xlsx.utils.book_new();

    // ── Sheet 1: Summary — one row per vendor, with transfer details ──
    // Bank fields come from the vendor's CaptainProfile (filled in,
    // required, at onboarding) — see resolveVendorBankDetails in
    // payoutSettlement.service.js. A vendor's own payoutSettings.bankDetails
    // self-service override is the fallback only if that's somehow missing.
    // Still blank here means neither source has anything for that vendor —
    // pay them by whatever channel you'd otherwise use and follow up.
    const summaryRows = settlements.map((s) => {
      const bank = s.bankDetails || {};
      return {
        'Vendor': s.seller?.name || 'Unknown Vendor',
        'Email': s.seller?.email || '',
        'Account Holder Name': bank.accountHolderName || '',
        'Account Number': bank.accountNumber || '',
        'IFSC Code': bank.ifscCode || '',
        "Bank's Name": bank.bankName || '',
        'Bookings Settled': s.bookingCount,
        'Vendor Earning ₹': fmt(s.amount),
        'Status': s.status,
        'Settlement ID': s._id.toString(),
      };
    });
    summaryRows.push({
      'Vendor': 'TOTAL',
      'Bookings Settled': settlements.reduce((n, s) => n + s.bookingCount, 0),
      'Vendor Earning ₹': fmt(settlements.reduce((n, s) => n + s.amount, 0)),
    });
    const summarySheet = xlsx.utils.json_to_sheet(summaryRows);
    summarySheet['!cols'] = [24, 26, 15, 22, 20, 14, 20, 20, 16, 16, 12, 26].map((w) => ({ wch: w }));
    xlsx.utils.book_append_sheet(workbook, summarySheet, 'Summary');

    // ── Sheet 2: Parking Spaces — per vendor, per space ──
    const spaceRows = [];
    for (const s of settlements) {
      const bookings = bookingsBySettlement.get(s._id.toString()) || [];
      const bySpace = new Map();
      for (const b of bookings) {
        const spaceId = b.parkingSpace?._id?.toString() || 'unknown';
        if (!bySpace.has(spaceId)) {
          bySpace.set(spaceId, { title: b.parkingSpace?.title || 'Deleted Parking', count: 0, total: 0 });
        }
        const entry = bySpace.get(spaceId);
        entry.count += 1;
        entry.total += b.settlement?.settledAmount || 0;
      }
      for (const entry of bySpace.values()) {
        spaceRows.push({
          'Vendor': s.seller?.name || 'Unknown Vendor',
          'Parking Space': entry.title,
          'Bookings': entry.count,
          'Vendor Earning ₹': fmt(entry.total),
        });
      }
    }
    const spaceSheet = xlsx.utils.json_to_sheet(spaceRows);
    spaceSheet['!cols'] = [24, 28, 12, 16].map((w) => ({ wch: w }));
    xlsx.utils.book_append_sheet(workbook, spaceSheet, 'Parking Spaces');

    // ── Sheet 3: Transactions — every settled booking ──
    const txnRows = [];
    for (const s of settlements) {
      const bookings = bookingsBySettlement.get(s._id.toString()) || [];
      for (const b of bookings) {
        txnRows.push({
          'Vendor': s.seller?.name || 'Unknown Vendor',
          'Date': b.createdAt ? new Date(b.createdAt).toLocaleString('en-IN') : '',
          'Booking ID': b._id.toString(),
          'Parking Space': b.parkingSpace?.title || 'Deleted Parking',
          'Customer': b.bookingType === 'buyer' ? (b.user?.name || b.customerName || '') : (b.customerName || ''),
          'Vehicle No.': b.vehicleNumber || '',
          'Total Paid ₹': fmt(b.financialBreakdown?.customerPaid ?? b.totalPrice),
          'Vendor Earning ₹': fmt(b.settlement?.settledAmount),
        });
      }
    }
    const txnSheet = xlsx.utils.json_to_sheet(txnRows);
    txnSheet['!cols'] = [24, 20, 26, 28, 24, 15, 14, 16].map((w) => ({ wch: w }));
    xlsx.utils.book_append_sheet(workbook, txnSheet, 'Transactions');

    // ── Sheet 4: Batch Info ──
    const first = settlements[0];
    const infoRows = [
      { Field: 'Batch ID', Value: batchId },
      { Field: 'Status', Value: first.status },
      { Field: 'Window', Value: first.windowLabel },
      { Field: 'Cutoff (IST)', Value: first.cutoffAt ? new Date(first.cutoffAt).toLocaleString('en-IN') : '' },
      { Field: 'Vendors', Value: settlements.length },
      { Field: 'Total Bookings', Value: settlements.reduce((n, s) => n + s.bookingCount, 0) },
      { Field: 'Total Amount ₹', Value: fmt(settlements.reduce((n, s) => n + s.amount, 0)) },
      { Field: 'Generated At', Value: new Date().toLocaleString('en-IN') },
    ];
    const infoSheet = xlsx.utils.json_to_sheet(infoRows);
    infoSheet['!cols'] = [20, 40].map((w) => ({ wch: w }));
    xlsx.utils.book_append_sheet(workbook, infoSheet, 'Batch Info');

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="payout-settlement-${batchId}.xlsx"`);
    // See payout.controller.js's exportTransactionReportExcel for why this
    // must be `type: 'buffer'`, not `type: 'stream'` — the SheetJS 'xlsx'
    // package has no 'stream' type and silently produced a 500 every time
    // until that was found and fixed.
    const buffer = xlsx.write(workbook, { bookType: 'xlsx', type: 'buffer' });
    res.end(buffer);
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const getSellerPayoutAnalytics = async (req, res) => {
  try {
    const result = await settlementService.getSellerPayoutAnalytics({
      sellerId: req.user._id,
      timeframe: req.query.timeframe,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      spaceId: req.query.spaceId,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};

export const getSuperAdminPayoutAnalytics = async (req, res) => {
  try {
    const result = await settlementService.getSuperAdminPayoutAnalytics({
      timeframe: req.query.timeframe,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      vendorId: req.query.vendorId,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
};
