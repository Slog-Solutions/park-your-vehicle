import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';

const BASE_URL = 'https://parking.slogsolutions.com';

const faqs = [
  {
    question: 'What are the parking charges at Mall of Dehradun?',
    answer:
      'Mall of Dehradun parking charges usually range from ₹40 to ₹100 per hour for cars and ₹15 to ₹30 for two-wheelers, depending on mall policies and weekends.',
  },
  {
    question: 'Can I book Mall of Dehradun parking in advance?',
    answer:
      'Yes. ParkYourVehicles connects you with nearby parking options so you can reserve a nearby commercial or public lot before your visit.',
  },
  {
    question: 'Is Mall of Dehradun parking safe?',
    answer:
      'Our platform highlights parking options with CCTV and secure access, helping shoppers choose safer parking near Mall of Dehradun.',
  },
  {
    question: 'What is the best time to park at Mall of Dehradun?',
    answer:
      'Weekday mornings and early afternoons are usually easier. Weekends and evenings see the highest demand near Pacific Mall and Rajpur Road.',
  },
  {
    question: 'Are there long-term parking options near Mall of Dehradun?',
    answer:
      'Yes. There are nearby lots offering multi-day and weekend parking for shoppers and business visitors.',
  },
];

const benefits = [
  'Direct access to Mall of Dehradun shopping and dining',
  'Nearby parking with clear rate cards',
  'Options for quick mall visits or longer stays',
  'Reserve before you arrive to avoid peak-hour shortages',
];

export default function MallOfDehradunParking() {
  return (
    <>
      <SEO
        title="Mall of Dehradun Parking Charges & Nearby Parking"
        description="Reserve safe parking near Mall of Dehradun with ParkYourVehicles. Compare hourly rates, find the closest lots, and book premium parking near Pacific Mall and Rajpur Road."
        keywords="Mall of Dehradun parking, parking near Mall of Dehradun, Dehradun mall parking charges, Pacific Mall parking Dehradun, mall parking Dehradun"
        url={`${BASE_URL}/mall-of-dehradun-parking`}
        image="https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=1200&q=80"
        imageAlt="Mall of Dehradun parking"
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Dehradun', url: `${BASE_URL}/parking-in-dehradun` },
          { name: 'Mall of Dehradun Parking', url: `${BASE_URL}/mall-of-dehradun-parking` },
        ]}
      />
      <FAQSchema items={faqs} />

      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] lg:grid lg:grid-cols-[1fr_420px] lg:items-center lg:gap-12">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">Dehradun · Shopping</p>
            <h1 className="mt-3 text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-none tracking-tight">
              Mall of Dehradun Parking
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-white/75">
              Compare safe parking near Mall of Dehradun, Pacific Mall and Rajpur Road. Book the right lot for shopping, dining, and office visits in central Dehradun.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/find"
                className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]"
              >
                Book Mall Parking
              </Link>
              <Link
                to="/blog/parking-in-dehradun-guide"
                className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10"
              >
                Read Dehradun Parking Guide →
              </Link>
            </div>
          </div>
          <div className="mt-12 lg:mt-0">
            <img
              src="https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=900&q=80"
              alt="Mall of Dehradun parking"
              className="h-[300px] w-full rounded-[2rem] object-cover shadow-2xl"
            />
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">Parking near Mall of Dehradun made simple</h2>
          <p className="max-w-3xl text-base leading-7 text-black/75">
            Shopping districts like Mall of Dehradun and Pacific Mall are lively all week. Reserve a parking spot close to the mall entrance for a low-stress shopping experience and avoid last-minute searches on busy Saturdays.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {benefits.map((item) => (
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
            <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">Where to park for a shopping day</h2>
            <p className="text-black/75 leading-7">
              The most convenient locations are just off Rajpur Road or near Pacific Mall, which is only a short drive from Mall of Dehradun. Choose a provider with easy entry and exit so you can spend more time browsing stores and less time circling for space.
            </p>
            <ul className="mt-6 space-y-3 text-black/65">
              <li>• Reserve a spot in the popular Rajpur Road corridor for easy access to dining and offices.</li>
              <li>• Use short-term hourly parking for quick errands and mall visits.</li>
              <li>• Book covered parking if you plan to stay after sunset or during monsoon season.</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-black/8 bg-white p-6 shadow-sm">
            <h3 className="font-semibold text-[#171717]">Nearby Dehradun areas</h3>
            <ul className="mt-4 space-y-3 text-black/65">
              <li><span className="font-semibold text-[#171717]">Pacific Mall:</span> Shopping and cinema complex near Rajpur Road.</li>
              <li><span className="font-semibold text-[#171717]">Rajpur Road:</span> Office, restaurant and retail hub.</li>
              <li><span className="font-semibold text-[#171717]">Clock Tower:</span> Central market and transport junction.</li>
              <li><span className="font-semibold text-[#171717]">ISBT Dehradun:</span> Bus terminal for intercity travelers.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-2xl font-bold text-[#171717]">Mall of Dehradun parking charges</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Two-wheeler hourly', rate: '₹15 – ₹30' },
              { label: 'Car hourly', rate: '₹40 – ₹100' },
              { label: 'Two-wheeler day pass', rate: '₹300 – ₹500' },
              { label: 'Car weekend pass', rate: '₹1,200 – ₹2,500' },
            ].map(({ label, rate }) => (
              <div key={label} className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/8">
                <p className="text-sm font-semibold text-black/50">{label}</p>
                <p className="mt-2 text-2xl font-bold text-[#d9342b]">{rate}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-black/40">Prices are indicative and subject to change by the lot operator.</p>
        </div>
      </section>

      <section className="bg-[#171717] px-4 py-16 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-white">Best parking tips for Mall of Dehradun visitors</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              'Reserve before the weekend rush',
              'Pick covered parking during rain',
              'Choose lots close to mall exits',
              'Look for camera-secured facilities',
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
          <h2 className="mb-8 text-2xl font-bold text-[#171717]">FAQs about Mall of Dehradun parking</h2>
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
          <h2 className="mb-6 text-xl font-bold text-[#171717]">Related Dehradun parking pages</h2>
          <div className="flex flex-wrap gap-3">
            <Link to="/parking-in-dehradun" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              Parking in Dehradun overview
            </Link>
            <Link to="/parking-near-isbt-dehradun" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              ISBT parking in Dehradun
            </Link>
            <Link to="/blog/monthly-vs-hourly-parking" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              Monthly vs Hourly Parking
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
