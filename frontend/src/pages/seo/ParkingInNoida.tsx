import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';

const BASE_URL = 'https://parking.slogsolutions.com';

const faqs = [
  { question: 'Where can I find parking in Noida Sector 18?', answer: 'Parking near Noida Sector 18 is available in the mall complexes and private facilities in the surrounding sectors. ParkYourVehicles lists verified options you can book in advance.' },
  { question: 'Is monthly parking available in Noida?', answer: 'Yes. Monthly parking for cars in Noida typically costs ₹1,200–₹2,500 depending on the sector, covered vs open-air, and provider.' },
  { question: 'How much does hourly parking cost in Noida?', answer: 'Hourly parking in Noida ranges from ₹20–₹60 for cars and ₹10–₹20 for two-wheelers depending on the area and facility type.' },
  { question: 'Can I book parking near Noida offices online?', answer: 'Yes. ParkYourVehicles lists parking near Noida\'s major IT hubs and commercial sectors. You can search and book from your phone in under a minute.' },
];

const areas = [
  { name: 'Sector 18 (Atta Market)', desc: 'Shopping and entertainment zone' },
  { name: 'Sector 62 / 63 IT Hub', desc: 'Corporate office parking' },
  { name: 'Sector 44 / 50 / 51', desc: 'Residential and commercial mix' },
  { name: 'Noida City Centre Metro', desc: 'Park and ride facilities' },
  { name: 'Sector 16A / Film City', desc: 'Media and commercial area' },
  { name: 'Greater Noida West', desc: 'Expanding residential zones' },
];

export default function ParkingInNoida() {
  return (
    <>
      <SEO
        title="Parking in Noida — Book Verified Parking Spaces Online"
        description="Find reliable parking in Noida near Sector 18, IT hubs, and metro stations. Compare hourly and monthly plans and book online with ParkYourVehicles."
        keywords="parking in Noida, Noida parking, book parking Noida, monthly parking Noida, parking near Sector 18 Noida, parking Noida IT park, parking in Noida NCR"
        url={`${BASE_URL}/parking-in-noida`}
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Noida', url: `${BASE_URL}/parking-in-noida` },
        ]}
      />
      <FAQSchema items={faqs} />

      {/* ── Hero ── */}
      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">Noida · Uttar Pradesh</p>
          <h1 className="mt-3 text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-none tracking-tight">
            Parking in Noida
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/65">
            Find and book parking near Noida's IT hubs, shopping zones, and metro stations.
            Hourly and monthly plans available across major sectors.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link to="/find" className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]">
              Find Parking in Noida
            </Link>
            <Link to="/parking-in-delhi" className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10">
              Delhi Parking →
            </Link>
          </div>
        </div>
      </section>

      {/* ── Areas ── */}
      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-8 text-[clamp(1.6rem,4vw,2.8rem)] font-semibold text-[#171717]">Popular parking areas in Noida</h2>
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
            <Link to="/parking-in-delhi" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">Parking in Delhi</Link>
            <Link to="/blog/monthly-vs-hourly-parking" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">Monthly vs Hourly Parking</Link>
            <Link to="/blogs" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">All Parking Guides</Link>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="bg-[#171717] px-4 py-14 text-white sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-[1220px] flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-2xl font-bold">Book parking in Noida now</h2>
            <p className="mt-2 text-white/60">Search verified Noida parking spaces and confirm your spot in under 60 seconds.</p>
          </div>
          <Link to="/find" className="shrink-0 rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]">
            Search Parking Now
          </Link>
        </div>
      </section>
    </>
  );
}
