import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';

const BASE_URL = 'https://parking.slogsolutions.com';

const faqs = [
  { question: 'Where can I find parking near Clock Tower Dehradun?', answer: 'Verified paid parking is available within 200–500 m of Clock Tower (Ghanta Ghar). ParkYourVehicles lists multiple options in this area that you can compare and pre-book.' },
  { question: 'How much does hourly parking cost in Dehradun?', answer: 'Hourly rates for two-wheelers are ₹10–₹25 and for four-wheelers ₹30–₹80, depending on the area and whether the facility is covered or open-air.' },
  { question: 'Is monthly parking available in Dehradun?', answer: 'Yes. Monthly plans start at ₹400 for two-wheelers and ₹1,500 for cars. These are ideal for daily commuters and office workers.' },
  { question: 'Can I book parking in Dehradun online?', answer: 'Yes. ParkYourVehicles lets you search, compare, and book parking in Dehradun from your phone in under 60 seconds.' },
  { question: 'Which areas in Dehradun have reliable parking options?', answer: 'Reliable parking is available near Clock Tower, Rajpur Road, ISBT, Dehradun Railway Station, Pacific Mall, and the IT Park area.' },
];

const areas = [
  { name: 'Clock Tower (Ghanta Ghar)', desc: 'Central commercial hub with high footfall' },
  { name: 'Rajpur Road', desc: 'Office corridors, restaurants & retail' },
  { name: 'ISBT Dehradun', desc: 'Long-stay & transit parking available' },
  { name: 'Dehradun Railway Station', desc: 'Short-stay and overnight parking' },
  { name: 'Pacific Mall Area', desc: 'Retail & weekend parking demand' },
  { name: 'Saharanpur Road / Ring Road', desc: 'IT Park and residential parking' },
];

export default function ParkingInDehradun() {
  return (
    <>
      <SEO
        title="Parking in Dehradun — Find & Book Verified Spots Online"
        description="Find affordable and secure parking in Dehradun near Clock Tower, Rajpur Road, ISBT, and Railway Station. Compare hourly and monthly plans. Book online in seconds."
        keywords="parking in Dehradun, Dehradun parking, book parking Dehradun, parking near clock tower Dehradun, monthly parking Dehradun, vehicle parking Dehradun, parking spots Dehradun Uttarakhand"
        url={`${BASE_URL}/parking-in-dehradun`}
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Dehradun', url: `${BASE_URL}/parking-in-dehradun` },
        ]}
      />
      <FAQSchema items={faqs} />

      {/* ── Hero ── */}
      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">
            Uttarakhand · Dehradun
          </p>
          <h1 className="mt-3 text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-none tracking-tight">
            Parking in Dehradun
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/65">
            Verified parking spaces near Clock Tower, Rajpur Road, ISBT, and Dehradun Railway
            Station. Book in advance — pay online — park without searching.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              to="/find"
              className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]"
            >
              Find Parking in Dehradun
            </Link>
            <Link
              to="/monthly-parking-dehradun"
              className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10"
            >
              View Monthly Plans →
            </Link>
          </div>
        </div>
      </section>

      {/* ── Areas ── */}
      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#d9342b]">Where we operate</p>
          <h2 className="mb-8 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">
            Popular parking zones in Dehradun
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {areas.map(({ name, desc }) => (
              <div
                key={name}
                className="rounded-xl border border-black/8 bg-white p-5 shadow-sm"
              >
                <div className="mb-2 h-2 w-8 rounded-full bg-[#d9342b]" />
                <h3 className="font-bold text-[#171717]">{name}</h3>
                <p className="mt-1 text-sm text-black/55">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Why ParkYourVehicles ── */}
      <section className="bg-[#f5f3ee] px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] lg:grid lg:grid-cols-2 lg:gap-16 lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d9342b]">Why choose us</p>
            <h2 className="mt-3 text-[clamp(1.8rem,4vw,3rem)] font-semibold leading-tight text-[#171717]">
              Parking in Dehradun, the smarter way
            </h2>
            <p className="mt-5 text-base leading-7 text-black/65">
              Dehradun's roads are getting busier every year. Between tourist season, office hours,
              and ISBT traffic, finding parking without a plan is stressful and time-consuming.
              ParkYourVehicles changes that — verified spaces, transparent pricing, digital booking.
            </p>
          </div>
          <ul className="mt-10 space-y-4 lg:mt-0">
            {[
              ['Verified providers', 'Every parking space on our platform is checked before listing.'],
              ['Transparent pricing', 'See hourly and monthly rates before you commit.'],
              ['Instant confirmation', 'Book and receive confirmation in under 60 seconds.'],
              ['Navigate to entry', 'Get guided to the correct gate, not just the general area.'],
              ['Secure payments', 'Pay online via UPI, card, or net banking — no cash needed.'],
            ].map(([title, desc]) => (
              <li key={title as string} className="flex items-start gap-3">
                <span className="mt-1 h-5 w-5 shrink-0 rounded-full bg-[#d9342b] text-white flex items-center justify-center text-[10px] font-bold">✓</span>
                <div>
                  <span className="font-semibold text-[#171717]">{title}</span>
                  <span className="ml-1 text-sm text-black/55">{desc}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Rates ── */}
      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-8 text-2xl font-bold text-[#171717]">Typical parking rates in Dehradun</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Two-wheeler hourly', rate: '₹10 – ₹25' },
              { label: 'Car/four-wheeler hourly', rate: '₹30 – ₹80' },
              { label: 'Two-wheeler monthly', rate: '₹400 – ₹800' },
              { label: 'Car monthly', rate: '₹1,500 – ₹3,500' },
            ].map(({ label, rate }) => (
              <div key={label} className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/8">
                <p className="text-sm font-semibold text-black/50">{label}</p>
                <p className="mt-2 text-2xl font-bold text-[#d9342b]">{rate}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-black/40">Rates vary by provider and area. Compare actual listings for exact pricing.</p>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="bg-[#f5f3ee] px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[860px]">
          <h2 className="mb-8 text-2xl font-bold text-[#171717]">Frequently asked questions</h2>
          <div className="space-y-4">
            {faqs.map((faq, i) => (
              <details key={i} className="group rounded-xl border border-black/8 bg-white p-5">
                <summary className="cursor-pointer list-none font-semibold text-[#171717] group-open:text-[#d9342b]">
                  {faq.question}
                </summary>
                <p className="mt-3 text-sm leading-7 text-black/65">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── Related blogs ── */}
      <section className="px-4 py-14 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-xl font-bold text-[#171717]">Helpful guides for Dehradun drivers</h2>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'Complete Guide to Parking in Dehradun', href: '/blog/parking-in-dehradun-guide' },
              { label: 'Parking Near Dehradun Railway Station', href: '/blog/parking-near-dehradun-railway-station' },
              { label: 'Monthly vs Hourly Parking: Which to Choose?', href: '/blog/monthly-vs-hourly-parking' },
              { label: 'How Online Parking Booking Works', href: '/blog/how-online-parking-booking-works' },
            ].map(({ label, href }) => (
              <Link key={href} to={href} className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
                {label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── Bottom CTA ── */}
      <section className="bg-[#171717] px-4 py-16 text-white sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-[1220px] flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-2xl font-bold">Ready to book parking in Dehradun?</h2>
            <p className="mt-2 text-white/60">Search verified spaces, compare rates, and reserve in under 60 seconds.</p>
          </div>
          <Link
            to="/find"
            className="shrink-0 rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]"
          >
            Search Parking Now
          </Link>
        </div>
      </section>
    </>
  );
}
