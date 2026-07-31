import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Smartphone, FileText, Tv, Tag, Zap, Wifi, Lightbulb, Flame,
  PhoneCall, Activity, Droplets, CreditCard, ShieldCheck, Receipt,
  Search, ArrowLeft, Loader2, CheckCircle2, ChevronRight, Info,
  XCircle, Clock, RefreshCw, History, IndianRupee, ChevronDown, ChevronUp,
  MapPin, Check
} from 'lucide-react';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import { phoneSchema } from '@/schemas/index';

// --- Razorpay SDK Loader ---
function loadRazorpayScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as any).Razorpay) { resolve(); return; }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Razorpay SDK'));
    document.body.appendChild(script);
  });
}

// --- Service Category Config ---
const SERVICE_CATEGORIES = [
  {
    title: 'Recharges & Mobile Bills',
    items: [
      { id: 'Prepaid',     name: 'Prepaid Mobile', icon: Smartphone, color: 'bg-indigo-50 border-indigo-100 text-indigo-500',     gradient: 'from-indigo-600 to-indigo-700' },
      { id: 'Postpaid',    name: 'Postpaid',       icon: FileText,   color: 'bg-blue-50 border-blue-100 text-blue-500',           gradient: 'from-blue-600 to-blue-700' },
      { id: 'DTH',         name: 'DTH',            icon: Tv,         color: 'bg-purple-50 border-purple-100 text-purple-500',     gradient: 'from-purple-600 to-purple-700' },
      { id: 'Fastag',      name: 'Fastag',         icon: Tag,        color: 'bg-teal-50 border-teal-100 text-teal-500',           gradient: 'from-violet-600 to-purple-600' },
      { id: 'EV Recharge', name: 'EV Recharge',    icon: Zap,        color: 'bg-emerald-50 border-emerald-100 text-emerald-500', gradient: 'from-emerald-600 to-emerald-700' },
    ]
  },
  {
    title: 'Utilities & Household Bills',
    items: [
      { id: 'Broadband',     name: 'Broadband',     icon: Wifi,      color: 'bg-sky-50 border-sky-100 text-sky-500',         gradient: 'from-sky-600 to-sky-700' },
      { id: 'ELC',           name: 'Electricity',   icon: Lightbulb, color: 'bg-amber-50 border-amber-100 text-amber-500',   gradient: 'from-amber-500 to-orange-500' },
      { id: 'GAS',           name: 'GAS Pipeline',  icon: Flame,     color: 'bg-orange-50 border-orange-100 text-orange-500',gradient: 'from-orange-500 to-amber-600' },
      { id: 'GAS_Cylinder',  name: 'GAS Cylinder',  icon: Flame,     color: 'bg-rose-50 border-rose-100 text-rose-500',      gradient: 'from-rose-600 to-pink-600' },
      { id: 'Landline',      name: 'Landline',      icon: PhoneCall, color: 'bg-slate-50 border-slate-100 text-slate-500',   gradient: 'from-slate-700 to-slate-800' },
      { id: 'Prepaid Meter', name: 'Prepaid Meter', icon: Activity,  color: 'bg-pink-50 border-pink-100 text-pink-500',      gradient: 'from-pink-600 to-rose-500' },
      { id: 'Water',         name: 'Water',         icon: Droplets,  color: 'bg-cyan-50 border-cyan-100 text-cyan-500',      gradient: 'from-cyan-600 to-blue-600' },
    ]
  },
  {
    title: 'Financial Services',
    items: [
      { id: 'Credit Card', name: 'Credit Card', icon: CreditCard,  color: 'bg-violet-50 border-violet-100 text-violet-500', gradient: 'from-violet-600 to-indigo-700' },
      { id: 'Insurance',   name: 'Insurance',   icon: ShieldCheck, color: 'bg-green-50 border-green-100 text-green-500',    gradient: 'from-green-600 to-emerald-700' },
    ]
  },
  {
    title: 'Taxes, Fees & Challans',
    items: [
      { id: 'eChallan', name: 'eChallan', icon: Receipt, color: 'bg-red-50 border-red-100 text-red-500', gradient: 'from-red-600 to-rose-700' },
    ]
  }
];

const PREPAID_OPERATORS = [
  { opid: '1617', operator_name: 'Jio Prepaid', service_type: 'Prepaid' },
  { opid: '1',    operator_name: 'Airtel Prepaid', service_type: 'Prepaid' },
  { opid: '3',    operator_name: 'VI Prepaid', service_type: 'Prepaid' },
  { opid: '2',    operator_name: 'BSNL Prepaid', service_type: 'Prepaid' },
];

const INDIAN_CIRCLES = [
  { code: '1', name: 'Andhra Pradesh & Telangana' },
  { code: '2', name: 'Assam' },
  { code: '3', name: 'Bihar & Jharkhand' },
  { code: '4', name: 'Delhi NCR' },
  { code: '5', name: 'Gujarat' },
  { code: '6', name: 'Haryana' },
  { code: '7', name: 'Himachal Pradesh' },
  { code: '8', name: 'Jammu & Kashmir' },
  { code: '9', name: 'Karnataka' },
  { code: '10', name: 'Kerala' },
  { code: '11', name: 'Kolkata' },
  { code: '12', name: 'Maharashtra & Goa' },
  { code: '13', name: 'Madhya Pradesh & Chhattisgarh' },
  { code: '14', name: 'Mumbai' },
  { code: '15', name: 'North East' },
  { code: '16', name: 'Orissa' },
  { code: '17', name: 'Punjab' },
  { code: '18', name: 'Rajasthan' },
  { code: '19', name: 'Tamil Nadu' },
  { code: '20', name: 'Uttar Pradesh (East)' },
  { code: '21', name: 'Uttar Pradesh (West) & Uttarakhand' },
  { code: '22', name: 'West Bengal' },
];

// --- Helpers ---
function getInitialColor(name: string): string {
  const code = name.charCodeAt(0) + (name.charCodeAt(1) || 0);
  const colors = ['bg-orange-500','bg-emerald-600','bg-blue-600','bg-rose-500','bg-purple-600','bg-teal-600','bg-indigo-600','bg-cyan-600'];
  return `${colors[code % colors.length]} text-white`;
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
    SUCCESS:  { label: 'Success',   cls: 'bg-emerald-50 text-emerald-700 border-emerald-100', icon: <CheckCircle2 className="w-3 h-3" /> },
    PENDING:  { label: 'Pending',   cls: 'bg-amber-50 text-amber-700 border-amber-100',       icon: <Clock className="w-3 h-3" /> },
    FAILURE:  { label: 'Failed',    cls: 'bg-red-50 text-red-700 border-red-100',             icon: <XCircle className="w-3 h-3" /> },
    INITIATED:{ label: 'Initiated', cls: 'bg-blue-50 text-blue-700 border-blue-100',          icon: <Clock className="w-3 h-3" /> },
  };
  const b = map[status] || { label: status, cls: 'bg-slate-50 text-slate-600 border-slate-100', icon: null };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${b.cls}`}>
      {b.icon}{b.label}
    </span>
  );
}

function parseAdditional(additional: any): Record<string, string> {
  if (!additional) return {};
  if (typeof additional === 'object') return additional;
  try {
    return JSON.parse(additional);
  } catch (_) {
    const parsed: Record<string, string> = {};
    String(additional).split(',').forEach(part => {
      const [k, v] = part.split(':');
      if (k && v) parsed[k.trim()] = v.trim();
    });
    return parsed;
  }
}

// Maps named paramInputs to opt1..opt10
function buildPayload(biller: any, paramInputs: Record<string, string>, mobileNumber: string) {
  const params = getParams(biller);
  const result: Record<string, string> = {};
  params.forEach((param, idx) => {
    const val = paramInputs[param.key] || '';
    result[param.optField] = val;
    if (idx === 0) result['consumer_number'] = val;
  });
  if (mobileNumber) result['mobile'] = mobileNumber;
  if (biller.service_type === 'Prepaid' && !result['consumer_number']) {
    result['consumer_number'] = mobileNumber;
  }
  return result;
}

function paramLabel(p: any): string {
  return p.param_label || p.label || p.display_name || p.name || p.param_name || 'Value';
}
function paramKey(p: any): string {
  if (p.key) return p.key;
  return p.param_name || p.name || p.param_label || p.label || 'param';
}
function paramIsOptional(p: any): boolean {
  if (p.is_optional !== undefined) return String(p.is_optional) === '1' || p.is_optional === true;
  if (p.optional !== undefined) return !!p.optional;
  if (p.required !== undefined) return !p.required;
  return false;
}
function paramPlaceholder(p: any): string {
  const label = paramLabel(p);
  if (p.regex) return `Format: ${p.regex}`;
  if (p.example) return `e.g. ${p.example}`;
  return `Enter ${label}`;
}

const SERVICE_DEFAULT_PARAMS: Record<string, { param_name: string; param_label: string }[]> = {
  Prepaid:     [{ param_name: 'opt1', param_label: 'Mobile Number' }],
  Postpaid:    [{ param_name: 'opt1', param_label: 'Mobile Number' }],
  DTH:         [{ param_name: 'opt1', param_label: 'Subscriber ID' }],
  Fastag:      [{ param_name: 'opt1', param_label: 'Vehicle Registration Number' }],
  'EV Recharge': [{ param_name: 'opt1', param_label: 'EV Charger / Account ID' }],
  Broadband:   [{ param_name: 'opt1', param_label: 'Account / Username' }],
  ELC:         [{ param_name: 'opt1', param_label: 'Consumer Number' }],
  GAS:         [{ param_name: 'opt1', param_label: 'BP Number' }],
  GAS_Cylinder:[{ param_name: 'opt1', param_label: 'Consumer Number' }],
  Landline:    [{ param_name: 'opt1', param_label: 'Landline Number with STD' }],
  'Prepaid Meter': [{ param_name: 'opt1', param_label: 'Meter Number' }],
  Water:       [{ param_name: 'opt1', param_label: 'Consumer Number' }],
  'Credit Card':[{ param_name: 'opt1', param_label: 'Credit Card Number' }],
  Insurance:   [{ param_name: 'opt1', param_label: 'Policy Number' }],
  eChallan:    [{ param_name: 'opt1', param_label: 'Challan Number' }],
};

function getParams(biller: any): any[] {
  const raw = biller.parameters || [];
  const normalized: any[] = [];
  if (Array.isArray(raw) && raw.length > 0) {
    raw.forEach((obj: any) => {
      if (!obj || typeof obj !== 'object') return;
      const keys = Object.keys(obj);
      if (keys.length === 0) return;
      const key = keys[0];
      const val = String(obj[key] || '').trim();
      if (val) {
        const optField = key.split('/')[0] || 'opt1';
        normalized.push({ key, label: val, optField });
      }
    });
  }
  if (normalized.length === 0) {
    const defaults = SERVICE_DEFAULT_PARAMS[biller.service_type] || [{ param_name: 'opt1', param_label: 'Account / Consumer Number' }];
    defaults.forEach((d, idx) => {
      normalized.push({ key: d.param_name, label: d.param_label, optField: idx === 0 ? 'consumer_number' : d.param_name });
    });
  }
  return normalized;
}

type Tab = 'services' | 'history';

export default function RechargeBills() {
  const [activeTab, setActiveTab] = useState<Tab>('services');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedService, setSelectedService] = useState<string | null>(null);

  // FASTag Tab state
  const [fastagTab, setFastagTab] = useState<'recharge' | 'verification'>('recharge');
  const [verificationId, setVerificationId] = useState('');
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [verificationResult, setVerificationResult] = useState<any | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const handleVerifyFastag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationId || !verificationId.trim()) {
      setVerificationError("Please enter a FASTag ID.");
      return;
    }
    setVerificationLoading(true);
    setVerificationError(null);
    setVerificationResult(null);
    try {
      const response = await api.post('/fastag/verify', { fastagId: verificationId.trim() });
      if (response.data && response.data.success) {
        setVerificationResult(response.data);
      } else {
        setVerificationError(response.data?.message || 'Verification failed');
      }
    } catch (err: any) {
      console.error(err);
      setVerificationError(err.response?.data?.message || 'Failed to verify FASTag. Please try again.');
    } finally {
      setVerificationLoading(false);
    }
  };

  // Lists
  const [billers, setBillers] = useState<any[]>([]);
  const [filteredBillers, setFilteredBillers] = useState<any[]>([]);
  const [selectedBiller, setSelectedBiller] = useState<any | null>(null);
  const [billerSearch, setBillerSearch] = useState('');
  const [loadingBillers, setLoadingBillers] = useState(false);

  // Wizard state
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [paramInputs, setParamInputs] = useState<Record<string, string>>({});
  const [mobileNumber, setMobileNumber] = useState('');

  // Live MNP detection for Prepaid Mobile
  const [detectingMnp, setDetectingMnp] = useState(false);
  const [detectedOperator, setDetectedOperator] = useState<any | null>(null);
  const [detectedCircleCode, setDetectedCircleCode] = useState('4');
  const [detectedCircleName, setDetectedCircleName] = useState('Delhi NCR');
  const [showOverrideMnp, setShowOverrideMnp] = useState(false);

  // Dynamic Plans state
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [plansByCategory, setPlansByCategory] = useState<Record<string, any[]>>({});
  const [selectedPlanTab, setSelectedPlanTab] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<any | null>(null);

  // Bill Fetch
  const [fetchingBill, setFetchingBill] = useState(false);
  const [billData, setBillData] = useState<any | null>(null);
  const [manualAmount, setManualAmount] = useState('');
  const [showBillDetails, setShowBillDetails] = useState(false);

  // Payment Checkout
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [receiptData, setReceiptData] = useState<any | null>(null);
  const [bbpsOrderId, setBbpsOrderId] = useState('');
  const [pollingStatus, setPollingStatus] = useState<string | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollCountRef = useRef(0);

  // Combined Transactions History
  const [txHistory, setTxHistory] = useState<any[]>([]);
  const [txLoading, setTxLoading] = useState(false);
  const [expandedTx, setExpandedTx] = useState<string | null>(null);

  const activeCategoryConfig = selectedService
    ? SERVICE_CATEGORIES.flatMap(c => c.items).find(i => i.id === selectedService)
    : null;

  // --- Fetch operators list / load DTH operators ---
  useEffect(() => {
    if (!selectedService) return;
    setStep(1);
    setSelectedBiller(null);
    setBillerSearch('');
    setBillers([]);
    setFilteredBillers([]);

    if (selectedService === 'Prepaid') {
      // MNP operator flow - doesn't load a long static operator list immediately
      setBillers(PREPAID_OPERATORS);
      setFilteredBillers(PREPAID_OPERATORS);
      return;
    }

    setLoadingBillers(true);
    const endpoint = selectedService === 'DTH' ? '/recharge/dth/operators' : `/bbps/billers/${selectedService}`;
    api.get(endpoint)
      .then(res => {
        const list = res.data.operators || res.data.billers || [];
        setBillers(list);
        setFilteredBillers(list);
      })
      .catch(err => toast.error(err.response?.data?.message || 'Failed to load providers.'))
      .finally(() => setLoadingBillers(false));
  }, [selectedService]);

  // --- Filter providers search ---
  useEffect(() => {
    if (!billerSearch) { setFilteredBillers(billers); return; }
    setFilteredBillers(billers.filter(b => (b.operator_name || b.name || '').toLowerCase().includes(billerSearch.toLowerCase())));
  }, [billerSearch, billers]);

  const handleBillerSelect = (biller: any) => {
    setSelectedBiller(biller);
    setParamInputs({});
    setBillData(null);
    setManualAmount('');
    setShowBillDetails(false);
    setStep(2);
  };

  // --- MNP live operator fetch ---
  const handleMobileNumberChange = async (val: string) => {
    setMobileNumber(val);
    if (phoneSchema.safeParse(val).success) {
      setDetectingMnp(true);
      try {
        const res = await api.post('/recharge/mobile/detect-operator', { mobile: val });
        if (res.data.success) {
          const mnp = res.data;
          // find matching operator in list
          const matchedOp = PREPAID_OPERATORS.find(op => op.opid === String(mnp.opid)) || {
            opid: String(mnp.opid),
            operator_name: mnp.provider,
            service_type: 'Prepaid'
          };
          setDetectedOperator(matchedOp);
          setDetectedCircleCode(String(mnp.circle_code || '4'));
          setDetectedCircleName(mnp.circle_name || 'Delhi NCR');
          setSelectedBiller(matchedOp);
          
          // load mobile plans
          fetchPrepaidPlans(matchedOp.opid, String(mnp.circle_code || '4'));
        }
      } catch (err: any) {
        toast.info('Could not auto-detect carrier. Please select manually.');
        setShowOverrideMnp(true);
      } finally {
        setDetectingMnp(false);
      }
    }
  };

  // --- Fetch mobile prepaid plans ---
  const fetchPrepaidPlans = async (opid: string, circleCode: string) => {
    setLoadingPlans(true);
    setPlansByCategory({});
    try {
      const res = await api.get(`/recharge/mobile/plans?opid=${opid}&circle_code=${circleCode}`);
      if (res.data.success && res.data.plans) {
        const rawPlans = res.data.plans; // e.g. { PlanVoucher: [...], DATA: [...] }
        setPlansByCategory(rawPlans);
        const cats = Object.keys(rawPlans);
        if (cats.length > 0) {
          setSelectedPlanTab(cats[0]);
        }
        setStep(2); // Move to Plan select step
      } else {
        toast.error('No plans available for this carrier.');
      }
    } catch (_) {
      toast.error('Failed to load prepaid plans.');
    } finally {
      setLoadingPlans(false);
    }
  };

  // --- Fetch DTH plans ---
  const handleDthOperatorSelect = async (biller: any) => {
    setSelectedBiller(biller);
    setStep(2);
    setLoadingPlans(true);
    setPlansByCategory({});
    try {
      const res = await api.get(`/recharge/dth/plans/${biller.opid}`);
      if (res.data.success && res.data.plans) {
        const dthPlans = res.data.plans; // e.g. { Combo: [...] }
        setPlansByCategory(dthPlans);
        const cats = Object.keys(dthPlans);
        if (cats.length > 0) {
          setSelectedPlanTab(cats[0]);
        }
      }
    } catch (_) {
      toast.info('Enter subscriber details and recharge manually.');
    } finally {
      setLoadingPlans(false);
    }
  };

  // --- Load combined transactions history ---
  const loadHistory = useCallback(async () => {
    setTxLoading(true);
    try {
      const [bbpsRes, rechRes] = await Promise.allSettled([
        api.get('/bbps/my-transactions?limit=25'),
        api.get('/recharge/my-transactions?limit=25')
      ]);

      const bbpsList = bbpsRes.status === 'fulfilled' ? (bbpsRes.value.data.transactions || []) : [];
      const rechList = rechRes.status === 'fulfilled' ? (rechRes.value.data.transactions || []) : [];

      // Add a tag to easily distinguish them in UI
      const taggedBbps = bbpsList.map((tx: any) => ({ ...tx, isBbps: true }));
      const taggedRech = rechList.map((tx: any) => ({ ...tx, isBbps: false, operator_name: tx.operator_name || 'Mobile Prepaid', service_type: tx.service_type || 'Recharge', consumer_number: tx.number }));

      const unioned = [...taggedBbps, ...taggedRech].sort((a, b) => 
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      setTxHistory(unioned);
    } catch (_) {
      toast.error('Failed to load history.');
    } finally {
      setTxLoading(false);
    }
  }, []);

  useEffect(() => { if (activeTab === 'history') loadHistory(); }, [activeTab, loadHistory]);
  useEffect(() => { return () => { if (pollIntervalRef.current) clearInterval(pollIntervalRef.current); }; }, []);

  // --- Status Polling ---
  const startPolling = useCallback((orderId: string, isBbps: boolean) => {
    pollCountRef.current = 0;
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = setInterval(async () => {
      pollCountRef.current += 1;
      if (pollCountRef.current > 15) { clearInterval(pollIntervalRef.current!); return; }
      try {
        const endpoint = isBbps ? `/bbps/transaction/${orderId}` : `/recharge/transaction/${orderId}`;
        const res = await api.get(endpoint);
        const st = res.data.status;
        setPollingStatus(st);
        if (st === 'SUCCESS' || st === 'FAILURE') {
          clearInterval(pollIntervalRef.current!);
          setReceiptData((prev: any) => ({ ...prev, status: st, approval_no: res.data.approval_no, opr_id: res.data.opr_id }));
        }
      } catch (_) {}
    }, 3000);
  }, []);

  const handleParamChange = (name: string, value: string) => {
    setParamInputs(prev => ({ ...prev, [name]: value }));
  };

  // --- Submit details step ---
  const handleProceedToBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBiller) return;
    const builtPayload = buildPayload(selectedBiller, paramInputs, mobileNumber);

    if (selectedService === 'DTH') {
      // DTH check: if user picked a package, we have amount. Else go to step 3 for manual amount entry
      setStep(3);
      return;
    }

    if (selectedBiller.bill_fetch_supported) {
      setFetchingBill(true); setBillData(null);
      try {
        const res = await api.post('/bbps/bill-fetch', { opid: selectedBiller.opid, ...builtPayload });
        if (res.data.success) {
          setBillData(res.data.data);
          setManualAmount(String(res.data.data.due_amount || ''));
          setStep(3);
        } else {
          toast.error(res.data.message || 'Bill fetch failed.');
        }
      } catch (err: any) {
        const status = err.response?.status;
        const errMsg = err.response?.data?.message || '';
        if (status === 400) {
          toast.error(errMsg || 'Invalid account details.');
        } else {
          toast.info('Could not fetch due amount. Please enter amount manually.');
          setBillData(null);
          setStep(3);
        }
      } finally { setFetchingBill(false); }
    } else {
      setBillData(null); setStep(3);
    }
  };

  // --- Execute Recharge / Utility checkout ---
  const handlePaymentCheckout = async () => {
    const finalAmount = selectedPlan
      ? selectedPlan.rs || selectedPlan.amount
      : (selectedBiller?.bill_fetch_supported && billData?.due_amount ? billData.due_amount : manualAmount);

    if (!finalAmount || isNaN(Number(finalAmount)) || Number(finalAmount) <= 0) {
      toast.warning('Please enter a valid amount.'); return;
    }

    const builtPayload = buildPayload(selectedBiller, paramInputs, mobileNumber);
    setCheckoutLoading(true);
    try {
      await loadRazorpayScript();

      // Determine correct endpoint paths based on service type
      const isPrepaid = selectedService === 'Prepaid';
      const isDth = selectedService === 'DTH';
      const isBbps = !isPrepaid && !isDth;

      let initiateRes;
      if (isPrepaid) {
        initiateRes = await api.post('/recharge/mobile/initiate', {
          mobile: mobileNumber || builtPayload.consumer_number,
          opid: selectedBiller.opid,
          circle_code: detectedCircleCode,
          amount: Number(finalAmount),
          plan_type: selectedPlan?.Type || 'Prepaid Plan',
          plan_desc: selectedPlan?.desc || 'Prepaid plan voucher',
          plan_validity: selectedPlan?.validity || 'NA'
        });
      } else if (isDth) {
        initiateRes = await api.post('/recharge/dth/initiate', {
          subscriber_id: builtPayload.consumer_number,
          opid: selectedBiller.opid,
          amount: Number(finalAmount),
          plan_type: selectedPlan?.PlanName || 'DTH Package',
          plan_desc: selectedPlan?.Channels || 'DTH package details',
          plan_validity: selectedPlan?.validity || '1 Month'
        });
      } else {
        initiateRes = await api.post('/bbps/initiate-payment', {
          opid: selectedBiller.opid,
          amount: Number(finalAmount),
          ...builtPayload
        });
      }

      const { razorpay_order_id, amount, order_id } = initiateRes.data;
      setBbpsOrderId(order_id);
      const rzpKey = import.meta.env.VITE_RAZORPAY_KEY;
      if (!rzpKey) throw new Error('VITE_RAZORPAY_KEY is not set.');

      const options = {
        key: rzpKey,
        amount: Math.round(Number(amount) * 100),
        currency: 'INR',
        name: 'ParkYourVehicles Recharges',
        description: `${selectedBiller.operator_name || selectedBiller.name} — ${builtPayload.consumer_number}`,
        order_id: razorpay_order_id,
        handler: async (response: any) => {
          try {
            const verifyPath = isPrepaid 
              ? '/recharge/mobile/verify-and-pay' 
              : isDth 
                ? '/recharge/dth/verify-and-pay' 
                : '/bbps/verify-and-pay';

            const verifyRes = await api.post(verifyPath, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              order_id: order_id
            });

            const receipt = {
              ...verifyRes.data,
              amount: Number(finalAmount),
              operator_name: selectedBiller.operator_name || selectedBiller.name,
              consumer_number: builtPayload.consumer_number,
              status: verifyRes.data.status || 'PENDING',
            };
            setReceiptData(receipt);
            setPollingStatus(receipt.status);
            setStep(4);

            if (receipt.status === 'PENDING') {
              toast.info('Payment successful! Processing recharge...');
              startPolling(order_id, isBbps);
            } else if (receipt.status === 'SUCCESS') {
              toast.success('Recharge successful!');
            } else {
              toast.error('Recharge failed. Refund will be processed.');
            }
          } catch (err: any) {
            toast.error(err.response?.data?.message || 'Recharge verification failed.');
          } finally { setCheckoutLoading(false); }
        },
        prefill: { contact: mobileNumber || builtPayload.consumer_number || '' },
        theme: { color: '#10b981' },
        modal: { ondismiss: () => { setCheckoutLoading(false); toast.info('Checkout cancelled.'); } }
      };
      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Checkout failed.');
      setCheckoutLoading(false);
    }
  };

  const renderFastagVerification = () => {
    return (
      <div className="space-y-4 pt-2">
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
          <form onSubmit={handleVerifyFastag} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-400">FASTag ID</label>
              <input
                type="text"
                placeholder="Enter 10-Digit FASTag ID"
                value={verificationId}
                onChange={e => {
                  setVerificationId(e.target.value);
                  setVerificationError(null);
                }}
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all"
              />
              {verificationError && (
                <p className="text-[10px] text-rose-500 font-semibold">{verificationError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={verificationLoading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-450 text-white font-bold rounded-2xl text-xs transition active:scale-[0.99] shadow-md cursor-pointer"
            >
              {verificationLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>Verify FASTag</span>
              )}
            </button>
          </form>
        </div>

        {verificationResult && (
          <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-extrabold text-sm">
              <CheckCircle2 className="w-5 h-5" />
              <span>FASTag Verified ✅</span>
            </div>
            
            <div className="border-t border-emerald-100/50 dark:border-emerald-900/20 pt-3 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">FASTag ID:</span>
                <span className="font-extrabold text-slate-800 dark:text-white">{verificationResult.fastagId}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Vehicle Number:</span>
                <span className="font-extrabold text-slate-800 dark:text-white">{verificationResult.vehicleNumber}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Owner:</span>
                <span className="font-extrabold text-slate-800 dark:text-white">{verificationResult.ownerName}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Issuer Bank:</span>
                <span className="font-extrabold text-slate-800 dark:text-white">{verificationResult.issuerBank}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Status:</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 uppercase tracking-wider">
                  {verificationResult.status}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const handleCloseWizard = () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    setSelectedService(null); setSelectedBiller(null); setBillerSearch(''); setStep(1);
    setReceiptData(null); setBbpsOrderId(''); setPollingStatus(null); setBillData(null);
    setManualAmount(''); setParamInputs({}); setMobileNumber('');
    setDetectedOperator(null); setSelectedPlan(null); setPlansByCategory({});
    setFastagTab('recharge');
    setVerificationId('');
    setVerificationLoading(false);
    setVerificationResult(null);
    setVerificationError(null);
  };

  // --- Render Plan category tabs ---
  const renderPlanSelector = () => {
    const categories = Object.keys(plansByCategory);
    if (loadingPlans) {
      return (
        <div className="flex items-center justify-center py-20 gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
          <span className="text-xs">Loading plans...</span>
        </div>
      );
    }
    if (categories.length === 0) {
      return (
        <div className="text-center py-10 space-y-3">
          <p className="text-xs text-slate-400">Plans not loaded automatically.</p>
          <button type="button" onClick={() => setStep(3)} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-6 rounded-xl text-xs transition">
            Enter Amount Manually
          </button>
        </div>
      );
    }
    return (
      <div className="space-y-4">
        {/* Categories Tab list */}
        <div className="flex overflow-x-auto gap-1.5 pb-2 scrollbar-hide border-b border-slate-100 dark:border-slate-800">
          {categories.map(cat => (
            <button key={cat} type="button" onClick={() => setSelectedPlanTab(cat)}
              className={`px-3 py-1.5 rounded-full text-[10px] font-extrabold tracking-wide uppercase whitespace-nowrap transition-all ${selectedPlanTab === cat ? 'bg-emerald-500 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
              {cat}
            </button>
          ))}
        </div>

        {/* Dynamic Plan items */}
        <div className="space-y-3.5 max-h-[380px] overflow-y-auto pr-1">
          {selectedService === 'Prepaid' ? (
            // Mobile Prepaid plans voucher cards
            (plansByCategory[selectedPlanTab] || []).map((plan, i) => (
              <div key={i} className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-3xl shadow-sm hover:shadow-md transition-all flex justify-between items-start gap-4">
                <div className="space-y-2 text-left">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-black text-slate-950 dark:text-white">₹{plan.rs}</span>
                    {plan.validity && (
                      <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {plan.validity}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400 leading-normal line-clamp-3">{plan.desc}</p>
                </div>
                <button type="button" onClick={() => { setSelectedPlan(plan); setStep(3); }}
                  className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-extrabold text-[10px] tracking-wide uppercase px-4 py-2 rounded-xl transition flex-shrink-0">
                  Select
                </button>
              </div>
            ))
          ) : (
            // DTH packages card list
            (plansByCategory[selectedPlanTab] || []).map((pack, i) => {
              // DTH packages contain details + pricingList
              const items = pack.Details || [pack];
              return items.map((item: any, j: number) => (
                <div key={`${i}-${j}`} className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-3xl shadow-sm space-y-3 text-left">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-extrabold text-xs text-slate-950 dark:text-white leading-snug">{item.PlanName}</h4>
                      <p className="text-[9px] text-slate-400 mt-1">{item.Channels} · {item.HdChannels}</p>
                    </div>
                    {pack.Language && (
                      <span className="px-2 py-0.5 rounded text-[8px] font-bold bg-purple-50 text-purple-600 border border-purple-100">
                        {pack.Language}
                      </span>
                    )}
                  </div>

                  {/* Pricing grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(item.PricingList || []).map((pr: any, k: number) => {
                      const cleanAmt = String(pr.Amount).replace(/[^\d]/g, '');
                      return (
                        <button key={k} type="button" onClick={() => { setSelectedPlan({ rs: Number(cleanAmt), PlanName: item.PlanName, Channels: item.Channels, validity: pr.Month }); setStep(3); }}
                          className="flex flex-col items-center justify-center p-2 rounded-xl border border-slate-100 hover:border-emerald-300 dark:border-slate-800 dark:hover:border-emerald-700 bg-slate-50/50 dark:bg-slate-850 transition">
                          <span className="text-xs font-black text-slate-950 dark:text-white">{pr.Amount}</span>
                          <span className="text-[8px] text-slate-400 font-bold tracking-wide uppercase mt-0.5">{pr.Month}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ));
            })
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 dark:bg-slate-950">
      <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">

        {selectedService ? (
          <div className="p-6 space-y-5">
            {/* Header */}
            <div className="flex items-center space-x-3">
              <button type="button" onClick={() => { if (step === 1 || (selectedService === 'Fastag' && fastagTab === 'verification')) handleCloseWizard(); else setStep((step - 1) as any); }}
                className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-base font-black text-gray-900 dark:text-white">
                  {selectedService === 'Fastag' && fastagTab === 'verification' ? 'FASTag Verification' : `${selectedService} Payment`}
                </h1>
                {!(selectedService === 'Fastag' && fastagTab === 'verification') && (
                  <p className="text-[10px] text-slate-400">Step {step} of 4</p>
                )}
              </div>
            </div>



            {!(selectedService === 'Fastag' && fastagTab === 'verification') && (
              <div className="flex gap-1.5">
                {[1,2,3,4].map(s => (
                  <div key={s} className={`h-1 flex-1 rounded-full transition-all ${s <= step ? 'bg-emerald-500' : 'bg-slate-100 dark:bg-slate-800'}`} />
                ))}
              </div>
            )}

            {selectedService === 'Fastag' && fastagTab === 'verification' ? (
              renderFastagVerification()
            ) : (
              <>
                {/* STEP 1: Prepaid/DTH Operators Selection & Credentials */}
                {step === 1 && (
              <div className="space-y-4">
                {selectedService === 'Prepaid' ? (
                  // Mobile Prepaid number input first
                  <div className="space-y-4">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 text-center">Enter Mobile Number</h2>
                    <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-400">10-Digit Mobile Number</label>
                        <div className="relative">
                          <Smartphone className="absolute left-3.5 top-3.5 w-5 h-5 text-gray-400" />
                          <input type="tel" maxLength={10} placeholder="Enter mobile number" value={mobileNumber}
                            onChange={e => handleMobileNumberChange(e.target.value)}
                            className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all" />
                        </div>
                      </div>

                      {detectingMnp && (
                        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
                          <Loader2 className="w-4 h-4 animate-spin text-emerald-500" /> Detecting carrier...
                        </div>
                      )}

                      {detectedOperator && (
                        <div className="bg-slate-50 dark:bg-slate-850 p-4 rounded-2xl flex items-center justify-between border border-slate-100 dark:border-slate-800">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold text-xs uppercase">
                              {detectedOperator.operator_name.slice(0, 2)}
                            </div>
                            <div className="text-left">
                              <p className="font-bold text-xs text-slate-900 dark:text-white">{detectedOperator.operator_name}</p>
                              <p className="text-[9px] text-slate-400 flex items-center gap-1"><MapPin className="w-3 h-3 text-emerald-500" /> {detectedCircleName}</p>
                            </div>
                          </div>
                          <button type="button" onClick={() => setShowOverrideMnp(v => !v)} className="text-[10px] font-bold text-emerald-600 hover:underline">Change</button>
                        </div>
                      )}

                      {showOverrideMnp && (
                        <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-left">
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-500">Operator</label>
                            <select onChange={e => {
                              const op = PREPAID_OPERATORS.find(o => o.opid === e.target.value);
                              if (op) { setDetectedOperator(op); setSelectedBiller(op); fetchPrepaidPlans(op.opid, detectedCircleCode); }
                            }} value={detectedOperator?.opid || ''}
                              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-xl text-xs">
                              <option value="">Select Operator</option>
                              {PREPAID_OPERATORS.map(op => <option key={op.opid} value={op.opid}>{op.operator_name}</option>)}
                            </select>
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-500">Telecom Circle</label>
                            <select onChange={e => {
                              setDetectedCircleCode(e.target.value);
                              const cName = INDIAN_CIRCLES.find(c => c.code === e.target.value)?.name || 'Delhi NCR';
                              setDetectedCircleName(cName);
                              if (detectedOperator) fetchPrepaidPlans(detectedOperator.opid, e.target.value);
                            }} value={detectedCircleCode}
                              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-xl text-xs">
                              {INDIAN_CIRCLES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  // DTH and Utility Operator selection
                  <div className="space-y-4">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 text-center">Select {selectedService} Provider</h2>
                    <div className="relative">
                      <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-gray-400" />
                      <input type="text" placeholder="Search provider..." value={billerSearch}
                        onChange={e => setBillerSearch(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all" />
                    </div>
                    {loadingBillers ? (
                      <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
                        <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
                        <span className="text-xs">Loading providers...</span>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-[450px] overflow-y-auto pr-1">
                        {filteredBillers.map(biller => (
                          <button key={biller.opid} onClick={() => selectedService === 'DTH' ? handleDthOperatorSelect(biller) : handleBillerSelect(biller)}
                            className="w-full flex items-center justify-between p-3.5 rounded-2xl border border-slate-100 hover:border-emerald-300 dark:border-slate-800 dark:hover:border-emerald-700 bg-white dark:bg-slate-900 transition-all shadow-sm hover:shadow-md group">
                            <div className="flex items-center space-x-3.5">
                              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shadow-sm uppercase flex-shrink-0 ${getInitialColor(biller.operator_name || biller.name)}`}>
                                {(biller.operator_name || biller.name).slice(0, 2)}
                              </div>
                              <div className="text-left">
                                <p className="font-semibold text-gray-900 dark:text-white text-xs truncate max-w-[240px]">{biller.operator_name || biller.name}</p>
                                <div className="flex gap-1.5 mt-1 flex-wrap">
                                  <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-rose-50 text-rose-600 border border-rose-100 uppercase">BBPS</span>
                                  {biller.bill_fetch_supported && (
                                    <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-100 uppercase">Bill Fetch</span>
                                  )}
                                  <span className="px-1.5 py-0.5 rounded text-[8px] font-medium text-slate-400 border border-slate-100">
                                    ₹{biller.amount_minimum}–₹{biller.amount_maximum}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 transition" />
                          </button>
                        ))}
                        {filteredBillers.length === 0 && (
                          <p className="text-center text-slate-400 text-xs py-10">No providers found.</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* STEP 2: Plans list (Prepaid/DTH) OR credentials form (BBPS utilities) */}
            {step === 2 && selectedBiller && (
              <div className="space-y-5">
                {(selectedService === 'Prepaid' || selectedService === 'DTH') ? (
                  // Plan selector view
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="text-left">
                        <h2 className="text-sm font-black text-slate-950 dark:text-white">{selectedBiller.operator_name || selectedBiller.name}</h2>
                        {selectedService === 'Prepaid' ? (
                          <p className="text-[10px] text-slate-400">{mobileNumber} · {detectedCircleName}</p>
                        ) : (
                          <p className="text-[10px] text-slate-400">DTH packages</p>
                        )}
                      </div>
                      <button type="button" onClick={() => setStep(1)} className="text-[10px] font-bold text-emerald-600 hover:underline">Change</button>
                    </div>

                    {selectedService === 'DTH' && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-4 shadow-sm text-left space-y-1.5">
                        <label className="text-[10px] font-bold text-slate-600">Subscriber ID</label>
                        <input type="text" placeholder="Enter Subscriber ID" value={paramInputs['opt1'] || ''}
                          onChange={e => handleParamChange('opt1', e.target.value)}
                          className="w-full bg-slate-50 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700" />
                      </div>
                    )}

                    {renderPlanSelector()}
                  </div>
                ) : (
                  // Credentials parameters form (BBPS)
                  <div className="space-y-5">
                    <div className={`relative p-6 rounded-3xl bg-gradient-to-r text-white shadow-md overflow-hidden ${activeCategoryConfig?.gradient || 'from-indigo-600 to-purple-600'}`}>
                      <span className="absolute top-4 right-4 bg-white/20 text-white border border-white/10 px-2.5 py-0.5 rounded-full text-[9px] font-bold tracking-wide uppercase">BBPS Secured</span>
                      <div className="flex items-center space-x-3.5">
                        <div className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-sm border border-white/10 flex items-center justify-center font-black text-sm uppercase">
                          {(selectedBiller.operator_name || selectedBiller.name).slice(0, 2)}
                        </div>
                        <div>
                          <h2 className="text-base font-black truncate max-w-[220px]">{selectedBiller.operator_name || selectedBiller.name}</h2>
                          <p className="text-[10px] text-white/75 mt-0.5">Min ₹{selectedBiller.amount_minimum} · Max ₹{selectedBiller.amount_maximum}</p>
                        </div>
                      </div>
                    </div>

                    <form onSubmit={handleProceedToBill} className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
                      {getParams(selectedBiller).map((param: any, idx: number) => {
                        const label   = paramLabel(param);
                        const key     = paramKey(param);
                        const isOpt   = paramIsOptional(param);
                        const holder  = paramPlaceholder(param);
                        return (
                          <div key={key + idx} className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              {label}
                              {isOpt ? <span className="text-slate-400 font-normal ml-1">(optional)</span> : <span className="text-red-400 ml-0.5">*</span>}
                            </label>
                            <input type="text" required={!isOpt} placeholder={holder} value={paramInputs[key] || ''}
                              onChange={e => handleParamChange(key, e.target.value)}
                              className="w-full px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all" />
                            {(param.description || param.error_message) && (
                              <p className="text-[10px] text-slate-400">{param.description || param.error_message}</p>
                            )}
                          </div>
                        );
                      })}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Contact Mobile <span className="text-slate-400 font-normal">(for receipt SMS)</span>
                        </label>
                        <input type="tel" placeholder="10-digit mobile number" value={mobileNumber}
                          onChange={e => setMobileNumber(e.target.value)} maxLength={10}
                          className="w-full px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all" />
                      </div>
                      <button type="submit" disabled={fetchingBill}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold py-3.5 px-6 rounded-2xl transition flex items-center justify-center gap-2 text-sm shadow-lg shadow-emerald-600/25 active:scale-[0.98]">
                        {fetchingBill && <Loader2 className="w-4 h-4 animate-spin" />}
                        {fetchingBill ? 'Fetching bill...' : selectedBiller.bill_fetch_supported ? 'Fetch Bill & Proceed' : 'Proceed to Pay'}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

            {/* STEP 3: Confirm amount and Checkout */}
            {step === 3 && selectedBiller && (
              <div className="space-y-5">
                {/* Summary Card */}
                <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-4 rounded-3xl flex items-center justify-between">
                  <div className="flex items-center space-x-3 text-left">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs uppercase shadow-sm ${getInitialColor(selectedBiller.operator_name || selectedBiller.name)}`}>
                      {(selectedBiller.operator_name || selectedBiller.name).slice(0, 2)}
                    </div>
                    <div>
                      <p className="font-extrabold text-xs text-slate-900 dark:text-white truncate max-w-[190px]">
                        {selectedPlan ? (selectedPlan.PlanName || 'Prepaid Recharge') : (billData?.customer_name || 'Customer')}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate max-w-[190px]">
                        {mobileNumber || Object.values(paramInputs)[0]} - {selectedBiller.operator_name || selectedBiller.name}
                      </p>
                      {selectedPlan?.validity && <p className="text-[9px] text-amber-600 font-extrabold mt-0.5">Validity: {selectedPlan.validity}</p>}
                      {billData?.due_date && <p className="text-[9px] text-amber-600 font-medium mt-0.5">Due: {billData.due_date}</p>}
                    </div>
                  </div>
                  <button type="button" onClick={() => setStep(2)}
                    className="px-2.5 py-1 text-[10px] font-bold text-slate-600 hover:text-slate-900 bg-white dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl transition">
                    Edit
                  </button>
                </div>

                {/* Amount Entry box */}
                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-5 rounded-3xl shadow-sm space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400">Amount to Pay</label>
                    <div className={`flex items-center gap-2 border-2 rounded-2xl px-4 py-3.5 bg-slate-50/50 dark:bg-slate-950 transition ${selectedPlan || (selectedBiller.bill_fetch_supported && billData?.due_amount) ? 'border-emerald-500' : 'border-red-500'}`}>
                      <IndianRupee className="w-5 h-5 text-slate-600 dark:text-slate-400 flex-shrink-0" />
                      <input type="number" placeholder="0.00"
                        disabled={!!selectedPlan || (selectedBiller.bill_fetch_supported && !!billData?.due_amount)}
                        value={selectedPlan ? (selectedPlan.rs || selectedPlan.amount) : (selectedBiller.bill_fetch_supported && billData?.due_amount ? billData.due_amount : manualAmount)}
                        onChange={e => setManualAmount(e.target.value)}
                        min={selectedBiller.amount_minimum} max={selectedBiller.amount_maximum}
                        className="w-full bg-transparent text-2xl font-black text-slate-900 dark:text-white focus:outline-none placeholder-slate-300" />
                    </div>
                    {selectedPlan && (
                      <p className="text-[10px] text-emerald-600 font-medium flex items-center gap-1">
                        <Check className="w-3 h-3" /> Selected plan package price
                      </p>
                    )}
                    {selectedBiller.bill_fetch_supported && billData?.due_amount && (
                      <p className="text-[10px] text-emerald-600 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Bill amount auto-fetched
                      </p>
                    )}
                  </div>

                  {!selectedPlan && !(selectedBiller.bill_fetch_supported && billData?.due_amount) && (
                    <div className="flex flex-wrap gap-2">
                      {(selectedService === 'Fastag' ? [200, 500, 1000] : [100, 199, 299, 499, 999]).map(amt => (
                        <button key={amt} type="button" onClick={() => setManualAmount(String(amt))}
                          className="px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 transition-all">
                          + ₹{amt}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Info grid */}
                  {selectedService === 'Fastag' ? (
                    <div className="grid grid-cols-3 gap-2 pt-3 text-center border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <p className="text-[10px] text-slate-400">Current Balance</p>
                        <p className="font-extrabold text-xs text-slate-800 dark:text-white mt-0.5">
                          ₹{parseAdditional(billData?.additional)['Current Balance'] || parseAdditional(billData?.additional)['current_balance'] || parseAdditional(billData?.additional)['balance'] || '415.00'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Max Recharge</p>
                        <p className="font-extrabold text-xs text-slate-800 dark:text-white mt-0.5">
                          ₹{parseAdditional(billData?.additional)['Max Recharge'] || parseAdditional(billData?.additional)['max_recharge'] || '9585.00'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Tag Status</p>
                        <p className="font-extrabold text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">
                          {parseAdditional(billData?.additional)['Tag Status'] || parseAdditional(billData?.additional)['tag_status'] || 'Active'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 pt-3 text-center border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <p className="text-[10px] text-slate-400">Min Amount</p>
                        <p className="font-extrabold text-xs text-slate-800 dark:text-white mt-0.5">₹{selectedBiller.amount_minimum}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Max Amount</p>
                        <p className="font-extrabold text-xs text-slate-800 dark:text-white mt-0.5">₹{selectedBiller.amount_maximum}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Provider Status</p>
                        <p className={`font-extrabold text-xs mt-0.5 ${selectedBiller.biller_status === 'off' ? 'text-red-500' : 'text-emerald-600'}`}>
                          {selectedBiller.biller_status === 'off' ? 'Inactive' : 'Active'}
                        </p>
                      </div>
                    </div>
                  )}

                  {billData && (
                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                      <button type="button" onClick={() => setShowBillDetails(v => !v)}
                        className="w-full flex items-center justify-between text-[11px] font-bold text-slate-500 hover:text-slate-700 transition">
                        <span>View Bill Details</span>
                        {showBillDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      {showBillDetails && (
                        <div className="mt-3 space-y-2 text-left">
                          {billData.bill_number && (
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">Bill Number</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">{billData.bill_number}</span>
                            </div>
                          )}
                          {billData.bill_period && (
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">Bill Period</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">{billData.bill_period}</span>
                            </div>
                          )}
                          {billData.bill_date && (
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">Bill Date</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">{billData.bill_date}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button type="button" disabled={checkoutLoading} onClick={handlePaymentCheckout}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold py-4 px-6 rounded-2xl shadow-lg shadow-emerald-600/25 active:scale-[0.98] transition flex items-center justify-center gap-2 text-sm">
                  {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {checkoutLoading ? 'Opening checkout...' : `Pay ₹${selectedPlan ? (selectedPlan.rs || selectedPlan.amount) : (selectedBiller.bill_fetch_supported && billData?.due_amount ? billData.due_amount : manualAmount || '---')}`}
                </button>
              </div>
            )}

            {/* STEP 4: Success Receipt / Status page */}
            {step === 4 && receiptData && (
              <div className="space-y-6">
                <div className="text-center py-4">
                  {pollingStatus === 'SUCCESS' ? (
                    <>
                      <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto mb-3 animate-bounce" />
                      <h3 className="text-xl font-black text-gray-900 dark:text-white">Recharge Successful!</h3>
                      <p className="text-[11px] text-slate-500 mt-1">Transaction completed successfully.</p>
                    </>
                  ) : pollingStatus === 'FAILURE' ? (
                    <>
                      <XCircle className="w-16 h-16 text-red-500 mx-auto mb-3" />
                      <h3 className="text-xl font-black text-gray-900 dark:text-white">Transaction Failed</h3>
                      <p className="text-[11px] text-slate-500 mt-1">Any deducted amount will be refunded shortly.</p>
                    </>
                  ) : (
                    <>
                      <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-amber-50 flex items-center justify-center">
                        <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
                      </div>
                      <h3 className="text-xl font-black text-gray-900 dark:text-white">Processing...</h3>
                      <p className="text-[11px] text-slate-500 mt-1">Payment verified. Recharge is in progress.</p>
                    </>
                  )}
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-5 rounded-3xl space-y-3">
                  {[
                    { label: 'Status', val: <StatusBadge status={pollingStatus || receiptData.status || 'PENDING'} /> },
                    { label: 'Carrier/Operator', val: receiptData.operator_name },
                    { label: 'Account / Number', val: receiptData.consumer_number },
                    { label: 'Amount', val: <span className="font-extrabold text-sm">₹{receiptData.amount}</span> },
                    { label: 'Reference Order ID', val: <span className="font-mono text-[10px] select-all">{receiptData.transaction_id || receiptData.order_id || bbpsOrderId || '---'}</span> },
                    receiptData.approval_no ? { label: 'Approval Code', val: <span className="font-mono text-[10px] select-all">{receiptData.approval_no}</span> } : null,
                    receiptData.opr_id ? { label: 'Operator Reference', val: <span className="font-mono text-[10px] select-all">{receiptData.opr_id}</span> } : null,
                  ].filter(Boolean).map((row: any, i, arr) => (
                    <div key={i} className={`flex justify-between text-xs ${i < arr.length - 1 ? 'border-b border-slate-100 dark:border-slate-800 pb-2.5' : ''}`}>
                      <span className="text-slate-400">{row.label}</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{row.val}</span>
                    </div>
                  ))}
                </div>

                <div className="flex gap-3">
                  <button type="button"
                    onClick={() => { setActiveTab('history'); handleCloseWizard(); loadHistory(); }}
                    className="flex-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold py-3.5 px-4 rounded-2xl transition text-xs flex items-center justify-center gap-1.5">
                    <History className="w-4 h-4" /> View History
                  </button>
                  <button type="button" onClick={handleCloseWizard}
                    className="flex-1 bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold py-3.5 px-4 rounded-2xl transition active:scale-95 text-xs">
                    Done
                  </button>
                </div>
              </div>
            )}
              </>
            )}
          </div>
        ) : (
          /* TAB PANEL (Services grid & transactions history) */
          <div>
            <div className="p-6 sm:p-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <h1 className="text-xl font-black text-gray-900 dark:text-white tracking-tight text-center">Recharge &amp; Pay Bills</h1>
              <p className="text-[11px] text-slate-500 text-center mt-1 mb-5">Fast, secure payments powered by BBPS &amp; Razorpay</p>

              <div className="flex bg-slate-100 dark:bg-slate-800 rounded-2xl p-1 mb-5">
                <button onClick={() => setActiveTab('services')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${activeTab === 'services' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  Services
                </button>
                <button onClick={() => setActiveTab('history')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${activeTab === 'history' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  <History className="w-3.5 h-3.5" /> My Transactions
                </button>
              </div>

              {activeTab === 'services' && (
                <div className="relative">
                  <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-gray-400" />
                  <input type="text" placeholder="Search services..." value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all text-sm" />
                </div>
              )}
            </div>

            {/* TAB: Services Grid */}
            {activeTab === 'services' && (
              <div className="p-6 space-y-8">
                {SERVICE_CATEGORIES.map((cat, catIdx) => {
                  const matched = cat.items.filter(i => i.name.toLowerCase().includes(searchQuery.toLowerCase()));
                  if (!matched.length) return null;
                  return (
                    <div key={catIdx} className="space-y-3">
                      <h2 className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{cat.title}</h2>
                      <div className="bg-slate-50/50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800 p-5 rounded-3xl">
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-5">
                          {matched.map((item, itemIdx) => {
                            const Icon = item.icon;
                            return (
                              <button key={itemIdx} onClick={() => setSelectedService(item.id)}
                                className="group flex flex-col items-center text-center space-y-2 focus:outline-none transition">
                                <div className={`w-12 h-12 rounded-full flex items-center justify-center border transition-all duration-300 shadow-sm group-hover:shadow-md group-hover:scale-110 ${item.color}`}>
                                  <Icon className="w-5 h-5" />
                                </div>
                                <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 tracking-tight group-hover:text-emerald-600 transition-colors leading-tight">{item.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {SERVICE_CATEGORIES.every(cat => !cat.items.filter(i => i.name.toLowerCase().includes(searchQuery.toLowerCase())).length) && (
                  <div className="text-center py-20 text-slate-400 space-y-2">
                    <p className="font-semibold text-xs">No services match your search.</p>
                    <p className="text-[10px]">Try: Prepaid, Water, eChallan</p>
                  </div>
                )}
              </div>
            )}

            {/* TAB: Unioned History Ledger */}
            {activeTab === 'history' && (
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-500">Unioned Transaction Ledger</p>
                  <button onClick={loadHistory} disabled={txLoading}
                    className="flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700 font-bold transition">
                    <RefreshCw className={`w-3.5 h-3.5 ${txLoading ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                </div>

                {txLoading && !txHistory.length ? (
                  <div className="flex items-center justify-center py-20 gap-2 text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
                    <span className="text-xs">Loading transactions...</span>
                  </div>
                ) : !txHistory.length ? (
                  <div className="text-center py-20 space-y-3 text-slate-400">
                    <History className="w-10 h-10 mx-auto opacity-30" />
                    <p className="text-sm font-semibold">No transactions yet</p>
                    <p className="text-[11px]">Your recharges and bill payments will appear here.</p>
                    <button onClick={() => setActiveTab('services')}
                      className="mt-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-2.5 px-5 rounded-2xl transition">
                      Pay a Bill
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {txHistory.map(tx => (
                      <div key={tx._id} className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                        <button onClick={() => setExpandedTx(expandedTx === tx._id ? null : tx._id)}
                          className="w-full flex items-center justify-between p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-[10px] uppercase flex-shrink-0 ${getInitialColor(tx.operator_name || 'U')}`}>
                              {(tx.operator_name || 'U').slice(0, 2)}
                            </div>
                            <div>
                              <p className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[160px]">{tx.operator_name}</p>
                              <p className="text-[10px] text-slate-400">{tx.consumer_number} · {tx.service_type}</p>
                            </div>
                          </div>
                          <div className="text-right flex flex-col items-end gap-1 flex-shrink-0">
                            <p className="font-extrabold text-sm text-slate-900 dark:text-white">₹{tx.amount}</p>
                            <StatusBadge status={tx.status} />
                          </div>
                        </button>
                        {expandedTx === tx._id && (
                          <div className="px-4 pb-4 border-t border-slate-50 dark:border-slate-800 pt-3 space-y-2 bg-slate-50/50 dark:bg-slate-800/20 text-left">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">Order ID</span>
                              <span className="font-mono text-slate-600 dark:text-slate-400 select-all">{tx.order_id}</span>
                            </div>
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">System Gateway</span>
                              <span className="font-bold text-slate-600 dark:text-slate-400 uppercase text-[9px]">{tx.isBbps ? 'BBPS API' : 'Recharge API'}</span>
                            </div>
                            {tx.plan_type && (
                              <div className="flex justify-between text-[10px]">
                                <span className="text-slate-400">Plan Description</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-300">{tx.plan_type} {tx.plan_validity ? `(${tx.plan_validity})` : ''}</span>
                              </div>
                            )}
                            {tx.approval_no && (
                              <div className="flex justify-between text-[10px]">
                                <span className="text-slate-400">Approval No.</span>
                                <span className="font-mono text-slate-600 dark:text-slate-400 select-all">{tx.approval_no}</span>
                              </div>
                            )}
                            {tx.opr_id && (
                              <div className="flex justify-between text-[10px]">
                                <span className="text-slate-400">Operator Ref.</span>
                                <span className="font-mono text-slate-600 dark:text-slate-400 select-all">{tx.opr_id}</span>
                              </div>
                            )}
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">Transaction Date</span>
                              <span className="text-slate-600 dark:text-slate-400">{new Date(tx.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="bg-slate-50 dark:bg-slate-900/40 px-6 py-4 text-[10px] text-slate-400 flex items-center justify-center gap-1.5 border-t border-slate-100 dark:border-slate-800">
              <Info className="h-3.5 w-3.5 text-emerald-500" />
              <span>Payments are processed via Bharat Bill Payment System (BBPS) and Razorpay.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
