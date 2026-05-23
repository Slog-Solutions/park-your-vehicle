import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';

const BASE_URL = 'https://parking.slogsolutions.com';

const faqs = [
  {
    question: 'Is there dedicated parking near ISBT Dehradun?',
    answer:
      'Yes. ParkYourVehicles partners with verified providers near ISBT Dehradun to offer short-term and hourly parking spaces close to the bus terminal.',
  },
  {
    question: 'How much does parking near ISBT Dehradun cost?',
    answer:
      'Hourly parking near ISBT is typically ₹30–₹80 for cars and ₹10–₹25 for two-wheelers. Exact prices depend on the facility and whether it is covered or open-air.',
  },
  {
    question: 'Can I reserve ISBT parking in advance?',
    answer:
      'Yes. Use ParkYourVehicles to compare nearby parking listings, reserve a spot, and get instant confirmation before you arrive.',
  },
  {
    question: 'What is the best time to park near ISBT?',
    answer:
      'Early mornings and after 8pm are generally easier for finding a spot near ISBT. Weekends and evening departures may fill up faster.',
  },
  {
    question: 'Can tourists use ISBT parking for long-term stays?',
    answer:
      'Many ISBT area providers offer multi-day parking. Choose a listing with a secure entry and clearly stated long-term option.',
  },
];

const landmarks = [
  { title: 'ISBT Dehradun', description: 'Main bus terminal for Uttarakhand intercity routes' },
  { title: 'Pacific Mall', description: 'Popular shopping destination 5 km away' },
  { title: 'Rajpur Road', description: 'Office corridor and business center' },
  { title: 'Clock Tower', description: 'Central Dehradun landmark and market area' },
  { title: 'Dehradun Railway Station', description: 'Major transit hub for northern trains' },
  { title: 'Uttaranchal University', description: 'Educational campus close to bus routes' },
];

export default function ParkingNearISBTDehradun() {
  return (
    <>
      <SEO
        title="Parking Near ISBT Dehradun — Reserve Bus Terminal Parking Today"
        description="Find secure parking near ISBT Dehradun with ParkYourVehicles. Compare hourly and long-term parking close to the bus terminal, Pacific Mall, Rajpur Road and Clock Tower."
        keywords="parking near ISBT Dehradun, ISBT parking Dehradun, bus station parking Dehradun, Dehradun terminal parking, Dehradun hourly parking"
        url={`${BASE_URL}/parking-near-isbt-dehradun`}
        image="https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=1200&q=80"
        imageAlt="Parking near ISBT Dehradun"
        type="place"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Parking in Dehradun', url: `${BASE_URL}/parking-in-dehradun` },
          { name: 'Parking near ISBT Dehradun', url: `${BASE_URL}/parking-near-isbt-dehradun` },
        ]}
      />
      <FAQSchema items={faqs} />

      <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] lg:grid lg:grid-cols-[1fr_420px] lg:items-center lg:gap-12">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">Dehradun · ISBT</p>
            <h1 className="mt-3 text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-none tracking-tight">
              Parking Near ISBT Dehradun
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-white/75">
              Book verified parking near ISBT Dehradun in seconds. Ideal for bus travelers, commuters, and shoppers heading toward Pacific Mall, Rajpur Road and Clock Tower.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/find"
                className="rounded-lg bg-[#d9342b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]"
              >
                Find ISBT Parking
              </Link>
              <Link
                to="/parking-in-dehradun"
                className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10"
              >
                Explore Dehradun Parking →
              </Link>
            </div>
          </div>
          <div className="mt-12 lg:mt-0">
            <img
              src="https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=900&q=80"
              alt="Parking near ISBT Dehradun"
              className="h-[300px] w-full rounded-[2rem] object-cover shadow-2xl"
            />
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">
            Why choose parking near ISBT Dehradun?
          </h2>
          <p className="max-w-3xl text-base leading-7 text-black/75">
            ISBT Dehradun is one of the city’s busiest transport hubs, making nearby parking a must for travelers and commuters. ParkYourVehicles makes it easy to reserve a verified space close to the terminal, so you avoid the stress of searching after a long bus journey.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                title: 'Trusted ISBT listings',
                description: 'Only trusted providers with clear pricing and secure arrival instructions are shown.',
              },
              {
                title: 'Close to Pacific Mall',
                description: 'Choose a spot near shopping, dining, and Rajpur Road businesses.',
              },
              {
                title: 'Quick online reservation',
                description: 'Book before you arrive and skip the last-minute search for a bay.',
              },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-black/8 bg-white p-6 shadow-sm">
                <h3 className="font-semibold text-[#171717]">{item.title}</h3>
                <p className="mt-2 text-sm text-black/60">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#f5f3ee] px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-8 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">
            Smart parking guidance for ISBT travelers
          </h2>
          <div className="space-y-6 text-black/75">
            <p>
              When you park near ISBT Dehradun, your journey is smoother from arrival to departure. Select a location with direct walking access to the bus terminal and clear directions to the entry gate. If you are arriving from Rajpur Road or Clock Tower, choose a parking provider that can guide you through the shortest route.
            </p>
            <p>
              Tourists and families should aim for parking spots that offer shade, security, and easy exit access toward Mussoorie Road or Pacific Mall. Local drivers can also reserve long-term parking for multi-day stays, especially during peak tourist weekends.
            </p>
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
            <div>
              <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-[#171717]">Best times to park near ISBT</h2>
              <ul className="space-y-4 text-black/75">
                <li>• Arrive before 9am on weekdays for the easiest access to nearby lots.</li>
                <li>• Plan evening departures after 8pm to avoid the afternoon bus rush.</li>
                <li>• Weekends are popular for tourists; reserve ahead if you need a covered spot.</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-black/8 bg-white p-6 shadow-sm">
              <h3 className="font-semibold text-[#171717]">Nearby areas and landmarks</h3>
              <ul className="mt-4 space-y-3 text-black/65">
                {landmarks.map((item) => (
                  <li key={item.title}>
                    <span className="font-semibold text-[#171717]">{item.title}:</span> {item.description}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#171717] px-4 py-16 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-[clamp(1.8rem,4vw,3rem)] font-semibold text-white">
            Parking benefits for ISBT commuters and shoppers
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              'Secure spots near the terminal',
              'Transparent pricing with no surprise fees',
              'Easy pickup for bus departures',
              'Options for short-term and long-term stays',
            ].map((item) => (
              <div key={item} className="rounded-2xl bg-[#1f1f1f] p-6 shadow-lg">
                <p className="font-semibold text-white">{item}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-2xl font-bold text-[#171717]">Typical ISBT parking pricing</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Two-wheeler hourly', rate: '₹10 – ₹25' },
              { label: 'Car hourly', rate: '₹30 – ₹80' },
              { label: 'Two-wheeler long-term', rate: '₹400 – ₹650' },
              { label: 'Car long-term', rate: '₹1,500 – ₹3,000' },
            ].map(({ label, rate }) => (
              <div key={label} className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/8">
                <p className="text-sm font-semibold text-black/50">{label}</p>
                <p className="mt-2 text-2xl font-bold text-[#d9342b]">{rate}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-black/40">Actual rates may vary by provider, season, and facility type.</p>
        </div>
      </section>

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

      <section className="px-4 py-14 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <h2 className="mb-6 text-xl font-bold text-[#171717]">More Dehradun parking resources</h2>
          <div className="flex flex-wrap gap-3">
            <Link to="/find" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              Search parking in Dehradun
            </Link>
            <Link to="/parking-in-dehradun" className="rounded-lg bg-[#f5f3ee] px-4 py-2 text-sm font-semibold text-[#d9342b] ring-1 ring-[#d9342b]/20 transition hover:bg-[#d9342b] hover:text-white">
              Parking in Dehradun overview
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
