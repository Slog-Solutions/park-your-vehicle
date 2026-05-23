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
        title="Parking in Dehradun — Verified Parking Near Clock Tower, ISBT & Railway Station"
        description="Find local parking in Dehradun. Book verified spaces near Clock Tower, Rajpur Road, ISBT, Pacific Mall and Dehradun Railway Station with transparent pricing."
        keywords="parking in Dehradun, isbt parking dehradun, mall of dehradun parking charges, parking near railway station dehradun, monthly parking dehradun, parking near clock tower dehradun"
        url={`${BASE_URL}/parking-in-dehradun`}
        image="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80"
        imageAlt="Parking near Clock Tower Dehradun"
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Dehradun', url: `${BASE_URL}/parking-in-dehradun` },
        ]}
      />
      <FAQSchema items={faqs} />

      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] lg:grid lg:grid-cols-[1fr_460px] lg:items-center lg:gap-14">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">
              Uttarakhand · Dehradun
            </p>
            <h1 className="mt-3 text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-none tracking-tight">
              Parking in Dehradun
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-white/70">
              Discover local parking near Clock Tower, Rajpur Road, ISBT, Railway Station and Pacific Mall. Book verified spots with transparent pricing and secure your vehicle before you arrive.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/find"
                className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]"
              >
                Find Dehradun Parking
              </Link>
              <Link
                to="/monthly-parking-dehradun"
                className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10"
              >
                Monthly Parking Plans →
              </Link>
            </div>
          </div>
          <div className="mt-10 lg:mt-0">
            <img
              src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80"
              alt="Parking near Clock Tower Dehradun"
              className="h-[300px] w-full rounded-[2rem] object-cover shadow-2xl"
            />
          </div>
        </div>
      </section>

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

      <section className="bg-[#f5f3ee] px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] lg:grid lg:grid-cols-2 lg:gap-16 lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d9342b]">Why choose us</p>
            <h2 className="mt-3 text-[clamp(1.8rem,4vw,3rem)] font-semibold leading-tight text-[#171717]">
              Smart parking for Dehradun drivers and visitors
            </h2>
            <p className="mt-5 text-base leading-7 text-black/75">
              Dehradun is growing rapidly, and local parking demand rises with every tourist season and office day. ParkYourVehicles helps you reserve the best nearby spot with verified provider details, clear pricing, and arrival guidance.
            </p>
          </div>
          <ul className="mt-10 space-y-4 lg:mt-0">
            {[
              ['Verified local lots', 'Parking listings are checked before they go live.'],
              ['Clear pricing', 'Hourly and monthly rates shown up front.'],
              ['Fast booking', 'Reserve a spot before you arrive.'],
              ['Local guidance', 'Choose lots near ISBT, Railway Station, or Clock Tower.'],
              ['Trusted security', 'Prefer CCTV and gated entry facilities.'],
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

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] lg:grid lg:grid-cols-[1.2fr_0.8fr] lg:gap-16 lg:items-start">
          <div>
            <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">Parking guidance for Dehradun visitors</h2>
            <p className="text-black/75 leading-7">
              Local travel in Dehradun is easier with the right parking plan. If you are visiting Clock Tower, choose central lots near the market. For office trips, select spaces near Rajpur Road or Saharanpur Road. For station connections, use parking close to Dehradun Railway Station or ISBT.
            </p>
            <ul className="mt-6 space-y-3 text-black/65">
              <li>• Tourists should book parking near Clock Tower for easy market access and city sightseeing.</li>
              <li>• Commuters should reserve monthly parking near Rajpur Road or Saharanpur Road.</li>
              <li>• Train and bus travelers should select station-side lots with secure entry.</li>
            </ul>
          </div>
          <div className="rounded-3xl border border-black/8 bg-white p-8 shadow-sm">
            <h3 className="font-semibold text-[#171717]">Top Dehradun parking links</h3>
            <div className="mt-5 space-y-3 text-black/65">
              <Link to="/parking-near-isbt-dehradun" className="block font-semibold text-[#d9342b]">Parking near ISBT Dehradun</Link>
              <Link to="/parking-near-dehradun-railway-station" className="block font-semibold text-[#d9342b]">Parking near Dehradun Railway Station</Link>
              <Link to="/parking-near-clock-tower-dehradun" className="block font-semibold text-[#d9342b]">Parking near Clock Tower Dehradun</Link>
              <Link to="/mall-of-dehradun-parking" className="block font-semibold text-[#d9342b]">Mall of Dehradun parking</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#171717] px-4 py-16 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-white">Parking features for commuters and tourists</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              'Verified provider ratings',
              'Confirmed entry and exit pathways',
              'Monthly and hourly options',
              'Parking close to top landmarks',
            ].map((feature) => (
              <div key={feature} className="rounded-3xl bg-[#1f1f1f] p-6 shadow-lg">
                <p className="font-semibold text-white">{feature}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-2xl font-bold text-[#171717]">Typical parking rates in Dehradun</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Two-wheeler hourly', rate: '₹10 – ₹25' },
              { label: 'Car hourly', rate: '₹30 – ₹80' },
              { label: 'Two-wheeler monthly', rate: '₹400 – ₹800' },
              { label: 'Car monthly', rate: '₹1,500 – ₹3,500' },
            ].map(({ label, rate }) => (
              <div key={label} className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/8">
                <p className="text-sm font-semibold text-black/50">{label}</p>
                <p className="mt-2 text-2xl font-bold text-[#d9342b]">{rate}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-black/40">Rates vary by provider and location. Compare actual listings for exact pricing.</p>
        </div>
      </section>

      <section className="bg-[#f5f3ee] px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] lg:grid lg:grid-cols-2 lg:gap-16 lg:items-start">
          <div>
            <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">Parking during weekends and festivals</h2>
            <p className="text-black/75 leading-7">
              Dehradun sees large crowds on weekends and during festivals. Booking in advance is the best way to avoid slow searches around Clock Tower, Pacific Mall, and Rajpur Road.
            </p>
            <ul className="mt-6 space-y-3 text-black/65">
              <li>• Plan ahead for weekend shopping near Pacific Mall and Clock Tower.</li>
              <li>• Use secure covered parking when visiting during the monsoon season.</li>
              <li>• Keep your confirmation handy so you can access the right gate quickly.</li>
            </ul>
          </div>
          <div className="rounded-3xl border border-black/8 bg-white p-8 shadow-sm">
            <h3 className="font-semibold text-[#171717]">Local area shortcuts</h3>
            <p className="mt-4 text-black/65 leading-7">
              If your route includes ISBT or Railway Station, choose a parking lot that minimizes time on busy Himalayan Expressway and Rajpur Road approaches.
            </p>
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">Frequently asked questions</h2>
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
