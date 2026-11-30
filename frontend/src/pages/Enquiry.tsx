import React from 'react';
import { useLocation } from 'react-router-dom';
import EnquiryFormSection from '../components/EnquiryFormSection';
import SEO from '../components/SEO';
import type { EnquiryType } from '../services/enquiry.service';

export default function Enquiry() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const queryType = params.get('type');
  const defaultType: EnquiryType | undefined =
    queryType === 'buyer' ? 'buyer' : queryType === 'seller' || queryType === 'owner' ? 'seller' : undefined;

  return (
    <div className="min-h-screen bg-[#F6F6F5] dark:bg-slate-950">
      <SEO
        title="Seller & Buyer Enquiry – ParkYourVehicles"
        description="Submit a seller first enquiry, space owner onboarding question, or buyer booking and payment issue directly to ParkYourVehicles."
      />
      <EnquiryFormSection id="enquiry" source="enquiry_page" defaultEnquiryType={defaultType} />
    </div>
  );
}
