import { Ticket, Car, Bell, LogIn, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface GuestLoginPlaceholderProps {
  title?: string;
  subtitle?: string;
}

const features = [
  { icon: <Ticket size={17} />, label: 'View & manage all your bookings' },
  { icon: <Car size={17} />, label: 'Save vehicles for quick booking' },
  { icon: <Bell size={17} />, label: 'Get real-time parking alerts' },
];

export default function GuestLoginPlaceholder({
  title = 'Login for Full Access',
  subtitle = 'Sign in to manage your bookings, save vehicles, and get real-time parking alerts.',
}: GuestLoginPlaceholderProps) {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#F2F4F8] flex flex-col md:pb-0 pb-24">
      <div className="flex-1 overflow-y-auto px-6 py-8">
        <div className="max-w-sm mx-auto flex flex-col">

          {/* Top spacer — accounts for fixed navbar */}
          <div className="h-20" />

          {/* Title */}
          <h1
            className="text-center font-black text-[#1C1C2E] leading-snug tracking-tight"
            style={{ fontSize: '22px' }}
          >
            {title}
          </h1>

          <div className="h-3" />

          {/* Subtitle */}
          <p
            className="text-center text-[#6B7280] font-medium leading-relaxed"
            style={{ fontSize: '13.5px' }}
          >
            {subtitle}
          </p>

          <div className="h-7" />

          {/* Section label */}
          <div className="flex items-center gap-2">
            <div className="w-[3px] h-[14px] bg-[#DC2626] rounded-sm flex-shrink-0" />
            <span className="text-[11px] font-extrabold text-[#9CA3AF] tracking-[1.1px] uppercase">
              What you unlock
            </span>
          </div>

          <div className="h-3" />

          {/* Feature rows */}
          <div className="flex flex-col gap-2">
            {features.map(({ icon, label }) => (
              <div
                key={label}
                className="flex items-center gap-3 bg-white border border-[#E5E7EB] rounded-[14px] px-[14px] py-[13px]"
              >
                <div className="w-9 h-9 rounded-[10px] bg-[#DC2626]/[0.08] flex items-center justify-center text-[#DC2626] flex-shrink-0">
                  {icon}
                </div>
                <span className="flex-1 text-[13px] font-semibold text-[#374151]">
                  {label}
                </span>
                <span className="px-2 py-[3px] bg-[#D1FAE5] rounded-full text-[10px] font-extrabold text-[#065F46] tracking-[0.6px] flex-shrink-0">
                  FREE
                </span>
              </div>
            ))}
          </div>

          <div className="h-8" />

          {/* Login CTA */}
          <button
            onClick={() => navigate('/login')}
            className="flex items-center justify-center gap-2 w-full bg-[#DC2626] text-white font-extrabold rounded-[14px] hover:bg-[#b91c1c] active:bg-[#991b1b] transition-colors"
            style={{ height: '54px', fontSize: '15px' }}
          >
            <LogIn size={18} />
            Login
          </button>

          <div className="h-3" />

          {/* Register CTA */}
          <button
            onClick={() => navigate('/register')}
            className="flex items-center justify-center gap-2 w-full bg-white text-[#DC2626] font-extrabold rounded-[14px] border-2 border-[#DC2626] hover:bg-[#DC2626]/[0.05] active:bg-[#DC2626]/[0.1] transition-colors"
            style={{ height: '54px', fontSize: '15px' }}
          >
            <UserPlus size={18} />
            Create an Account
          </button>

        </div>
      </div>
    </div>
  );
}
