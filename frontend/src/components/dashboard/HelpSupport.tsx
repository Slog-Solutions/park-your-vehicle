import React, { useState } from 'react';
import { Mail, Phone, ChevronDown, ChevronUp, Globe, FileText, MessageSquare, ArrowLeft } from 'lucide-react';

interface FAQItemProps {
  question: string;
  answer: string;
}

const FAQItem: React.FC<FAQItemProps> = ({ question, answer }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="bg-[#F8F9FA] dark:bg-gray-800 rounded-xl mb-3 overflow-hidden transition-colors">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-4 text-left focus:outline-none"
      >
        <span className="font-semibold text-gray-800 dark:text-gray-200 text-[15px]">{question}</span>
        {isOpen ? (
          <ChevronUp className="w-5 h-5 text-gray-400" />
        ) : (
          <ChevronDown className="w-5 h-5 text-gray-400" />
        )}
      </button>
      {isOpen && (
        <div className="px-4 pb-4 text-sm text-gray-600 dark:text-gray-400">
          {answer}
        </div>
      )}
    </div>
  );
};

interface HelpSupportProps {
  onOpenChat: () => void;
  darkMode?: boolean;
}

const HelpSupport: React.FC<HelpSupportProps> = ({ onOpenChat, darkMode }) => {
  return (
    <div className={`min-h-screen bg-[#F4F6F9] dark:bg-gray-900 pb-20 ${darkMode ? 'dark' : ''}`}>
      {/* Header Section */}
      <div className="relative bg-[#1B7C63] pt-12 pb-24 px-6 overflow-hidden">
        {/* Background decorations */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full -translate-y-1/2 translate-x-1/3"></div>
        <div className="absolute bottom-0 right-10 w-40 h-40 bg-white opacity-5 rounded-full translate-y-1/3"></div>
        <div className="absolute top-1/2 left-0 w-32 h-32 bg-white opacity-5 rounded-full -translate-y-1/2 -translate-x-1/2"></div>
        
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-2xl font-bold text-white">Help & Support</h1>
          </div>
          <p className="text-[#A3D3C6] text-sm font-medium">Get answers, reach our team</p>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="px-5 -mt-16 relative z-20 space-y-5 max-w-3xl mx-auto">
        
        {/* Contact Support Card */}
        <div className="bg-white dark:bg-gray-800 rounded-[20px] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-1 h-4 bg-[#1B7C63] rounded-full"></div>
              <span className="text-xs font-bold tracking-wider text-gray-400 dark:text-gray-500 uppercase">Contact Support</span>
            </div>
            <div className="flex items-center gap-1.5 bg-[#E8F5F1] dark:bg-gray-700/50 px-2.5 py-1 rounded-full">
              <div className="w-1.5 h-1.5 bg-[#1B7C63] rounded-full"></div>
              <span className="text-[11px] font-semibold text-[#1B7C63] dark:text-[#A3D3C6]">Online</span>
            </div>
          </div>

          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-2">Need help right now?</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-5 leading-relaxed">
            Our team helps with onboarding, parking registration, pricing setup, and account questions.
          </p>

<<<<<<< HEAD
=======
          <div className="flex flex-col sm:flex-row gap-3 mb-5">
            <button
              onClick={onOpenChat}
              className="flex-1 flex items-center justify-center gap-2 bg-[#1B7C63] hover:bg-[#156651] text-white py-3.5 px-4 rounded-xl font-bold text-xs shadow-md transition-all active:scale-95"
            >
              <span>+</span> Raise Support Ticket to Company
            </button>
          </div>

>>>>>>> origin/devops
          <div className="space-y-3 mb-5">
            <div className="flex items-center gap-4 p-3 bg-[#F4F9F7] dark:bg-gray-700/30 rounded-xl">
              <div className="w-10 h-10 flex items-center justify-center bg-white dark:bg-gray-700 rounded-lg shadow-sm">
                <Mail className="w-5 h-5 text-[#1B7C63] dark:text-[#A3D3C6]" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-400">Email</p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">support@slogsolutions.com</p>
              </div>
            </div>
            <div className="flex items-center gap-4 p-3 bg-[#F4F9F7] dark:bg-gray-700/30 rounded-xl">
              <div className="w-10 h-10 flex items-center justify-center bg-white dark:bg-gray-700 rounded-lg shadow-sm">
                <Phone className="w-5 h-5 text-[#1B7C63] dark:text-[#A3D3C6]" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-400">Phone</p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">1800 123 4567</p>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button 
              onClick={() => window.open('mailto:support@slogsolutions.com', '_self')}
              className="flex-1 flex items-center justify-center gap-2 bg-[#1B7C63] hover:bg-[#156651] text-white py-3 rounded-xl font-semibold text-sm transition-colors"
            >
              <Mail className="w-4 h-4" />
              Email Us
            </button>
            <button 
              onClick={() => window.open('tel:18001234567', '_self')}
              className="flex-1 flex items-center justify-center gap-2 bg-transparent border border-[#1B7C63] text-[#1B7C63] dark:text-[#A3D3C6] dark:border-[#A3D3C6] hover:bg-[#F4F9F7] dark:hover:bg-gray-700 py-3 rounded-xl font-semibold text-sm transition-colors"
            >
              <Phone className="w-4 h-4" />
              Call Support
            </button>
          </div>
        </div>

        {/* FAQs Card */}
        <div className="bg-white dark:bg-gray-800 rounded-[20px] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-1 h-4 bg-[#F5A623] rounded-full"></div>
              <span className="text-xs font-bold tracking-wider text-gray-400 dark:text-gray-500 uppercase">FAQs</span>
            </div>
            <MessageSquare className="w-4 h-4 text-[#F5A623]" />
          </div>

          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Frequently Asked Questions</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">Quick answers for common seller issues</p>

          <div className="space-y-1">
            <FAQItem 
              question="How do I know if onboarding is approved?" 
              answer="You will receive an email and an SMS confirmation once our team has reviewed and approved your submitted documents. This usually takes 1-2 business days." 
            />
            <FAQItem 
              question="Why can't I register a parking space yet?" 
              answer="You must first complete the KYC and onboarding process before you can list a parking space. If you've completed this, please ensure you've added payout details." 
            />
            <FAQItem 
              question="Can I update pricing later?" 
              answer="Yes, you can edit your parking space pricing at any time through the Provider Dashboard. The changes will apply to all future bookings." 
            />
          </div>
        </div>

        {/* Reach Us Card */}
        <div className="bg-white dark:bg-gray-800 rounded-[20px] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-1 h-4 bg-[#4A90E2] rounded-full"></div>
              <span className="text-xs font-bold tracking-wider text-gray-400 dark:text-gray-500 uppercase">Reach Us</span>
            </div>
            <Globe className="w-4 h-4 text-[#4A90E2]" />
          </div>

          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-1">More Ways To Reach Us</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">Choose the channel that works best for you</p>

          <div className="space-y-3">
            <a 
              href="https://slogsolutions.com" 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center justify-between p-4 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 flex items-center justify-center bg-[#EBF3FC] dark:bg-blue-900/30 rounded-xl text-[#4A90E2]">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-gray-900 dark:text-white mb-0.5">Visit Website</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Read updates and access platform resources</p>
                </div>
              </div>
              <ChevronDown className="w-5 h-5 text-gray-300 -rotate-90 group-hover:text-gray-500" />
            </a>

            <button 
              onClick={() => window.open('mailto:support@slogsolutions.com', '_self')}
              className="w-full flex items-center justify-between p-4 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 flex items-center justify-center bg-[#E8F5F1] dark:bg-green-900/30 rounded-xl text-[#1B7C63] dark:text-[#A3D3C6]">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-bold text-gray-900 dark:text-white mb-0.5">Share An Issue</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Send screenshots or listing details to our support team</p>
                </div>
              </div>
              <ChevronDown className="w-5 h-5 text-gray-300 -rotate-90 group-hover:text-gray-500" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HelpSupport;
