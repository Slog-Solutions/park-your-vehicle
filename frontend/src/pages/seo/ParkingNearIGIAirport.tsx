import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';

const BASE_URL = 'https://parking.slogsolutions.com';

const faqs = [
  { question: 'How much does it cost to park at IGI Airport Delhi?', answer: 'Official IGI Airport parking costs ₹100 for the first hour (after a free 20-minute window) and up to ₹900–₹1,200 per day. Private facilities near the airport offer better long-stay rates at ₹200–₹500/day with shuttle service.' },
  { question: 'Is there free parking at IGI Airport?', answer: 'Yes. The first 20 minutes at IGI Airport are free, intended for drop-offs and quick pick-ups.' },
  { question: 'What is the cheapest way to park near IGI Airport?', answer: 'For stays of 2+ days, private parking lots 5–15 km from the airport (with shuttle transfers to the terminal) cost significantly less than on-site airport parking.' },
  { question: 'Can I book airport parking near IGI online?', answer: 'Yes. ParkYourVehicles lists verified parking options near IGI Airport with advance booking, rate comparison, and navigation to the facility.' },
  { question: 'How do I get from private parking to IGI Airport terminal?', answer: 'Private lots near IGI run shuttle services to the terminals. Confirm the schedule when booking and leave enough time for traffic and terminal check-in.' },
];

export default function ParkingNearIGIAirport() {
  return (
    <>
      <SEO
        title="Parking Near IGI Airport Delhi — Compare Rates & Book Online"
        description="Find and book parking near IGI Airport Delhi. Compare official airport parking vs private lots near T1, T2, and T3. Save up to 60% on long-stay airport parking."
        keywords="parking near IGI airport Delhi, IGI airport parking, Delhi airport parking, Terminal 3 parking Delhi, long stay airport parking Delhi, cheap airport parking Delhi"
        url={`${BASE_URL}/parking-near-igi-airport`}
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Delhi', url: `${BASE_URL}/parking-in-delhi` },
          { name: 'Parking Near IGI Airport', url: `${BASE_URL}/parking-near-igi-airport` },
        ]}
      />
      <FAQSchema items={faqs} />

      {/* ── Hero ── */}
      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">Delhi · IGI Airport</p>
          <h1 className="mt-3 text-[clamp(2.2rem,5.5vw,4.6rem)] font-semibold leading-none tracking-tight">
            Parking Near
            <br />IGI Airport Delhi
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/65">
            Compare official airport parking vs private lots near Terminal 1, 2, and 3. Book in
            advance and save up to 60% on longer stays.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link to="/find" className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]">
              Find Airport Parking
            </Link>
            <Link to="/blog/best-parking-near-igi-airport-delhi" className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10">
              Read the Full Guide →
            </Link>
          </div>
        </div>
      </section>

      {/* ── Comparison ── */}
      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-8 text-[clamp(1.6rem,4vw,2.8rem)] font-semibold text-[#171717]">Official airport vs private parking</h2>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-black/10 bg-white p-8 shadow-sm">
              <h3 className="mb-4 text-lg font-bold text-[#171717]">Official IGI Airport Parking</h3>
              <ul className="space-y-3 text-sm text-black/65">
                <li className="flex justify-between"><span>First 20 minutes</span><strong className="text-green-600">Free</strong></li>
                <li className="flex justify-between"><span>First hour</span><strong>₹100</strong></li>
                <li className="flex justify-between"><span>Per additional hour</span><strong>₹100</strong></li>
                <li className="flex justify-between"><span>Daily cap (approx.)</span><strong>₹900 – ₹1,200</strong></li>
                <li className="flex justify-between"><span>Walking distance to terminal</span><strong className="text-green-600">Yes</strong></li>
              </ul>
              <p className="mt-4 text-xs text-black/35">Best for: short stays, drop-offs, pick-ups</p>
            </div>
            <div className="rounded-2xl border-2 border-[#d9342b] bg-[#d9342b]/5 p-8">
              <h3 className="mb-4 text-lg font-bold text-[#d9342b]">Private Parking Near IGI</h3>
              <ul className="space-y-3 text-sm text-black/65">
                <li className="flex justify-between"><span>Per day (car)</span><strong>₹200 – ₹500</strong></li>
                <li className="flex justify-between"><span>3-day package</span><strong>₹500 – ₹1,200</strong></li>
                <li className="flex justify-between"><span>7-day package</span><strong>₹1,000 – ₹2,500</strong></li>
                <li className="flex justify-between"><span>Shuttle to terminal</span><strong>Included / ₹50–₹100</strong></li>
                <li className="flex justify-between"><span>CCTV & security</span><strong className="text-green-600">Most providers</strong></li>
              </ul>
              <p className="mt-4 text-xs text-black/35">Best for: stays of 2+ days, frequent flyers</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Tips ── */}
      <section className="bg-[#f5f3ee] px-4 py-14 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-2xl font-bold text-[#171717]">Tips for IGI Airport parking</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Book in advance', 'Pre-booked rates are almost always lower than walk-in pricing at both official and private lots.'],
              ['Use the free 20 minutes', 'For quick drop-offs and pick-ups, park inside the official lot and exit within 20 minutes to avoid any charge.'],
              ['Private = better for 2+ days', 'The savings on a 3–7 day private stay easily cover the shuttle convenience.'],
              ['Check 24-hour access', 'If your flight departs before 5 AM, confirm the private lot has round-the-clock access.'],
              ['Allow shuttle time', 'Add 20–30 minutes to your journey for the shuttle transfer to the terminal.'],
              ['Read recent reviews', 'Choose providers with consistent positive ratings for shuttle reliability and security.'],
            ].map(([title, desc]) => (
              <div key={title as string} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-black/8">
                <h3 className="mb-2 font-bold text-[#171717]">{title}</h3>
                <p className="text-sm text-black/60">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[860px]">
          <h2 className="mb-8 text-2xl font-bold text-[#171717]">Frequently asked questions</h2>
          <div className="space-y-4">
            {faqs.map((faq, i) => (
              <details key={i} className="group rounded-xl border border-black/8 bg-[#f5f3ee] p-5">
                <summary className="cursor-pointer list-none font-semibold text-[#171717] group-open:text-[#d9342b]">
                  {faq.question}
                </summary>
                <p className="mt-3 text-sm leading-7 text-black/65">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── Related ── */}
      <section className="border-t border-black/8 bg-[#f5f3ee] px-4 py-10 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="mb-4 text-sm font-bold text-black/40">Related guides</p>
          <div className="flex flex-wrap gap-3">
            <Link to="/blog/best-parking-near-igi-airport-delhi" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-black/8 transition hover:shadow-md">Complete IGI Airport Parking Guide</Link>
            <Link to="/parking-in-delhi" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-black/8 transition hover:shadow-md">All Delhi Parking</Link>
            <Link to="/blog/how-online-parking-booking-works" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-black/8 transition hover:shadow-md">How Online Booking Works</Link>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="bg-[#171717] px-4 py-14 text-white sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-[1220px] flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-2xl font-bold">Book IGI Airport parking now</h2>
            <p className="mt-2 text-white/60">Compare verified providers, check rates, and confirm your spot before you travel.</p>
          </div>
          <Link to="/find" className="shrink-0 rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]">
            Search Airport Parking
          </Link>
        </div>
      </section>
    </>
  );
}
