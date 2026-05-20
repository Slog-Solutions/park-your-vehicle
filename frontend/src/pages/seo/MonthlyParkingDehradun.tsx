import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';

const BASE_URL = 'https://parking.slogsolutions.com';

const faqs = [
  { question: 'What is the monthly parking rate for a car in Dehradun?', answer: 'Monthly parking for cars in Dehradun typically costs ₹1,500–₹3,500 depending on the area and whether the facility is covered or open-air.' },
  { question: 'Is monthly parking cheaper than hourly in Dehradun?', answer: 'Yes. For daily commuters who park 4 or more days per week, monthly plans save approximately 50–70% compared to paying hourly rates each day.' },
  { question: 'Where can I get a monthly parking pass in Dehradun?', answer: 'ParkYourVehicles lists monthly parking providers in major commercial areas of Dehradun including Rajpur Road, Clock Tower, and ISBT. You can browse and subscribe online.' },
  { question: 'Is the monthly parking spot reserved for me?', answer: 'It depends on the provider. Some offer a designated fixed bay; others provide access to the general pool. This is shown clearly in each listing.' },
  { question: 'Can I cancel a monthly parking subscription?', answer: 'Most providers allow cancellation before the next billing cycle. The specific cancellation policy is displayed on each listing page at the time of booking.' },
];

export default function MonthlyParkingDehradun() {
  return (
    <>
      <SEO
        title="Monthly Parking in Dehradun — Fixed Plans for Daily Commuters"
        description="Get a monthly parking plan in Dehradun and save up to 70% compared to hourly rates. Available near Rajpur Road, Clock Tower, ISBT, and more. Book online today."
        keywords="monthly parking Dehradun, monthly parking plan Dehradun, fixed parking Dehradun, parking subscription Dehradun, daily commuter parking Dehradun, cheap monthly parking Dehradun"
        url={`${BASE_URL}/monthly-parking-dehradun`}
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Dehradun', url: `${BASE_URL}/parking-in-dehradun` },
          { name: 'Monthly Parking Dehradun', url: `${BASE_URL}/monthly-parking-dehradun` },
        ]}
      />
      <FAQSchema items={faqs} />

      {/* ── Hero ── */}
      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">Dehradun · Monthly Plans</p>
          <h1 className="mt-3 text-[clamp(2.2rem,5.5vw,4.6rem)] font-semibold leading-none tracking-tight">
            Monthly Parking
            <br />in Dehradun
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-white/65">
            Stop paying daily rates. A monthly parking plan gives you a guaranteed spot near your
            workplace or home — at a fraction of the cost.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link to="/find" className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]">
              Browse Monthly Plans
            </Link>
            <Link to="/parking-in-dehradun" className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10">
              All Dehradun Parking →
            </Link>
          </div>
        </div>
      </section>

      {/* ── Savings calculator ── */}
      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-8 text-[clamp(1.6rem,4vw,2.8rem)] font-semibold text-[#171717]">
            How much do you save with a monthly plan?
          </h2>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border-2 border-black/10 bg-white p-8">
              <p className="mb-1 text-xs font-bold uppercase tracking-[0.16em] text-black/40">Hourly parking</p>
              <p className="text-4xl font-bold text-black">₹3,520<span className="text-xl font-normal text-black/40">/month</span></p>
              <p className="mt-3 text-sm text-black/55">Based on 4 hrs/day × ₹40/hr × 22 working days</p>
              <ul className="mt-5 space-y-2 text-sm text-black/60">
                <li>· No guaranteed spot</li>
                <li>· Time spent searching daily</li>
                <li>· Cost varies unpredictably</li>
              </ul>
            </div>
            <div className="rounded-2xl border-2 border-[#d9342b] bg-[#d9342b]/5 p-8">
              <p className="mb-1 text-xs font-bold uppercase tracking-[0.16em] text-[#d9342b]">Monthly parking plan</p>
              <p className="text-4xl font-bold text-[#d9342b]">₹1,800<span className="text-xl font-normal text-[#d9342b]/60">/month</span></p>
              <p className="mt-3 text-sm text-black/55">Fixed monthly rate — park as many times as you need</p>
              <ul className="mt-5 space-y-2 text-sm text-black/60">
                <li>· Spot ready when you arrive</li>
                <li>· Zero daily search time</li>
                <li>· Predictable fixed cost</li>
              </ul>
              <p className="mt-5 inline-block rounded-full bg-[#d9342b] px-4 py-1 text-sm font-bold text-white">
                Save ₹1,720/month
              </p>
            </div>
          </div>
          <p className="mt-4 text-xs text-black/35">Example rates. Actual prices depend on provider and location.</p>
        </div>
      </section>

      {/* ── Rates table ── */}
      <section className="bg-[#f5f3ee] px-4 py-14 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-2xl font-bold text-[#171717]">Monthly parking rates in Dehradun</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Two-wheeler', sub: 'Open-air', rate: '₹400 – ₹600' },
              { label: 'Two-wheeler', sub: 'Covered', rate: '₹600 – ₹800' },
              { label: 'Car / SUV', sub: 'Open-air', rate: '₹1,500 – ₹2,200' },
              { label: 'Car / SUV', sub: 'Covered + CCTV', rate: '₹2,200 – ₹3,500' },
            ].map(({ label, sub, rate }) => (
              <div key={`${label}-${sub}`} className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/8">
                <p className="text-sm font-bold text-[#171717]">{label}</p>
                <p className="text-xs text-black/45">{sub}</p>
                <p className="mt-3 text-xl font-bold text-[#d9342b]">{rate}</p>
                <p className="text-xs text-black/35">per month</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[860px]">
          <h2 className="mb-8 text-2xl font-bold text-[#171717]">FAQs about monthly parking in Dehradun</h2>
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
            <Link to="/blog/monthly-vs-hourly-parking" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-black/8 transition hover:shadow-md">Monthly vs Hourly: Which Saves More?</Link>
            <Link to="/parking-in-dehradun" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-black/8 transition hover:shadow-md">All Parking in Dehradun</Link>
            <Link to="/blog/parking-in-dehradun-guide" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-black/8 transition hover:shadow-md">Dehradun Parking Guide</Link>
          </div>
        </div>
      </section>
    </>
  );
}
