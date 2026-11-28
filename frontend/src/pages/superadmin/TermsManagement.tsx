import DOMPurify from 'dompurify';
import React, { useEffect, useState, useRef } from 'react';
import { toast } from 'react-toastify';
import api from '../../utils/api';
import { termsSchema } from '../../schemas';
import RichTextEditor from '../../components/superadmin/RichTextEditor';
import {
  FileText,
  Save,
  CheckCircle,
  Eye,
  History,
  AlertTriangle,
  RefreshCw,
  Plus
} from 'lucide-react';

interface TermsVersion {
  _id: string;
  title: string;
  content: string;
  version: number;
  status: 'draft' | 'published';
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  createdBy?: {
    name: string;
    email: string;
  };
  updatedBy?: {
    name: string;
    email: string;
  };
  publishedBy?: {
    name: string;
    email: string;
  };
}

export type TermsDocType = 'buyer' | 'seller' | 'customer_care';

export default function TermsManagement() {
  const [docType, setDocType] = useState<TermsDocType>('buyer');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [version, setVersion] = useState<number | null>(null);
  const [status, setStatus] = useState<'draft' | 'published' | 'none'>('none');
  const [history, setHistory] = useState<TermsVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [showConfirmPublish, setShowConfirmPublish] = useState(false);

  // Use refs to keep autosave values current without restarting interval
  const docTypeRef = useRef(docType);
  const draftIdRef = useRef(draftId);
  const statusRef = useRef(status);
  const titleRef = useRef(title);
  const contentRef = useRef(content);

  useEffect(() => {
    docTypeRef.current = docType;
    draftIdRef.current = draftId;
    statusRef.current = status;
    titleRef.current = title;
    contentRef.current = content;
  }, [docType, draftId, status, title, content]);

  // Fetch data on initial load and when document type changes
  useEffect(() => {
    fetchData();
  }, [docType]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Fetch current draft for type
      const draftRes = await api.get(`/terms-conditions/draft?type=${docType}`);
      const draftData = draftRes.data?.data;
      if (draftData) {
        setDraftId(draftData._id);
        setTitle(draftData.title);
        setContent(draftData.content);
        setVersion(draftData.version);
        setStatus('draft');
      } else {
        // If no draft, fetch latest published version details to display or initialize a clean state
        const latestRes = await api.get(`/terms-conditions/latest?type=${docType}`).catch(() => null);
        const latestData = latestRes?.data?.data;
        if (latestData) {
          setTitle(latestData.title);
          setContent(latestData.content);
          setVersion(latestData.version);
          setStatus('published');
          setDraftId(latestData._id); // reference to allow cloning into new draft later
        } else {
          setTitle(
            docType === 'buyer'
              ? 'Terms & Conditions (Buyer)'
              : docType === 'seller'
              ? 'Terms & Conditions (Seller)'
              : 'Terms & Conditions (Customer Care Agent)'
          );
          setContent('');
          setVersion(1);
          setStatus('none');
          setDraftId(null);
        }
      }

      // 2. Fetch history for type
      const historyRes = await api.get(`/terms-conditions/history?type=${docType}`);
      setHistory(historyRes.data?.data || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to fetch terms and conditions.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDraft = async (silent: boolean = false) => {
    const activeTitle = titleRef.current;
    const activeContent = contentRef.current;
    const activeDocType = docTypeRef.current;
    const activeDraftId = draftIdRef.current;
    const activeStatus = statusRef.current;

    // Validate using Zod schema
    const validation = termsSchema.safeParse({ title: activeTitle, content: activeContent, type: activeDocType });
    if (!validation.success) {
      if (!silent) {
        toast.error(validation.error?.errors?.[0]?.message || validation.error?.issues?.[0]?.message || 'Validation error');
      }
      return;
    }

    if (silent) {
      // Check if saving is actually needed (e.g. don't save if it's already published status with no changes)
      if (activeStatus === 'published') return;
    } else {
      setSubmitting(true);
    }

    try {
      if (activeDraftId && activeStatus === 'draft') {
        // Update existing draft
        const res = await api.put(`/terms-conditions/${activeDraftId}`, {
          title: activeTitle,
          content: activeContent
        });
        if (!silent) {
          toast.success(res.data?.message || 'Draft saved successfully!');
        }
      } else {
        // Create new draft
        const res = await api.post('/terms-conditions', {
          title: activeTitle,
          content: activeContent,
          type: activeDocType
        });
        const newDraft = res.data?.data;
        if (newDraft) {
          setDraftId(newDraft._id);
          setVersion(newDraft.version);
          setStatus('draft');
        }
        if (!silent) {
          toast.success(res.data?.message || 'Draft created successfully!');
        }
      }

      // Refetch history silently
      const historyRes = await api.get(`/terms-conditions/history?type=${activeDocType}`);
      setHistory(historyRes.data?.data || []);
    } catch (err: any) {
      if (!silent) {
        toast.error(err?.response?.data?.message || 'Failed to save terms draft.');
      }
    } finally {
      if (!silent) {
        setSubmitting(false);
      }
    }
  };

  // Setup Autosave Interval (every 45s)
  useEffect(() => {
    const interval = setInterval(() => {
      handleSaveDraft(true);
    }, 45000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  const handlePublishClick = () => {
    const validation = termsSchema.safeParse({ title, content, type: docType });
    if (!validation.success) {
      toast.error(validation.error?.errors?.[0]?.message || validation.error?.issues?.[0]?.message || 'Validation error');
      return;
    }
    setShowConfirmPublish(true);
  };

  const handleConfirmPublish = async () => {
    setShowConfirmPublish(false);
    setPublishing(true);

    try {
      let targetId = draftId;

      // If status is published, we must create a new draft first so that versioning is correctly incremented and immutable
      if (status === 'published' || !draftId) {
        const createRes = await api.post('/terms-conditions', { title, content, type: docType });
        targetId = createRes.data?.data?._id;
      }

      if (!targetId) {
        throw new Error('No draft version ready to publish.');
      }

      const res = await api.patch(`/terms-conditions/${targetId}/publish`);
      toast.success(res.data?.message || 'Terms published successfully!');
      await fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to publish terms.');
    } finally {
      setPublishing(false);
    }
  };

  const handleCreateNewVersion = () => {
    setDraftId(null);
    setStatus('none');
    setVersion(version ? version + 1 : 1);
    const targetLabel = docType === 'buyer' ? 'Buyers' : docType === 'seller' ? 'Sellers' : 'Customer Care Agents';
    toast.info(`Ready to author new version v${version ? version + 1 : 1} for ${targetLabel}.`);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <RefreshCw className="h-10 w-10 text-indigo-600 animate-spin mb-4" />
        <p className="text-gray-500 font-medium">Fetching terms management data...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn pb-12">
      {/* Header Panel */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between bg-white border border-gray-200 rounded-2xl p-6 shadow-sm gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
            <FileText className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-gray-900">Terms & Conditions Management</h1>
            <p className="text-gray-500 text-sm mt-0.5">Author separate legal guidelines for Buyers, Sellers, and Customer Care Agents.</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {status === 'published' && (
            <button
              onClick={handleCreateNewVersion}
              className="flex items-center gap-1.5 px-4 py-2 bg-indigo-50 text-indigo-600 font-bold text-xs rounded-xl hover:bg-indigo-100 transition"
            >
              <Plus size={14} />
              Create New Version
            </button>
          )}

          <button
            onClick={() => setPreviewMode(!previewMode)}
            className="flex items-center gap-1.5 px-4 py-2 bg-gray-100 text-gray-700 font-bold text-xs rounded-xl hover:bg-gray-200 transition"
          >
            <Eye size={14} />
            {previewMode ? 'Edit Layout' : 'Live Preview'}
          </button>

          <button
            onClick={() => handleSaveDraft(false)}
            disabled={submitting || publishing}
            className="flex items-center gap-1.5 px-4 py-2 bg-white border border-gray-300 text-gray-700 font-bold text-xs rounded-xl hover:bg-gray-50 disabled:opacity-50 transition"
          >
            <Save size={14} />
            Save Draft
          </button>

          <button
            onClick={handlePublishClick}
            disabled={submitting || publishing}
            className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 text-white font-extrabold text-xs rounded-xl hover:bg-emerald-700 disabled:opacity-50 transition shadow-sm"
          >
            <CheckCircle size={14} />
            Publish
          </button>
        </div>
      </div>

      {/* Editor & Dropdown Body */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
            {/* Header controls & selector */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
              <div className="flex items-center gap-3">
                <span className="text-xs font-black uppercase tracking-wider text-slate-400">Document Type</span>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as TermsDocType)}
                  className="px-3.5 py-1.5 border border-gray-300 rounded-xl text-xs font-bold text-gray-800 bg-white focus:outline-none focus:border-indigo-500 transition"
                >
                  <option value="buyer">Buyer</option>
                  <option value="seller">Seller</option>
                  <option value="customer_care">Customer Care Agent</option>
                </select>
              </div>

              <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase ${
                status === 'published' 
                  ? 'bg-emerald-50 border border-emerald-100 text-emerald-800' 
                  : status === 'draft'
                  ? 'bg-amber-50 border border-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-600'
              }`}>
                {status === 'published' ? 'Active / Published' : status === 'draft' ? 'Draft' : 'New Draft'} (v{version || 1})
              </span>
            </div>

            {previewMode ? (
              /* PREVIEW AREA */
              <div className="space-y-4 pt-2">
                <h1 className="text-2xl font-black text-slate-800">{title || 'Untitled Terms'}</h1>
                <div
                  className="prose prose-sm max-w-none text-slate-700 leading-relaxed text-sm space-y-4 border-t pt-4"
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content || '<p className="text-gray-400 italic">No content written yet.</p>') }}
                />
              </div>
            ) : (
              /* EDITOR FIELDS */
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">Document Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`e.g. Terms & Conditions (${docType === 'buyer' ? 'Buyer' : docType === 'seller' ? 'Seller' : 'Customer Care Agent'})`}
                    className="w-full h-11 border border-gray-300 rounded-xl px-4 text-xs font-bold text-gray-800 focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">Document Content (Rich Text Editor)</label>
                  <RichTextEditor value={content} onChange={setContent} />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar History Panel */}
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b pb-3">
              <History className="h-5 w-5 text-indigo-600" />
              <h2 className="text-sm font-black text-gray-800">Version History ({docType === 'buyer' ? 'Buyer' : 'Seller'})</h2>
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-gray-400 italic py-4 text-center">No version logs found.</p>
            ) : (
              <div className="divide-y divide-gray-100 max-h-[500px] overflow-y-auto pr-1">
                {history.map((item) => (
                  <div key={item._id} className="py-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-800">v{item.version} - {item.title}</span>
                      <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                        item.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {item.status}
                      </span>
                    </div>

                    <div className="text-[10px] text-gray-400 space-y-0.5 leading-relaxed bg-gray-50/50 p-2 rounded-lg border border-gray-100">
                      <p>Updated: {new Date(item.updatedAt).toLocaleString()}</p>
                      {item.publishedAt && <p>Published: {new Date(item.publishedAt).toLocaleString()}</p>}
                      {item.createdBy && <p>Author: {item.createdBy.name}</p>}
                      {item.publishedBy && <p>Publisher: {item.publishedBy.name}</p>}
                    </div>

                    {item.status !== 'draft' && (
                      <button
                        onClick={() => {
                          setTitle(item.title);
                          setContent(item.content);
                          setVersion(item.version);
                          setDraftId(item._id);
                          setStatus('draft');
                          toast.info(`Loaded Version v${item.version} into editor as draft.`);
                        }}
                        className="text-[10px] text-indigo-600 font-bold hover:underline block"
                      >
                        Restore Draft From Version
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CONFIRM PUBLISH MODAL */}
      {showConfirmPublish && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4 border">
            <div className="flex items-center gap-3 text-amber-600">
              <div className="p-2 bg-amber-50 rounded-xl">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h3 className="text-base font-black text-gray-900">Publish Terms & Conditions?</h3>
            </div>
            
            <p className="text-xs text-gray-500 leading-relaxed">
              Are you sure you want to publish these Terms & Conditions for <strong className="text-gray-800 uppercase">{docType}</strong>? This will update the terms document version to <strong className="text-gray-900">v{version || 1}</strong>.
            </p>
            <p className="text-xs text-red-600 font-bold bg-red-50 border border-red-100 p-3.5 rounded-xl leading-relaxed">
              Publishing will immediately replace the currently active Terms & Conditions for all {docType} users.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowConfirmPublish(false)}
                className="px-4 py-2.5 bg-gray-100 text-gray-700 font-bold text-xs rounded-xl hover:bg-gray-200 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmPublish}
                className="px-4 py-2.5 bg-emerald-600 text-white font-extrabold text-xs rounded-xl hover:bg-emerald-700 transition"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
