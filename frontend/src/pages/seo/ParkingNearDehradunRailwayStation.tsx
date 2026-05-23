import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';

const BASE_URL = 'https://parking.slogsolutions.com';

const faqs = [
  {
    question: 'How close is parking to Dehradun Railway Station?',
    answer:
      'ParkYourVehicles lists parking options within walking distance of Dehradun Railway Station and nearby streets for quick station access.',
  },
  {
    question: 'What are parking rates near the railway station?',
    answer:
      'Typical parking near Dehradun Railway Station ranges from ₹30 to ₹90 per hour for cars and ₹10 to ₹25 for two-wheelers.',
  },
  {
    question: 'Can I book station parking before arriving?',
    answer:
      'Yes. Reserve a slot before you travel to secure a convenient spot and save time when arriving at the station.',
  },
  {
    question: 'Is parking safe around Dehradun Railway Station?',
    answer:
      'Many providers near the station offer CCTV, gated entry, and staff-monitored parking to improve safety for cars and bikes.',
  },
  {
    question: 'Which nearby landmarks help guide me?',
    answer:
      'Look for parking near Dr. Ambedkar Road, Clock Tower, and the station’s northern wing for the shortest walk to platforms.',
  },
];

const highlights = [
  'Station-side parking with easy shuttle and walking access',
  'Options for short-term arrivals and multi-day travel',
  'Clear prices close to central transport hubs',
  'Secure lots for busy travel days',
];

export default function ParkingNearDehradunRailwayStation() {
  return (
    <>
      <SEO
        title="Parking Near Dehradun Railway Station — Book Station Parking"
        description="Reserve parking near Dehradun Railway Station with ParkYourVehicles. Choose secure station parking, compare rates, and book a spot for your train travel or long-term stay."
        keywords="parking near Dehradun Railway Station, railway station parking Dehradun, Dehradun station car parking, train station parking Dehradun, Dehradun parking near railway"
        url={`${BASE_URL}/parking-near-dehradun-railway-station`}
        image="https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80"
        imageAlt="Parking near Dehradun Railway Station"
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Dehradun', url: `${BASE_URL}/parking-in-dehradun` },
          { name: 'Parking near Dehradun Railway Station', url: `${BASE_URL}/parking-near-dehradun-railway-station` },
        ]}
      />
      <FAQSchema items={faqs} />

      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] lg:grid lg:grid-cols-[1fr_420px] lg:items-center lg:gap-12">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">Dehradun · Railway Station</p>
            <h1 className="mt-3 text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-none tracking-tight">
              Parking Near Dehradun Railway Station
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-white/75">
              Book trusted parking close to Dehradun Railway Station for train travelers, daily commuters, and visitors to central Dehradun landmarks.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/find"
                className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]"
              >
                Search Railway Parking
              </Link>
              <Link
                to="/blog/parking-near-dehradun-railway-station"
                className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10"
              >
                Read Station Parking Tips →
              </Link>
            </div>
          </div>
          <div className="mt-12 lg:mt-0">
            <img
              src="https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=900&q=80"
              alt="Parking near Dehradun Railway Station"
              className="h-[300px] w-full rounded-[2rem] object-cover shadow-2xl"
            />
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">Station parking that matches your travel plans</h2>
          <p className="max-w-3xl text-base leading-7 text-black/75">
            Whether you are catching an early train or arriving in Dehradun after a long journey, nearby parking should be predictable and safe. Our listings include station-side lots, nearby covered parking, and options that are easy to reach from the northern wing and platform entrances.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {highlights.map((item) => (
              <div key={item} className="rounded-2xl border border-black/10 bg-white p-6 shadow-sm">
                <p className="text-sm font-semibold text-[#171717]">{item}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#f5f3ee] px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] grid gap-10 lg:grid-cols-2 lg:items-start">
          <div>
            <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">How to choose the right station parking</h2>
            <p className="text-black/75 leading-7">
              Look for parking that highlights walking distance, clear drop-off guidance, and public transport access. If you are traveling with luggage, prioritize covered lots and providers with secure gates or attendant support.
            </p>
            <ul className="mt-6 space-y-3 text-black/65">
              <li>• Prefer lots that list direct access to Dehradun Railway Station.</li>
              <li>• Choose a rate that includes entry and exit details to avoid hidden fees.</li>
              <li>• Check for nearby landmarks like Clock Tower and Rajpur Road for easier navigation.</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-black/8 bg-white p-6 shadow-sm">
            <h3 className="font-semibold text-[#171717]">Nearby station landmarks</h3>
            <ul className="mt-4 space-y-3 text-black/65">
              <li><span className="font-semibold text-[#171717]">Clock Tower:</span> Central market near the station.</li>
              <li><span className="font-semibold text-[#171717]">Rajpur Road:</span> Business and shopping streets close by.</li>
              <li><span className="font-semibold text-[#171717]">ISBT Dehradun:</span> Bus terminal for onward travel.</li>
              <li><span className="font-semibold text-[#171717]">Pacific Mall:</span> Dining and entertainment within easy reach.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-2xl font-bold text-[#171717]">Common station parking rates</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Two-wheeler hourly', rate: '₹10 – ₹25' },
              { label: 'Car hourly', rate: '₹30 – ₹90' },
              { label: 'Two-wheeler daily', rate: '₹300 – ₹500' },
              { label: 'Car daily', rate: '₹1,200 – ₹2,400' },
            ].map(({ label, rate }) => (
              <div key={label} className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/8">
                <p className="text-sm font-semibold text-black/50">{label}</p>
                <p className="mt-2 text-2xl font-bold text-[#d9342b]">{rate}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-black/40">Rates shown are representative and may change by provider.</p>
        </div>
      </section>

      <section className="bg-[#171717] px-4 py-16 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-white">Travel-ready station parking tips</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              'Reserve before departure day',
              'Use covered parking during monsoon',
              'Pick a lot close to the station entrance',
              'Check for secure gates and CCTV',
            ].map((tip) => (
              <div key={tip} className="rounded-2xl bg-[#1f1f1f] p-6 shadow-lg">
                <p className="text-sm font-semibold text-white">{tip}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#f5f3ee] px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[860px]">
          <h2 className="mb-8 text-2xl font-bold text-[#171717]">FAQs about Dehradun Railway Station parking</h2>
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
          <h2 className="mb-6 text-xl font-bold text-[#171717]">More parking pages for Dehradun</h2>
          <div className="flex flex-wrap gap-3">
            <Link to="/parking-in-dehradun" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              Dehradun parking overview
            </Link>
            <Link to="/parking-near-isbt-dehradun" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              ISBT parking page
            </Link>
            <Link to="/blog/parking-near-dehradun-railway-station" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              Station parking blog
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
