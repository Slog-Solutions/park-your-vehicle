import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';

const BASE_URL = 'https://parking.slogsolutions.com';

const faqs = [
  { question: 'Where can I find safe parking in Delhi?', answer: 'Safe, monitored parking is available near major Delhi landmarks including Connaught Place, Karol Bagh, and South Extension. ParkYourVehicles lists CCTV-monitored facilities you can book in advance.' },
  { question: 'How much does parking cost per hour in Delhi?', answer: 'Municipal parking in Delhi typically costs ₹20–₹50 per hour for cars. Private facilities in commercial zones may range from ₹50–₹100 per hour.' },
  { question: 'Is there parking available near IGI Airport Delhi?', answer: 'Yes. Official airport parking and private facilities near IGI Airport are available. For stays longer than 1–2 days, private lots near the airport offer significantly better value.' },
  { question: 'Can I book parking in Delhi online?', answer: 'Yes. ParkYourVehicles allows advance booking for verified parking in Delhi, with instant confirmation and navigation to the spot.' },
];

const areas = [
  { name: 'Connaught Place (CP)', desc: 'Central Business District parking' },
  { name: 'Karol Bagh', desc: 'Shopping and commercial parking' },
  { name: 'Lajpat Nagar / South Ex', desc: 'South Delhi retail corridors' },
  { name: 'Nehru Place', desc: 'IT hub parking' },
  { name: 'Near IGI Airport', desc: 'Short-stay and long-stay airport parking' },
  { name: 'Dwarka / Janakpuri', desc: 'West Delhi residential & commercial' },
];

export default function ParkingInDelhi() {
  return (
    <>
      <SEO
        title="Parking in Delhi — Find & Book Safe Parking Spaces Online"
        description="Find verified parking in Delhi near Connaught Place, Karol Bagh, Nehru Place, and IGI Airport. Book hourly or monthly plans online with ParkYourVehicles."
        keywords="parking in Delhi, Delhi parking, book parking Delhi, safe parking Delhi NCR, monthly parking Delhi, parking near Connaught Place, parking near IGI airport Delhi"
        url={`${BASE_URL}/parking-in-delhi`}
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Delhi', url: `${BASE_URL}/parking-in-delhi` },
        ]}
      />
      <FAQSchema items={faqs} />

      {/* ── Hero ── */}
      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">Delhi NCR</p>
          <h1 className="mt-3 text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-none tracking-tight">
            Parking in Delhi
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/65">
            Verified parking spaces across Delhi — near major business hubs, shopping districts, and
            IGI Airport. Book in advance and never search again.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link to="/find" className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]">
              Find Parking in Delhi
            </Link>
            <Link to="/parking-near-igi-airport" className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10">
              Airport Parking →
            </Link>
          </div>
        </div>
      </section>

      {/* ── Areas ── */}
      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-8 text-[clamp(1.6rem,4vw,2.8rem)] font-semibold text-[#171717]">Popular parking zones in Delhi</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {areas.map(({ name, desc }) => (
              <div key={name} className="rounded-xl border border-black/8 bg-white p-5 shadow-sm">
                <div className="mb-2 h-2 w-8 rounded-full bg-[#d9342b]" />
                <h3 className="font-bold text-[#171717]">{name}</h3>
                <p className="mt-1 text-sm text-black/55">{desc}</p>
              </div>
            ))}
          </div>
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

      {/* ── Related ── */}
      <section className="px-4 py-12 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="mb-4 text-sm font-bold text-black/40">Related guides</p>
          <div className="flex flex-wrap gap-3">
            <Link to="/blog/best-parking-near-igi-airport-delhi" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">Best Parking Near IGI Airport</Link>
            <Link to="/blog/how-online-parking-booking-works" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">How Online Booking Works</Link>
            <Link to="/parking-in-noida" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">Parking in Noida</Link>
            <Link to="/blogs" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">All Parking Guides</Link>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="bg-[#171717] px-4 py-14 text-white sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-[1220px] flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-2xl font-bold">Book parking in Delhi right now</h2>
            <p className="mt-2 text-white/60">Compare verified spaces, see real-time availability, and confirm in 60 seconds.</p>
          </div>
          <Link to="/find" className="shrink-0 rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]">
            Search Parking Now
          </Link>
        </div>
      </section>
    </>
  );
}
