import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';

const BASE_URL = 'https://parking.slogsolutions.com';

const faqs = [
  {
    question: 'Where is the best parking near Clock Tower Dehradun?',
    answer:
      'The best parking near Clock Tower is typically on adjacent side streets and commercial lots that offer short walks to the market and station areas.',
  },
  {
    question: 'How much does parking cost near Clock Tower?',
    answer:
      'Expect hourly rates of ₹30–₹80 for cars and ₹10–₹25 for two-wheelers around Clock Tower Dehradun, with covered options priced slightly higher.',
  },
  {
    question: 'Is parking available for tourists near Clock Tower?',
    answer:
      'Yes. Many nearby providers list visitor-friendly parking spaces with clear directions to the historic Clock Tower market.',
  },
  {
    question: 'Can I park near Clock Tower and walk to Rajpur Road?',
    answer:
      'Yes. Clock Tower is centrally located, and several parking lots offer easy access to Rajpur Road and the city’s prime office districts.',
  },
  {
    question: 'Are there late-night parking options near Clock Tower?',
    answer:
      'Some nearby parking facilities stay open late, especially around major shopping streets and the railway station corridor.',
  },
];

const tips = [
  'Choose a lot with clear entry directions toward Clock Tower.',
  'Reserve early on weekend evenings to avoid crowded streets.',
  'Look for CCTV and good lighting for night-time parking.',
  'Use a short walk to nearby Rajpur Road stores and eateries.',
];

export default function ParkingNearClockTowerDehradun() {
  return (
    <>
      <SEO
        title="Parking Near Clock Tower Dehradun — Reserve Central City Parking"
        description="Find parking near Clock Tower Dehradun with ParkYourVehicles. Compare hourly rates, secure lots, and walk to Rajpur Road, the railway station, and local markets."
        keywords="parking near Clock Tower Dehradun, Clock Tower parking Dehradun, central Dehradun parking, parking near Rajpur Road, Dehradun market parking"
        url={`${BASE_URL}/parking-near-clock-tower-dehradun`}
        image="https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=1200&q=80"
        imageAlt="Parking near Clock Tower Dehradun"
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Dehradun', url: `${BASE_URL}/parking-in-dehradun` },
          { name: 'Parking near Clock Tower Dehradun', url: `${BASE_URL}/parking-near-clock-tower-dehradun` },
        ]}
      />
      <FAQSchema items={faqs} />

      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] lg:grid lg:grid-cols-[1fr_420px] lg:items-center lg:gap-12">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">Dehradun · Clock Tower</p>
            <h1 className="mt-3 text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-none tracking-tight">
              Parking Near Clock Tower Dehradun
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-white/75">
              Reserve city-center parking by Clock Tower — perfect for market visits, train connections, and day trips to Rajpur Road and ISBT.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/find"
                className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]"
              >
                Find Clock Tower Parking
              </Link>
              <Link
                to="/parking-near-dehradun-railway-station"
                className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10"
              >
                Station parking tips →
              </Link>
            </div>
          </div>
          <div className="mt-12 lg:mt-0">
            <img
              src="https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=900&q=80"
              alt="Parking near Clock Tower Dehradun"
              className="h-[300px] w-full rounded-[2rem] object-cover shadow-2xl"
            />
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">Why Clock Tower parking matters in Dehradun</h2>
          <p className="max-w-3xl text-base leading-7 text-black/75">
            Clock Tower is the heart of Dehradun’s city center. Finding parking nearby helps you move quickly between shopping streets, business centers, and public transport. The right nearby lot means less time circling and more time exploring the city.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {tips.map((tip) => (
              <div key={tip} className="rounded-2xl border border-black/10 bg-white p-6 shadow-sm">
                <p className="text-sm font-semibold text-[#171717]">{tip}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#f5f3ee] px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] grid gap-10 lg:grid-cols-2 lg:items-start">
          <div>
            <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">Parking for shoppers and commuters</h2>
            <p className="text-black/75 leading-7">
              Whether you are here for a quick market trip, an office meeting, or a train connection, local Clock Tower parking should match your schedule. Choose hourly parking for short visits and longer parking if you plan to explore Rajpur Road, Pacific Mall, or nearby attractions.
            </p>
            <ul className="mt-6 space-y-3 text-black/65">
              <li>• Reserve near the main Clock Tower intersection for fastest access.</li>
              <li>• Prefer lots with good lighting and CCTV for evening trips.</li>
              <li>• Book in advance on weekends when the market and station areas are busiest.</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-black/8 bg-white p-6 shadow-sm">
            <h3 className="font-semibold text-[#171717]">Close-by local areas</h3>
            <ul className="mt-4 space-y-3 text-black/65">
              <li><span className="font-semibold text-[#171717]">Rajpur Road:</span> Business and dining district minutes away.</li>
              <li><span className="font-semibold text-[#171717]">ISBT Dehradun:</span> Bus terminal access for onward travel.</li>
              <li><span className="font-semibold text-[#171717]">Pacific Mall:</span> Shopping and entertainment hub.</li>
              <li><span className="font-semibold text-[#171717]">Dehradun Railway Station:</span> Train travel made easy with nearby parking.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-2xl font-bold text-[#171717]">Clock Tower parking rates</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Two-wheeler hourly', rate: '₹10 – ₹25' },
              { label: 'Car hourly', rate: '₹30 – ₹80' },
              { label: 'Two-wheeler day pass', rate: '₹300 – ₹520' },
              { label: 'Car day pass', rate: '₹1,200 – ₹2,300' },
            ].map(({ label, rate }) => (
              <div key={label} className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/8">
                <p className="text-sm font-semibold text-black/50">{label}</p>
                <p className="mt-2 text-2xl font-bold text-[#d9342b]">{rate}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-black/40">These are estimated rates for clock tower area parking providers.</p>
        </div>
      </section>

      <section className="bg-[#171717] px-4 py-16 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-white">Safe parking advice for Clock Tower</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              'Look for CCTV-monitored lots',
              'Park in well-lit areas after dark',
              'Confirm entry and exit instructions',
              'Check distance to Rajpur Road before booking',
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
          <h2 className="mb-8 text-2xl font-bold text-[#171717]">FAQs about parking near Clock Tower Dehradun</h2>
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
          <h2 className="mb-6 text-xl font-bold text-[#171717]">Related parking pages</h2>
          <div className="flex flex-wrap gap-3">
            <Link to="/parking-in-dehradun" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              Parking in Dehradun overview
            </Link>
            <Link to="/parking-near-dehradun-railway-station" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              Railway station parking
            </Link>
            <Link to="/blog/parking-in-dehradun-guide" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              Dehradun parking guide
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
