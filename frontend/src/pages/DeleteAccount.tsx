import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { deleteAccountSchema, DeleteAccountInput } from "../schemas";
import { useTranslation } from "react-i18next";

export default function DeleteAccount() {
  const { t } = useTranslation();
  const [submitted, setSubmitted] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [tempEmail, setTempEmail] = useState("");

  const { register, handleSubmit, formState: { errors } } = useForm<DeleteAccountInput>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: {
      email: "",
    }
  });

  const onSubmit = (data: DeleteAccountInput) => {
    setTempEmail(data.email);
    setShowConfirm(true); // open popup
  };

  const confirmDelete = () => {
    console.log("Delete request for:", tempEmail);
    setShowConfirm(false);
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="max-w-2xl w-full bg-white shadow-xl rounded-2xl p-8">

        {/* Header */}
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          {t('deleteAccount.title', 'Delete Account')}
        </h1>
        <p className="text-gray-600 mb-6">
          {t('deleteAccount.subtitle', 'ParkYourVehicles')}
        </p>

        {/* Description */}
        <div className="bg-gray-100 p-5 rounded-lg mb-6">
          <p className="text-gray-700 mb-3">
            {t('deleteAccount.descIntro', 'To request account deletion, you can:')}
          </p>

          <ul className="list-disc pl-5 text-gray-600 space-y-1">
            <li>{t('deleteAccount.emailUsAt', 'Email us at')}: <strong>slog.doon@gmail.com</strong></li>
            <li>{t('deleteAccount.orSubmit', 'Or submit your request below')}</li>
          </ul>
        </div>

        {/* Form */}
        {!submitted ? (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('deleteAccount.enterEmail', 'Enter your registered email')}
              </label>
              <input
                type="email"
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                {...register('email')}
              />
              {errors.email && (
                <p className="mt-1 text-xs font-semibold text-red-500">{errors.email.message}</p>
              )}
            </div>

            <button
              type="submit"
              className="w-full bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg font-semibold"
            >
              {t('deleteAccount.submitBtn', 'Request Account Deletion')}
            </button>
          </form>
        ) : (
          <div className="text-center">
            <p className="text-green-600 font-semibold mb-2">
              ✅ {t('deleteAccount.requestSubmitted', 'Request Submitted')}
            </p>
            <p className="text-gray-600 text-sm">
              {t('deleteAccount.processingTime', 'We will process your request within 7–10 business days.')}
            </p>
          </div>
        )}

        {/* Info Section */}
        <div className="mt-8 border-t pt-6">
          <h3 className="font-semibold text-gray-800 mb-2">
            {t('deleteAccount.whatWillBeDeleted', 'What will be deleted:')}
          </h3>
          <ul className="list-disc pl-5 text-gray-600 space-y-1">
            <li>{t('deleteAccount.itemAccount', 'Your account')}</li>
            <li>{t('deleteAccount.itemPersonal', 'Personal details')}</li>
            <li>{t('deleteAccount.itemDocs', 'Uploaded documents')}</li>
            <li>{t('deleteAccount.itemSpaces', 'Parking listings')}</li>
          </ul>

          <h3 className="font-semibold text-gray-800 mt-4 mb-2">
            {t('deleteAccount.dataRetention', 'Data Retention:')}
          </h3>
          <p className="text-gray-600 text-sm">
            {t('deleteAccount.dataRetentionDesc', 'Some data may be retained for legal purposes for up to 30 days.')}
          </p>
        </div>
      </div>

      {/* 🔥 CONFIRM POPUP */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm shadow-2xl">

            <h2 className="text-lg font-bold text-red-600 mb-3">
              {t('deleteAccount.confirmTitle', 'Confirm Deletion')}
            </h2>

            <p className="text-gray-600 text-sm mb-4">
              {t('deleteAccount.confirmDesc', 'Are you sure you want to request account deletion? This action cannot be undone.')}
            </p>

            <div className="flex gap-3">
              <button
                onClick={confirmDelete}
                className="flex-1 bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg"
              >
                {t('deleteAccount.confirmBtn', 'Yes, Delete')}
              </button>

              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 bg-gray-200 py-2 rounded-lg"
              >
                {t('deleteAccount.cancelBtn', 'Cancel')}
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}